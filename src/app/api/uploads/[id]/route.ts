import { NextResponse } from "next/server";
import fs from "node:fs";
import { Readable } from "node:stream";
import { getSessionUser } from "@/lib/auth";
import { get } from "@/lib/db";
import { localUploadFilePath, readLocalUpload } from "@/lib/uploads";
import { getUploadObject } from "@/lib/storage";
import { getNodeUpload, isStorageNodeConfigured } from "@/lib/storage-node";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type UploadRow = {
  owner_id: string;
  visibility: "private" | "shared";
  mime_type: string;
  byte_size: number;
  file_bytes: Buffer | Uint8Array;
  storage_key: string | null;
};

function streamBytes(bytes: Uint8Array): ReadableStream<Uint8Array> {
  let offset = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= bytes.byteLength) {
        controller.close();
        return;
      }
      const end = Math.min(offset + 256 * 1024, bytes.byteLength);
      controller.enqueue(bytes.subarray(offset, end));
      offset = end;
    },
  });
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to view this file." }, { status: 401 });

  const { id } = await context.params;
  const row = await get<UploadRow>(
    "SELECT owner_id, visibility, mime_type, byte_size, file_bytes, storage_key FROM uploads WHERE id = ?",
    id,
  );
  if (!row) return NextResponse.json({ error: "File not found." }, { status: 404 });
  if (row.visibility !== "shared" && row.owner_id !== user.id) {
    const inThread = await get<{ one: number }>(
      `SELECT 1 AS one FROM messages m JOIN thread_members tm ON tm.thread_id = m.thread_id
       WHERE tm.user_id = ? AND m.media_url LIKE ? LIMIT 1`,
      user.id,
      `/api/uploads/${id}?%`,
    );
    if (!inThread) {
      // Keep a private file indistinguishable from a missing file.
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }
  }

  if (row.storage_key && isStorageNodeConfigured()) {
    try {
      const upstream = await getNodeUpload(row.storage_key, request.headers.get("range"));
      if (upstream.ok && upstream.body) {
        const headers = new Headers({
          "content-type": upstream.headers.get("content-type") ?? row.mime_type,
          "cache-control": "private, no-store",
          "x-content-type-options": "nosniff",
          "accept-ranges": "bytes",
          "content-disposition": "inline",
        });
        for (const name of ["content-length", "content-range"]) {
          const value = upstream.headers.get(name);
          if (value) headers.set(name, value);
        }
        return new NextResponse(upstream.body, { status: upstream.status === 206 ? 206 : 200, headers });
      }
    } catch {
      // The PC may be off. Fall through to the local or database copy.
    }
  }

  const localPath = row.storage_key ? localUploadFilePath(row.storage_key) : null;
  if (localPath) {
    try {
      const stat = await fs.promises.stat(localPath);
      if (!stat.isFile()) throw new Error("Not a file");
      const headers = new Headers({
        "content-type": row.mime_type,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
        "accept-ranges": "bytes",
        "content-disposition": "inline",
      });
      let start = 0;
      let end = stat.size - 1;
      let status = 200;
      const range = request.headers.get("range");
      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
        if (!match) {
          headers.set("content-range", `bytes */${stat.size}`);
          return new NextResponse(null, { status: 416, headers });
        }
        if (!match[1]) {
          const suffix = Number(match[2]);
          if (!Number.isFinite(suffix) || suffix <= 0) {
            headers.set("content-range", `bytes */${stat.size}`);
            return new NextResponse(null, { status: 416, headers });
          }
          start = Math.max(0, stat.size - Math.min(suffix, stat.size));
          end = stat.size - 1;
        } else {
          start = Number(match[1]);
          end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
        }
        if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= stat.size) {
          headers.set("content-range", `bytes */${stat.size}`);
          return new NextResponse(null, { status: 416, headers });
        }
        status = 206;
        headers.set("content-range", `bytes ${start}-${end}/${stat.size}`);
      }
      headers.set("content-length", String(end - start + 1));
      const stream = Readable.toWeb(fs.createReadStream(localPath, { start, end })) as ReadableStream<Uint8Array>;
      return new NextResponse(stream, { status, headers });
    } catch {
      // Fall through to S3/DB in case this local copy is unavailable.
    }
  }

  const local = row.storage_key ? await readLocalUpload(row.storage_key) : null;
  if (row.storage_key && !local) {
    try {
      const object = await getUploadObject(row.storage_key, request.headers.get("range"));
      const body = object.Body?.transformToWebStream();
      if (!body) return NextResponse.json({ error: "File not found." }, { status: 404 });
      const headers = new Headers({
        "content-type": object.ContentType ?? row.mime_type,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
        "accept-ranges": "bytes",
        "content-disposition": "inline",
      });
      if (object.ContentLength) headers.set("content-length", String(object.ContentLength));
      if (object.ContentRange) headers.set("content-range", object.ContentRange);
      return new NextResponse(body, { status: object.ContentRange ? 206 : 200, headers });
    } catch {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }
  }
  const bytes = local ?? Buffer.from(row.file_bytes);
  const total = bytes.byteLength;
  const headers = new Headers({
    "content-type": row.mime_type,
    // Access can change, so never let a browser reuse a signed-in response
    // after sign-out or after the owner makes the file private again.
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
    "accept-ranges": "bytes",
    "content-disposition": "inline",
  });

  const range = request.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
    if (match) {
      let start: number;
      let end: number;
      if (!match[1]) {
        // "bytes=-500" means the last 500 bytes, not the first 500.
        const suffix = Number(match[2]);
        if (!Number.isFinite(suffix) || suffix <= 0) {
          headers.set("content-range", `bytes */${total}`);
          return new NextResponse(null, { status: 416, headers });
        }
        start = Math.max(0, total - Math.min(suffix, total));
        end = total - 1;
      } else {
        start = Number(match[1]);
        end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      }
      if (Number.isFinite(start) && Number.isFinite(end) && start <= end && start < total) {
        const slice = bytes.subarray(start, end + 1);
        headers.set("content-range", `bytes ${start}-${end}/${total}`);
        headers.set("content-length", String(slice.byteLength));
        return new NextResponse(streamBytes(slice), { status: 206, headers });
      }
    }
    headers.set("content-range", `bytes */${total}`);
    return new NextResponse(null, { status: 416, headers });
  }

  headers.set("content-length", String(total));
  return new NextResponse(streamBytes(bytes), { status: 200, headers });
}
