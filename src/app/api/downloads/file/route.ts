import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { get } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import clips from "@/data/clips.json";
import tracks from "@/data/music.json";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PUBLIC = path.join(process.cwd(), "public");

function safePublic(relative: string): string | null {
  if (!relative.startsWith("/")) return null;
  const clean = relative.split("?")[0];
  const full = path.join(PUBLIC, ...clean.split("/").filter(Boolean));
  return full.startsWith(PUBLIC) ? full : null;
}

function typeFor(file: string): string {
  const ext = file.split(".").pop()?.toLowerCase();
  if (ext === "mp4") return "video/mp4";
  if (ext === "webm") return "video/webm";
  if (ext === "mp3") return "audio/mpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  return "image/jpeg";
}

type Resolved = { file: string; name: string };

async function resolve(id: string): Promise<Resolved | null> {
  const [kind, key] = id.split(":");
  if (!kind || !key) return null;
  const user = await getSessionUser();

  if (kind === "wallpaper" || kind === "upload") {
    const row = await get<{
      id: string; title: string; kind: string; thumb_url: string | null; video_url: string | null;
      origin: string; uploaded_by: string | null;
    }>("SELECT id, title, kind, thumb_url, video_url, origin, uploaded_by FROM wallpapers WHERE id = ?", key);
    if (!row) return null;
    const allowed = row.origin === "miraveil-original" || (row.origin === "upload" && user && row.uploaded_by === user.id);
    if (!allowed) return null;
    const source = row.video_url?.startsWith("/") ? row.video_url : row.thumb_url;
    const file = source ? safePublic(source) : null;
    if (!file) return null;
    const ext = path.extname(file) || (row.kind === "live" ? ".mp4" : ".jpg");
    const name = `${row.kind === "live" ? "live" : "still"}-${row.title.replace(/[^\w -]/g, "").trim() || row.id}${ext}`;
    return { file, name };
  }

  if (kind === "clip") {
    const clip = (clips as { id: string; title: string; src: string }[]).find((item) => item.id === key);
    const file = clip ? safePublic(clip.src) : null;
    return clip && file ? { file, name: `${clip.title} [${clip.id}].mp4` } : null;
  }

  if (kind === "music") {
    const track = (tracks as { id: string; title: string; src: string }[]).find((item) => item.id === key);
    const file = track ? safePublic(track.src) : null;
    return track && file ? { file, name: `${track.title} [${track.id}].mp3` } : null;
  }

  if (kind === "generated") {
    if (!user) return null;
    const row = await get<{ id: string; prompt: string; url: string | null }>(
      "SELECT id, prompt, url FROM image_jobs WHERE id = ? AND user_id = ? AND status = 'complete'",
      key,
      user.id,
    );
    if (!row?.url?.startsWith("/generated/")) return null;
    const file = safePublic(row.url);
    if (!file) return null;
    return { file, name: `ai-${row.prompt.slice(0, 40).replace(/[^\w -]/g, "").trim() || row.id}.png` };
  }

  return null;
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  const resolved = await resolve(id);
  if (!resolved) return NextResponse.json({ error: "This file is not available for download." }, { status: 403 });

  let stat: fs.Stats;
  try {
    stat = fs.statSync(resolved.file);
    if (!stat.isFile()) throw new Error("not a file");
  } catch {
    return NextResponse.json({ error: "The file is missing on the server." }, { status: 404 });
  }

  const rangeHeader = request.headers.get("range");
  let start = 0;
  let end = stat.size - 1;
  let ranged = false;
  if (rangeHeader) {
    const spec = rangeHeader.replace(/^bytes=/i, "").trim();
    const parts = spec.split("-");
    const valid = spec && !spec.includes(",") && parts.length === 2 && (parts[0] !== "" || parts[1] !== "");
    if (!valid) {
      return new NextResponse(null, {
        status: 416,
        headers: { "content-range": `bytes */${stat.size}`, "accept-ranges": "bytes" },
      });
    }
    if (parts[0] === "") {
      const suffix = Number(parts[1]);
      if (!Number.isInteger(suffix) || suffix <= 0) {
        return new NextResponse(null, { status: 416, headers: { "content-range": `bytes */${stat.size}` } });
      }
      start = Math.max(0, stat.size - suffix);
    } else {
      start = Number(parts[0]);
      if (parts[1] !== "") end = Math.min(Number(parts[1]), stat.size - 1);
    }
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start > end || start >= stat.size) {
      return new NextResponse(null, {
        status: 416,
        headers: { "content-range": `bytes */${stat.size}`, "accept-ranges": "bytes" },
      });
    }
    ranged = true;
  }
  const headers = new Headers({
    "content-type": typeFor(resolved.file),
    "content-length": String(end - start + 1),
    "content-disposition": `attachment; filename="${resolved.name.replace(/["\\]/g, "")}"`,
    "accept-ranges": "bytes",
    "cache-control": "no-store",
  });
  if (ranged) headers.set("content-range", `bytes ${start}-${end}/${stat.size}`);
  const stream = Readable.toWeb(fs.createReadStream(resolved.file, { start, end })) as unknown as BodyInit;
  return new NextResponse(stream, {
    status: ranged ? 206 : 200,
    headers,
  });
}
