import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { getSessionUser } from "@/lib/auth";
import { all, get, run, uid, type Row } from "@/lib/db";
import { awardPoints } from "@/lib/community";
import { mapCard } from "@/lib/wallpapers";
import { putUpload } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BYTES = 40 * 1024 * 1024;
const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "wallpapers");
const ALLOWED_EXT = new Set(["mp4", "webm", "mov", "jpg", "jpeg", "png", "webp"]);

const TYPES: Record<string, { ext: string; kind: "live" | "static"; assetType: string }> = {
  "video/mp4": { ext: "mp4", kind: "live", assetType: "video" },
  "video/webm": { ext: "webm", kind: "live", assetType: "video" },
  "video/quicktime": { ext: "mov", kind: "live", assetType: "video" },
  "image/jpeg": { ext: "jpg", kind: "static", assetType: "image" },
  "image/png": { ext: "png", kind: "static", assetType: "image" },
  "image/webp": { ext: "webp", kind: "static", assetType: "image" },
};

async function sniff(file: File): Promise<string | null> {
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return "video/webm";
  if (String.fromCharCode(...bytes.slice(4, 8)) === "ftyp") {
    const brand = String.fromCharCode(...bytes.slice(8, 12));
    if (brand.startsWith("qt")) return "video/quicktime";
    return "video/mp4";
  }
  return null;
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ items: [] });
  const rows = await all<Row>(
    "SELECT * FROM wallpapers WHERE uploaded_by = ? ORDER BY created_at DESC LIMIT 60",
    user.id,
  );
  return NextResponse.json({ items: rows.map(mapCard) });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to upload a wallpaper." }, { status: 401 });

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Expected a multipart form." }, { status: 400 });

  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 });
  if (file.size === 0) return NextResponse.json({ error: "The file is empty." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "The file is larger than 40 MB." }, { status: 413 });

  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_EXT.has(extension)) {
    return NextResponse.json(
      { error: "The filename must end in .mp4, .webm, .mov, .jpg, .jpeg, .png or .webp." },
      { status: 415 },
    );
  }

  const detected = await sniff(file);
  if (!detected || !TYPES[detected]) {
    return NextResponse.json(
      { error: "Use MP4, WebM, MOV, JPEG, PNG or WebP. The file contents must match the format. Animated GIF is not accepted." },
      { status: 415 },
    );
  }
  const info = TYPES[detected];

  const title = String(form.get("title") ?? "").trim().slice(0, 90) || file.name.replace(/\.[^.]+$/, "").slice(0, 90);
  const own = await get<{ c: number }>("SELECT COUNT(*) AS c FROM wallpapers WHERE uploaded_by = ?", user.id);
  if (Number(own?.c ?? 0) >= 100) {
    return NextResponse.json({ error: "You have reached the 100-upload limit for this account." }, { status: 429 });
  }
  const id = uid("wp_");
  const filename = `${id}.${info.ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  let url: string;
  try {
    url = await putUpload(buffer, `wallpapers/${filename}`, detected);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Object storage is not configured." },
      { status: 503 },
    );
  }
  const now = new Date().toISOString();
  await run(
    `INSERT INTO wallpapers
     (id, title, kind, category, style, orientation, anime, character, colours, effect, tags,
      thumb_url, video_url, source_url, external_url, asset_type, mature, featured, verified_media,
      downloads, likes, origin, created_at, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?, '', '', '', '', ?, ?, ?, NULL, NULL, ?, 0, 0, 0, 0, 0, 'upload', ?, ?)`,
    id,
    title,
    info.kind,
    "Your uploads",
    info.kind === "live" ? "Live" : "Original",
    info.kind === "live" ? "Landscape" : "",
    "upload",
    url,
    info.kind === "live" ? url : null,
    info.assetType,
    now,
    user.id,
  );

  await awardPoints(user.id, "first_upload", 20, "First upload bonus", user.id);
  const row = await get<Row>("SELECT * FROM wallpapers WHERE id = ?", id);
  return NextResponse.json({ item: row ? mapCard(row) : null }, { status: 201 });
}


export async function DELETE(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });

  const row = await get<{ uploaded_by: string | null; video_url: string | null; thumb_url: string | null }>(
    "SELECT uploaded_by, video_url, thumb_url FROM wallpapers WHERE id = ?",
    id,
  );
  if (!row) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (row.uploaded_by !== user.id) return NextResponse.json({ error: "You can only delete your own uploads." }, { status: 403 });

  for (const candidate of [row.video_url, row.thumb_url]) {
    if (!candidate || !candidate.startsWith("/uploads/wallpapers/")) continue;
    const target = path.resolve(process.cwd(), "public", candidate.replace(/^\//, ""));
    const root = path.resolve(UPLOAD_DIR);
    if (!target.startsWith(root)) continue;
    await fs.unlink(target).catch(() => undefined);
  }
  await run("DELETE FROM wallpapers WHERE id = ?", id);
  return NextResponse.json({ ok: true });
}
