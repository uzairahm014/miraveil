import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { zipSync } from "fflate";
import { get } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { premiumAccess } from "@/lib/premium";
import clips from "@/data/clips.json";
import tracks from "@/data/music.json";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PUBLIC = path.join(process.cwd(), "public");
const MAX_TOTAL = 90 * 1024 * 1024;

function safePublic(relative: string): string | null {
  if (!relative.startsWith("/")) return null;
  const clean = relative.split("?")[0];
  const full = path.join(PUBLIC, ...clean.split("/").filter(Boolean));
  if (!full.startsWith(PUBLIC)) return null;
  return full;
}

function addFile(files: Record<string, Uint8Array>, source: string | null, name: string, total: { bytes: number }): boolean {
  if (!source) return false;
  const full = safePublic(source);
  if (!full || !fs.existsSync(full)) return false;
  try {
    const stat = fs.statSync(full);
    if (!stat.isFile() || stat.size > 40 * 1024 * 1024) return false;
    if (total.bytes + stat.size > MAX_TOTAL) return false;
    files[name] = fs.readFileSync(full);
    total.bytes += stat.size;
    return true;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const ids = Array.isArray(body?.ids) ? (body.ids as unknown[]).filter((id): id is string => typeof id === "string") : [];
  if (!ids.length) return NextResponse.json({ error: "Select at least one file." }, { status: 400 });
  if (ids.length > 80) return NextResponse.json({ error: "Too many files in one archive. Select up to 80." }, { status: 400 });

  const user = await getSessionUser();
  const access = await premiumAccess(user?.id ?? null);
  if (!access.allowed) {
    return NextResponse.json(
      {
        error:
          access.reason ??
          "Batch downloads move to the post-launch plan after 100,000 members. Founding members keep access.",
      },
      { status: 402 },
    );
  }
  const files: Record<string, Uint8Array> = {};
  const total = { bytes: 0 };
  const skipped: string[] = [];

  for (const id of ids) {
    const [kind, key] = id.split(":");
    if (!kind || !key) continue;

    if (kind === "wallpaper" || kind === "upload") {
      const row = await get<{ id: string; title: string; kind: string; thumb_url: string | null; video_url: string | null; origin: string; uploaded_by: string | null }>(
        "SELECT id, title, kind, thumb_url, video_url, origin, uploaded_by FROM wallpapers WHERE id = ?",
        key,
      );
      if (!row) {
        skipped.push(id);
        continue;
      }
      const allowed = row.origin === "miraveil-original" || (row.origin === "upload" && user && row.uploaded_by === user.id);
      if (!allowed) {
        skipped.push(id);
        continue;
      }
      const source = row.video_url?.startsWith("/") ? row.video_url : row.thumb_url;
      const ext = source?.split(".").pop()?.split("?")[0] || (row.kind === "live" ? "mp4" : "jpg");
      const name = `${row.kind === "live" ? "live" : "still"}/${row.title.replace(/[^\w -]/g, "").trim() || row.id}.${ext}`;
      if (!addFile(files, source, name, total)) skipped.push(id);
      continue;
    }

    if (kind === "clip") {
      const clip = (clips as { id: string; title: string; src: string }[]).find((item) => item.id === key);
      if (!clip) {
        skipped.push(id);
        continue;
      }
      if (!addFile(files, clip.src, `clips/${clip.title} [${clip.id}].mp4`, total)) skipped.push(id);
      continue;
    }

    if (kind === "music") {
      const track = (tracks as { id: string; title: string; src: string }[]).find((item) => item.id === key);
      if (!track) {
        skipped.push(id);
        continue;
      }
      if (!addFile(files, track.src, `music/${track.title} [${track.id}].mp3`, total)) skipped.push(id);
      continue;
    }

    if (kind === "generated") {
      if (!user) {
        skipped.push(id);
        continue;
      }
      const row = await get<{ id: string; prompt: string; url: string | null }>(
        "SELECT id, prompt, url FROM image_jobs WHERE id = ? AND user_id = ? AND status = 'complete'",
        key,
        user.id,
      );
      if (!row?.url?.startsWith("/generated/")) {
        skipped.push(id);
        continue;
      }
      if (!addFile(files, row.url, `ai/${row.prompt.slice(0, 40).replace(/[^\w -]/g, "").trim() || row.id}.png`, total)) {
        skipped.push(id);
      }
      continue;
    }
  }

  if (!Object.keys(files).length) {
    return NextResponse.json(
      {
        error:
          "None of the selected files can be included. Miraveil packs only its own originals, your uploads and your generated images.",
      },
      { status: 422 },
    );
  }

  const archive = zipSync(files, { level: 0 });
  return new NextResponse(archive as unknown as BodyInit, {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="miraveil-downloads-${new Date().toISOString().slice(0, 10)}.zip"`,
      "content-length": String(archive.byteLength),
      "cache-control": "no-store",
      "x-miraveil-skipped": String(skipped.length),
    },
  });
}
