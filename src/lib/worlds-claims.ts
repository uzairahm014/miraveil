import { get, run } from "./db";
import type { WorldId } from "./worlds-meta";

/**
 * Aura badges are earned only through daily-mission claims stored in
 * world_daily_claims: one row per player, district and local day. The save
 * row's badge count is always copied from here, never from the client.
 */
export async function badgesFor(userId: string): Promise<number> {
  try {
    const row = await get<{ n: number | string }>(
      "SELECT COUNT(*) AS n FROM world_daily_claims WHERE user_id = ?",
      userId,
    );
    const n = Number(row?.n ?? 0);
    return Number.isFinite(n) ? Math.min(999, Math.max(0, Math.floor(n))) : 0;
  } catch {
    return 0;
  }
}

export async function hasClaim(userId: string, world: WorldId, day: string): Promise<boolean> {
  if (!day) return false;
  try {
    const row = await get<{ day: string }>(
      "SELECT day FROM world_daily_claims WHERE user_id = ? AND world = ? AND day = ?",
      userId,
      world,
      day,
    );
    return Boolean(row);
  } catch {
    return false;
  }
}

/** Record today's claim once; a second call for the same district and day changes nothing. */
export async function addClaim(
  userId: string,
  world: WorldId,
  day: string,
): Promise<{ badges: number; already: boolean }> {
  const already = await hasClaim(userId, world, day);
  if (!already) {
    await run(
      "INSERT INTO world_daily_claims (user_id, world, day, claimed_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, world, day) DO NOTHING",
      userId,
      world,
      day,
      new Date().toISOString(),
    );
  }
  return { badges: await badgesFor(userId), already };
}
