import { all } from "./db";

export type LeaderboardWorld = "neon-downtown" | "sakura-district";
export const LEADERBOARD_WORLDS: LeaderboardWorld[] = ["neon-downtown", "sakura-district"];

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
  return value === "neon-downtown" || value === "sakura-district";
}

/** The one score formula used by the API and the page. */
export function scoreOf(save: { shards: number; arcadeBest: number; badges: number; playtimeSec: number }): number {
  return (
    save.shards * 100 +
    Math.min(999, Math.max(0, save.arcadeBest)) * 15 +
    Math.min(999, Math.max(0, save.badges)) * 30 +
    Math.floor(Math.min(7200, Math.max(0, save.playtimeSec)) / 60)
  );
}

function count(v: unknown, max: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.floor(n)) : 0;
}

type DbRow = { user_id: string; handle: string; display_name: string; save: string; updated_at: string };

/**
 * Real leaderboard built only from stored world saves. Each player has one
 * save per district, so nobody can fill the board twice for the same world.
 */
export async function getLeaderboard(
  world: LeaderboardWorld,
  userId: string | null,
): Promise<{ players: LeaderRow[]; me: LeaderRow | null; total: number }> {
  let rows: DbRow[] = [];
  try {
    rows = await all<DbRow>(
      "SELECT s.user_id, s.save, s.updated_at, u.handle, u.display_name FROM world_saves s JOIN users u ON u.id = s.user_id WHERE s.world = ? ORDER BY s.updated_at DESC LIMIT 1000",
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
    const arcadeBest = count(save.arcadeBest, 999);
    const badges = count(save.badges, 999);
    const playtimeSec = count(save.playtimeSec, 60 * 60 * 24 * 30);
    const reflexBest = count(save.reflexBest, 60000);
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
