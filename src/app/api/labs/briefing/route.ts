import { jsonError } from "@/lib/ai";
import { all, get } from "@/lib/db";
import { dailyMissions, normalizeDaily, progressOf, todayKey, type MissionDef } from "@/app/worlds/lib/missions";
import { requireLabUser } from "@/lib/labs-server";
import { loadUpdates } from "@/lib/updates";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const WORLD_NAMES: Record<string, string> = {
  "neon-downtown": "Neon Downtown",
  "sakura-district": "Sakura District",
  "rooftop-loft": "Rooftop Loft",
  aetherveil: "Aetherveil",
};

type WorldSaveRow = { world: string; save: string; updated_at: string };

/** GET gathers the signed-in user's real data for Daily Briefing. */
export async function GET() {
  try {
    const user = await requireLabUser();
    const date = todayKey();

    const watchlistRows = await all<{
      anime_id: number;
      status: string;
      score: number | null;
      updated_at: string;
      title: string | null;
      cover: string | null;
    }>(
      `SELECT w.anime_id, w.status, w.score, w.updated_at, a.title, a.cover
       FROM watchlist w LEFT JOIN anime a ON a.id = w.anime_id
       WHERE w.user_id = ? ORDER BY w.updated_at DESC LIMIT 12`,
      user.id,
    );

    const progressRows = await all<{ ref: string; label: string | null; position: number; duration: number; updated_at: string }>(
      `SELECT ref, label, position, duration, updated_at FROM progress
       WHERE user_id = ? AND kind = 'episode' ORDER BY updated_at DESC LIMIT 6`,
      user.id,
    );

    let unread = 0;
    try {
      const row = await get<{ n: number | string }>(
        "SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL",
        user.id,
      );
      unread = Number(row?.n ?? 0);
    } catch {
      unread = 0;
    }

    const saveRows = await all<WorldSaveRow>(
      "SELECT world, save, updated_at FROM world_saves WHERE user_id = ? ORDER BY updated_at DESC",
      user.id,
    );
    const worlds = saveRows.map((row) => {
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(row.save) as Record<string, unknown>;
      } catch {
        parsed = {};
      }
      let missions: { label: string; target: number; progress: number; done: boolean }[] = [];
      const daily = normalizeDaily(parsed.daily as Parameters<typeof normalizeDaily>[0], date);
      try {
        const defs: MissionDef[] = dailyMissions(row.world as Parameters<typeof dailyMissions>[0], date);
        missions = defs.map((m) => {
          const p = Math.min(m.target, progressOf(daily, m.id));
          return { label: m.label, target: m.target, progress: p, done: p >= m.target };
        });
      } catch {
        missions = [];
      }
      return {
        world: row.world,
        name: WORLD_NAMES[row.world] ?? row.world,
        shards: Array.isArray(parsed.shards) ? (parsed.shards as unknown[]).length : 0,
        playtimeSec: Number(parsed.playtimeSec ?? 0) || 0,
        updatedAt: row.updated_at,
        missions,
        claimed: Boolean(daily.claimed),
      };
    });

    const updates = loadUpdates().entries.slice(0, 3).map((entry) => ({
      version: entry.version,
      title: entry.title,
      date: entry.date,
      summary: entry.summary,
    }));

    return Response.json({
      ok: true,
      date,
      generatedAt: new Date().toISOString(),
      user: { handle: user.handle, displayName: user.display_name || user.handle },
      watchlist: watchlistRows.map((row) => ({
        animeId: row.anime_id,
        title: row.title || `Anime #${row.anime_id}`,
        cover: row.cover,
        status: row.status,
        score: row.score,
        updatedAt: row.updated_at,
      })),
      continueWatching: progressRows.map((row) => ({
        ref: row.ref,
        label: row.label || row.ref,
        position: Number(row.position) || 0,
        duration: Number(row.duration) || 0,
        percent: row.duration > 0 ? Math.min(100, Math.round((row.position / row.duration) * 100)) : 0,
        updatedAt: row.updated_at,
      })),
      updates,
      worlds,
      unreadNotifications: unread,
    });
  } catch (error) {
    return jsonError(error);
  }
}
