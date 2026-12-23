import { all } from "./db";
import { isWorldId, type WorldId } from "./worlds-meta";

export type LeaderboardWorld = WorldId;

export type LeaderRow = {
  rank: number;
  handle: string;
  name: string;
  characterId: string;
  shards: number;
  arcadeBest: number;
  reflexBest: number;
  badges: number;
  playtimeSec: number;
  score: number;
  updatedAt: string;
  isMe: boolean;
};

export const LEADERBOARD_LIMIT = 20;

export function isLeaderboardWorld(value: unknown): value is LeaderboardWorld {
  return isWorldId(value);
}

/** The one score formula used by the API and the page. */
export function scoreOf(save: { shards: number; arcadeBest: number; badges: number; playtimeSec: number }): number {
  return (
    save.shards * 100 +
    Math.min(200, Math.max(0, save.arcadeBest)) * 15 +
    Math.min(999, Math.max(0, save.badges)) * 30 +
    Math.floor(Math.min(7200, Math.max(0, save.playtimeSec)) / 60)
  );
}

function count(v: unknown, max: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.floor(n)) : 0;
}

type DbRow = { user_id: string; handle: string; display_name: string; save: string; updated_at: string; claims: number | string };

/**
 * Leaderboard built only from stored world saves. Each player has one save
 * per district, so nobody can fill the board twice for the same world. Aura
 * badges are counted from world_daily_claims (the claims table), not the save,
 * so the number on the board is always the real number of claimed days.
 */
export async function getLeaderboard(
  world: LeaderboardWorld,
  userId: string | null,
): Promise<{ players: LeaderRow[]; me: LeaderRow | null; total: number }> {
  let rows: DbRow[] = [];
  try {
    rows = await all<DbRow>(
      "SELECT s.user_id, s.save, s.updated_at, u.handle, u.display_name, (SELECT COUNT(*) FROM world_daily_claims c WHERE c.user_id = s.user_id) AS claims FROM world_saves s JOIN users u ON u.id = s.user_id WHERE s.world = ? ORDER BY s.updated_at DESC",
      world,
    );
  } catch {
    rows = [];
  }

  const ranked: LeaderRow[] = [];
  for (const row of rows) {
    let save: Record<string, unknown>;
    try {
      save = JSON.parse(row.save) as Record<string, unknown>;
    } catch {
      continue;
    }
    const rawShards = Array.isArray(save.shards) ? save.shards : [];
    const shards = new Set(rawShards.filter((n): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 5)).size;
    const arcadeBest = count(save.arcadeBest, 200);
    const badges = count(row.claims, 999);
    const playtimeSec = count(save.playtimeSec, 60 * 60 * 24);
    const reflexBest = count(save.reflexBest, 5000);
    ranked.push({
      rank: 0,
      handle: String(row.handle || "player"),
      name: String(row.display_name || row.handle || "Player"),
      characterId: typeof save.characterId === "string" ? save.characterId : "",
      shards,
      arcadeBest,
      reflexBest,
      badges,
      playtimeSec,
      score: scoreOf({ shards, arcadeBest, badges, playtimeSec }),
      updatedAt: String(row.updated_at || ""),
      isMe: Boolean(userId && row.user_id === userId),
    });
  }

  ranked.sort((a, b) => b.score - a.score || b.shards - a.shards || a.handle.localeCompare(b.handle));
  ranked.forEach((row, i) => {
    row.rank = i + 1;
  });
  const me = ranked.find((row) => row.isMe) ?? null;
  return { players: ranked.slice(0, LEADERBOARD_LIMIT), me, total: ranked.length };
}
