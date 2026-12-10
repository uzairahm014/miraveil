import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

const STATUSES = new Set(["plan", "watching", "completed", "on_hold", "dropped", "favourite"]);

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first.", needsAuth: true }, { status: 401 });
  const body = await request.json().catch(() => null);
  const animeId = Number(body?.animeId);
  if (!Number.isInteger(animeId) || animeId <= 0) {
    return NextResponse.json({ error: "Invalid anime id." }, { status: 400 });
  }
  if (!(await get("SELECT id FROM anime WHERE id = ? AND published = 1", animeId))) {
    return NextResponse.json({ error: "Anime not found." }, { status: 404 });
  }

  if (body?.remove === true) {
    await run("DELETE FROM watchlist WHERE user_id = ? AND anime_id = ?", user.id, animeId);
    return NextResponse.json({ ok: true, status: null });
  }

  const status = String(body?.status ?? "");
  if (!STATUSES.has(status)) return NextResponse.json({ error: "Invalid status." }, { status: 400 });
  const scoreRaw = body?.score === null || body?.score === undefined ? null : Number(body.score);
  const score = scoreRaw === null ? null : Math.min(100, Math.max(1, Math.round(scoreRaw)));

  await run(
    `INSERT INTO watchlist (user_id, anime_id, status, score, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, anime_id) DO UPDATE SET status = excluded.status, score = COALESCE(excluded.score, watchlist.score), updated_at = excluded.updated_at`,
    user.id,
    animeId,
    status,
    score,
    new Date().toISOString(),
  );

  if (status === "favourite") {
    await run(
      "INSERT INTO favourites (user_id, kind, ref, created_at) VALUES (?, 'anime', ?, ?) ON CONFLICT DO NOTHING",
      user.id,
      String(animeId),
      new Date().toISOString(),
    );
  }
  return NextResponse.json({ ok: true, status, score });
}
