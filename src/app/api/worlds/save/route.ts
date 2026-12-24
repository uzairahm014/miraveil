import { getSessionUser } from "@/lib/auth";
import { get, run } from "@/lib/db";
import { normalizeFurniture } from "@/app/worlds/lib/furniture";
import { normalizeNpcs } from "@/app/worlds/lib/npc-data";
import { badgesFor, hasClaim } from "@/lib/worlds-claims";
import { isWorldId, WORLD_BOUNDS, type WorldId } from "@/lib/worlds-meta";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Spawn Z used when a save has no valid position yet. */
const SPAWN_Z: Record<WorldId, number> = { "neon-downtown": 10, "sakura-district": 38, "rooftop-loft": 16, aetherveil: 46 };

/** Upper limits for numbers a browser reports; the score caps them again. */
const LIMITS = {
  arcadeBest: 200,
  reflexBestMin: 30,
  reflexBest: 5000,
  playtimeSec: 60 * 60 * 24,
} as const;

function intIn(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? Math.round(value) : fallback;
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

function numIn(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : fallback;
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

function cleanDaily(raw: unknown): { date: string; progress: Record<string, number>; claimed: boolean } {
  const input = (raw ?? {}) as Record<string, unknown>;
  const date = typeof input.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : "";
  const progress: Record<string, number> = {};
  const progRaw = (input.progress ?? {}) as Record<string, unknown>;
  if (progRaw && typeof progRaw === "object") {
    for (const key of Object.keys(progRaw).slice(0, 16)) {
      if (!/^[nsra]-[a-z]{2,12}$/.test(key)) continue;
      progress[key] = intIn(progRaw[key], 0, 999, 0);
    }
  }
  // "claimed" is always recomputed from world_daily_claims, never taken from the client.
  return { date, progress, claimed: input.claimed === true };
}

/** Keep only known fields so a client cannot store arbitrary data in the save row. */
function cleanSave(raw: unknown, world: WorldId) {
  const input = (raw ?? {}) as Record<string, unknown>;
  const s = (input.settings ?? {}) as Record<string, unknown>;
  const bounds = WORLD_BOUNDS[world];
  const characterId = typeof input.characterId === "string" ? input.characterId : "builtin:shibu";
  const shards = Array.isArray(input.shards)
    ? [...new Set(input.shards.filter((n): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 5))]
    : [];
  const visited = Array.isArray(input.visited)
    ? [...new Set(input.visited.filter((v): v is string => typeof v === "string" && /^[a-z-]{1,24}$/.test(v)))].slice(0, 20)
    : [];
  const cameraMode = s.cameraMode === "first" ? "first" : "third";
  const quality = s.quality === "low" || s.quality === "medium" || s.quality === "high" || s.quality === "ultra" ? s.quality : "high";
  const reflexRaw = intIn(input.reflexBest, 0, LIMITS.reflexBest, 0);
  return {
    version: 1 as const,
    world,
    characterId: /^(builtin|aether):[a-z]{1,20}$/.test(characterId) ? characterId : "builtin:shibu",
    x: Number(numIn(input.x, -bounds.xMax, bounds.xMax, 0).toFixed(2)),
    z: Number(numIn(input.z, bounds.zMin, bounds.zMax, SPAWN_Z[world]).toFixed(2)),
    yaw: Number(numIn(input.yaw, -100, 100, 0).toFixed(3)),
    shards,
    visited,
    drinks: intIn(input.drinks, 0, 99999, 0),
    arcadeBest: intIn(input.arcadeBest, 0, LIMITS.arcadeBest, 0),
    reflexBest: reflexRaw >= LIMITS.reflexBestMin ? reflexRaw : 0,
    fortunes: intIn(input.fortunes, 0, 99999, 0),
    fortuneLuck: typeof input.fortuneLuck === "string" ? input.fortuneLuck.replace(/[^\p{L}\p{N} ·.-]/gu, "").slice(0, 80) : "",
    // Overwritten with the real count from world_daily_claims before the row is written.
    badges: 0,
    daily: cleanDaily(input.daily),
    playtimeSec: intIn(input.playtimeSec, 0, LIMITS.playtimeSec, 0),
    photoCount: intIn(input.photoCount, 0, 100000, 0),
    furniture: normalizeFurniture(input.furniture),
    hangouts: intIn(input.hangouts, 0, 99999, 0),
    npcs: normalizeNpcs(input.npcs, world),
    settings: {
      quality,
      soundOn: s.soundOn !== false,
      volume: Number(numIn(s.volume, 0, 1, 0.5).toFixed(2)),
      cameraMode,
      reducedMotion: s.reducedMotion === true,
    },
  };
}

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to load your world save." }, { status: 401 });
  const world = new URL(request.url).searchParams.get("world");
  if (!isWorldId(world)) return Response.json({ error: "Unknown world." }, { status: 400 });
  try {
    const row = await get<{ save: string; updated_at: string }>(
      "SELECT save, updated_at FROM world_saves WHERE user_id = ? AND world = ?",
      user.id,
      world,
    );
    if (!row) return Response.json({ save: null });
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(row.save);
    } catch {
      parsed = null;
    }
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const rec = parsed as Record<string, unknown>;
      rec.badges = await badgesFor(user.id);
      const daily = rec.daily as { date?: unknown; claimed?: unknown } | undefined;
      if (daily && typeof daily === "object") {
        daily.claimed = typeof daily.date === "string" ? await hasClaim(user.id, world, daily.date) : false;
      }
    }
    return Response.json({ save: parsed, savedAt: row.updated_at });
  } catch {
    return Response.json({ error: "Could not read the world save." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to save your world progress." }, { status: 401 });
  try {
    let body: Record<string, unknown>;
    try {
      const parsed = await request.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("bad body");
      body = parsed as Record<string, unknown>;
    } catch {
      return Response.json({ error: "Bad save request." }, { status: 400 });
    }
    const world = body.world;
    if (!isWorldId(world)) return Response.json({ error: "Unknown world." }, { status: 400 });
    const save = cleanSave(body.save, world);
    // Aura badges and today's claim flag come from the claims table, not the browser.
    save.badges = await badgesFor(user.id);
    save.daily.claimed = save.daily.date ? await hasClaim(user.id, world, save.daily.date) : false;
    const now = new Date().toISOString();
    await run(
      "INSERT INTO world_saves (user_id, world, save, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, world) DO UPDATE SET save = excluded.save, updated_at = excluded.updated_at",
      user.id,
      world,
      JSON.stringify(save),
      now,
    );
    return Response.json({ ok: true, savedAt: now, badges: save.badges, claimed: save.daily.claimed });
  } catch {
    return Response.json({ error: "Could not write the world save." }, { status: 500 });
  }
}
