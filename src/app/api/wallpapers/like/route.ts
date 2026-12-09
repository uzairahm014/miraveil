import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to save favourites." }, { status: 401 });
  }
  const body = await request.json().catch(() => null) as { id?: string } | null;
  const id = body?.id;
  if (!id || typeof id !== "string") {
    return NextResponse.json({ error: "Missing wallpaper id." }, { status: 400 });
  }
  const wallpaper = await get<{ id: string; likes: number }>("SELECT id, likes FROM wallpapers WHERE id = ?", id);
  if (!wallpaper) return NextResponse.json({ error: "Wallpaper not found." }, { status: 404 });

  const existing = await get("SELECT 1 AS x FROM wallpaper_likes WHERE wallpaper_id = ? AND user_id = ?", id, user.id);
  if (existing) {
    await run("DELETE FROM wallpaper_likes WHERE wallpaper_id = ? AND user_id = ?", id, user.id);
    await run("UPDATE wallpapers SET likes = GREATEST(likes - 1, 0) WHERE id = ?", id);
  } else {
    await run(
      "INSERT INTO wallpaper_likes (wallpaper_id, user_id, created_at) VALUES (?, ?, ?)",
      id,
      user.id,
      new Date().toISOString(),
    );
    await run("UPDATE wallpapers SET likes = likes + 1 WHERE id = ?", id);
  }

  const next = await get<{ likes: number }>("SELECT likes FROM wallpapers WHERE id = ?", id);
  return NextResponse.json({ liked: !existing, likes: Number(next?.likes ?? 0) });
}
