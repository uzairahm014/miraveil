import { getSessionUser } from "@/lib/auth";
import { get, run } from "@/lib/db";
import { addClaim } from "@/lib/worlds-claims";
import { isWorldId } from "@/lib/worlds-meta";
import { allMissionsDone, normalizeDaily } from "@/app/worlds/lib/missions";
import type { DailySave } from "@/app/worlds/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Claim today's aura badge. The server checks the stored save for today's
 * missions, records the claim once per district and day, and returns the real
 * badge count. Repeating the call on the same day changes nothing.
 */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to claim your daily badge." }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object") throw new Error("bad body");
    body = parsed as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Bad claim request." }, { status: 400 });
  }

  const world = body.world;
  const date = body.date;
  if (!isWorldId(world)) return Response.json({ error: "Unknown world." }, { status: 400 });
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return Response.json({ error: "Bad date." }, { status: 400 });
  }
  // Accept the player's local day, which can be one day away from the server's UTC day.
  const todayUtc = new Date().toISOString().slice(0, 10);
  const dayGap = Math.abs(Date.parse(`${date}T00:00:00Z`) - Date.parse(`${todayUtc}T00:00:00Z`));
  if (!Number.isFinite(dayGap) || dayGap > 86400000) {
    return Response.json({ error: "That day is not today." }, { status: 400 });
  }

  try {
    const row = await get<{ save: string }>(
      "SELECT save FROM world_saves WHERE user_id = ? AND world = ?",
      user.id,
      world,
    );
    if (!row) {
      return Response.json({ error: "Your save is not synced yet. Try again." }, { status: 409 });
    }
    let stored: Record<string, unknown>;
    try {
      stored = JSON.parse(row.save) as Record<string, unknown>;
    } catch {
      return Response.json({ error: "Your saved progress is unreadable." }, { status: 409 });
    }
    const rawDaily = stored.daily as DailySave | null | undefined;
    if (!rawDaily || typeof rawDaily !== "object" || Array.isArray(rawDaily) || rawDaily.date !== date) {
      return Response.json({ error: "Today's missions are not in your saved progress yet. Try again." }, { status: 409 });
    }
    const daily = normalizeDaily(rawDaily, date);
    if (!allMissionsDone(world, daily)) {
      return Response.json({ error: "Finish all three missions first." }, { status: 409 });
    }

    const { badges, already } = await addClaim(user.id, world, date);
    stored.badges = badges;
    stored.daily = { ...daily, claimed: true };
    await run(
      "UPDATE world_saves SET save = ? WHERE user_id = ? AND world = ?",
      JSON.stringify(stored),
      user.id,
      world,
    );
    return Response.json({ ok: true, badges, already, date, claimed: true });
  } catch {
    return Response.json({ error: "Could not claim the daily badge. Try again." }, { status: 500 });
  }
}
