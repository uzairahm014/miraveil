import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getLeaderboard, isLeaderboardWorld } from "@/lib/worlds-leaderboard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/worlds/leaderboard?world=neon-downtown
 * Signed-in only. Returns the top 20 real saves for a district plus the
 * caller's own rank. No demo rows: an empty board stays empty.
 */
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false, error: "Sign in to see the leaderboard." }, { status: 401 });
  const worldParam = new URL(request.url).searchParams.get("world") || "neon-downtown";
  if (!isLeaderboardWorld(worldParam)) {
    return NextResponse.json({ ok: false, error: "Unknown world." }, { status: 400 });
  }
  try {
    const data = await getLeaderboard(worldParam, user.id);
    return NextResponse.json(
      { ok: true, world: worldParam, total: data.total, players: data.players, me: data.me },
      { headers: { "cache-control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ ok: false, error: "Could not load the leaderboard." }, { status: 500 });
  }
}
