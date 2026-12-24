import { NextResponse } from "next/server";
import { requireUser, Unauthorized } from "@/lib/auth";
import { get } from "@/lib/db";
import { getUploadObject, isStorageConfigured } from "@/lib/storage";
import { getNodeUpload, isStorageNodeConfigured } from "@/lib/storage-node";
import { readLocalUpload } from "@/lib/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type UploadRow = {
  id: string;
  owner_id: string;
  kind: string;
  mime_type: string;
  byte_size: number;
  visibility: string;
  file_bytes: Buffer | Uint8Array | null;
  storage_key: string | null;
};

type ByteRange = { start: number; end: number };

/** Parses one "bytes=start-end" range. Returns null when it is not satisfiable. */
function parseRange(header: string, size: number): ByteRange | null {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  if (!match || (match[1] === "" && match[2] === "")) return null;
  let start: number;
  let end: number;
  if (match[1] === "") {
    const suffix = Number(match[2]);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === "" ? size - 1 : Math.min(size - 1, Number(match[2]));
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= size) return null;
  return { start, end };
}

async function serve(request: Request, rawId: string, headOnly: boolean): Promise<Response> {
  const user = await requireUser();
  const id = decodeURIComponent(rawId);
  if (!/^up_[a-zA-Z0-9]{4,64}$/.test(id)) {
    return NextResponse.json({ error: "Upload not found." }, { status: 404 });
  }
  const row = await get<UploadRow>(
    "SELECT id, owner_id, kind, mime_type, byte_size, visibility, file_bytes, storage_key FROM uploads WHERE id = ?",
    id,
  );
  if (!row) return NextResponse.json({ error: "Upload not found." }, { status: 404 });
  const canRead = row.owner_id === user.id || row.visibility === "shared" || user.role === "owner";
  if (!canRead) return NextResponse.json({ error: "This file is private." }, { status: 403 });

  const size = Math.max(1, Number(row.byte_size) || 1);
  const rangeHeader = request.headers.get("range");
  const range = rangeHeader ? parseRange(rangeHeader, size) : null;
  const headers = new Headers({
    "content-type": row.mime_type || "application/octet-stream",
    "accept-ranges": "bytes",
    "cache-control": "private, max-age=0, no-store",
    "content-disposition": "inline",
    "x-content-type-options": "nosniff",
  });
  if (rangeHeader && !range) {
    return new Response(null, { status: 416, headers: { "accept-ranges": "bytes", "content-range": `bytes */${size}` } });
  }
  const rangeValue = range ? `bytes=${range.start}-${range.end}` : null;

  // 1. Files on the owner's storage node (this PC) are streamed straight through.
  if (row.storage_key && isStorageNodeConfigured()) {
    try {
      const upstream = await getNodeUpload(row.storage_key, rangeValue);
      if (upstream.ok) {
        const out = new Headers(headers);
        const length = upstream.headers.get("content-length");
        const contentRange = upstream.headers.get("content-range");
        const contentType = upstream.headers.get("content-type");
        if (length) out.set("content-length", length);
        if (contentRange) out.set("content-range", contentRange);
        if (contentType) out.set("content-type", contentType);
        const body = headOnly ? null : await upstream.arrayBuffer();
        return new Response(body, { status: upstream.status, headers: out });
      }
    } catch {
      /* fall through to the local copy or the database copy */
    }
  }

  // 2. Files in the private S3-compatible bucket.
  if (row.storage_key && isStorageConfigured()) {
    try {
      const object = await getUploadObject(row.storage_key, rangeValue);
      const bytes = object.Body ? Buffer.from(await object.Body.transformToByteArray()) : Buffer.alloc(0);
      const out = new Headers(headers);
      out.set("content-length", String(bytes.length));
      if (object.ContentRange) out.set("content-range", object.ContentRange);
      if (object.ContentType) out.set("content-type", object.ContentType);
      return new Response(headOnly ? null : new Uint8Array(bytes), {
        status: object.ContentRange ? 206 : 200,
        headers: out,
      });
    } catch {
      /* fall through to the local copy or the database copy */
    }
  }

  // 3. Files on the local SSD folder, or the bytes kept in Postgres.
  let bytes: Buffer | null = null;
  if (row.storage_key) bytes = await readLocalUpload(row.storage_key);
  if (!bytes && row.file_bytes) bytes = Buffer.from(row.file_bytes);
  if (!bytes || bytes.length === 0) {
    return NextResponse.json({ error: "The file is missing from storage." }, { status: 404 });
  }
  const total = bytes.length;
  const local = rangeHeader ? parseRange(rangeHeader, total) : null;
  if (rangeHeader && !local) {
    return new Response(null, { status: 416, headers: { "accept-ranges": "bytes", "content-range": `bytes */${total}` } });
  }
  const slice = local ? bytes.subarray(local.start, local.end + 1) : bytes;
  headers.set("content-length", String(slice.length));
  if (local) headers.set("content-range", `bytes ${local.start}-${local.end}/${total}`);
  return new Response(headOnly ? null : new Uint8Array(slice), { status: local ? 206 : 200, headers });
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    return await serve(request, id, false);
  } catch (error) {
    if (error instanceof Unauthorized) return NextResponse.json({ error: "Sign in to read this file." }, { status: 401 });
    return NextResponse.json({ error: "The file could not be read." }, { status: 500 });
  }
}

export async function HEAD(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    return await serve(request, id, true);
  } catch (error) {
    if (error instanceof Unauthorized) return new Response(null, { status: 401 });
    return new Response(null, { status: 500 });
  }
}
