import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { all, get, run, uid, type Row } from "@/lib/db";
import { awardPoints } from "@/lib/community";
import { mapCard } from "@/lib/wallpapers";
import { markUploadsShared, resolveFormFile, storeFile, uploadErrorMessage } from "@/lib/uploads";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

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

  const own = await get<{ c: number }>("SELECT COUNT(*) AS c FROM wallpapers WHERE uploaded_by = ?", user.id);
  if (Number(own?.c ?? 0) >= 100) {
    return NextResponse.json({ error: "You have reached the 100-upload limit for this account." }, { status: 429 });
  }

  try {
    const resolved = await resolveFormFile(form, user.id, ["image", "video"]);
    if ("pending" in resolved) return NextResponse.json(resolved, { status: 202 });
    if ("stored" in resolved) return Response.json(resolved, { status: 201, headers: { "cache-control": "no-store" } });
    const saved = await storeFile(resolved, user.id, ["image", "video"]);
    await markUploadsShared(user.id, [saved.url]);
    const title = String(form.get("title") ?? "").trim().slice(0, 90) || resolved.name.replace(/\.[^.]+$/, "").slice(0, 90);
    const id = uid("wp_");
    const now = new Date().toISOString();
    const live = saved.kind === "video";
    await run(
      `INSERT INTO wallpapers
       (id, title, kind, category, style, orientation, anime, character, colours, effect, tags,
        thumb_url, video_url, source_url, external_url, asset_type, mature, featured, verified_media,
        downloads, likes, origin, created_at, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, '', '', '', '', ?, ?, ?, NULL, NULL, ?, 0, 0, 0, 0, 0, 'upload', ?, ?)`,
      id,
      title,
      live ? "live" : "static",
      "Your uploads",
      live ? "Live" : "Original",
      live ? "Landscape" : "",
      "upload",
      saved.url,
      live ? saved.url : null,
      saved.kind,
      now,
      user.id,
    );

    await awardPoints(user.id, "first_upload", 20, "First upload bonus", user.id);
    const row = await get<Row>("SELECT * FROM wallpapers WHERE id = ?", id);
    return NextResponse.json({ item: row ? mapCard(row) : null, file: saved }, { status: 201 });
  } catch (error) {
    const { message, status } = uploadErrorMessage(error);
    return NextResponse.json({ error: message }, { status });
  }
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

  const uploadIds = new Set<string>();
  for (const candidate of [row.video_url, row.thumb_url]) {
    const match = candidate?.match(/^\/api\/uploads\/(up_[a-zA-Z0-9]+)\?/);
    if (match) uploadIds.add(match[1]);
  }
  for (const uploadId of uploadIds) {
    await run("DELETE FROM uploads WHERE id = ? AND owner_id = ?", uploadId, user.id);
  }
  await run("DELETE FROM wallpapers WHERE id = ?", id);
  return NextResponse.json({ ok: true });
}
