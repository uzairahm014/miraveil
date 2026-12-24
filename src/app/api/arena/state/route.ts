import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { get, run } from "@/lib/db";
import {
  ARENA_DEFAULT_STATE,
  ARENA_LIMITS,
  ARENA_MAX_LEVEL,
  ARENA_UPGRADE_KEYS,
  arenaCoresEarned,
  arenaUpgradeCost,
  cleanArenaState,
  type ArenaState,
  type ArenaUpgradeKey,
} from "@/lib/arena";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const APP = "neon-arena";
const KEY = "state";

function parse(raw: string | null | undefined): ArenaState {
  if (!raw) return { ...ARENA_DEFAULT_STATE, upgrades: { ...ARENA_DEFAULT_STATE.upgrades } };
  try {
    return cleanArenaState(JSON.parse(raw) as unknown);
  } catch {
    return { ...ARENA_DEFAULT_STATE, upgrades: { ...ARENA_DEFAULT_STATE.upgrades } };
  }
}

async function readState(userId: string): Promise<{ state: ArenaState; updatedAt: string | null }> {
  const row = await get<{ data: string; updated_at: string }>(
    "SELECT data, updated_at FROM lab_saves WHERE user_id = ? AND app = ? AND key = ?",
    userId,
    APP,
    KEY,
  );
  return { state: parse(row?.data), updatedAt: row?.updated_at ?? null };
}

async function writeState(userId: string, state: ArenaState): Promise<string> {
  const now = new Date().toISOString();
  await run(
    `INSERT INTO lab_saves (user_id, app, key, data, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (user_id, app, key) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
    userId,
    APP,
    KEY,
    JSON.stringify(state),
    now,
  );
  return now;
}

function intIn(value: unknown, min: number, max: number): number {
  const n = typeof value === "number" ? Math.round(value) : Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to play Neon Arena." }, { status: 401 });
  try {
    const { state, updatedAt } = await readState(user.id);
    return NextResponse.json({ ok: true, state, updatedAt }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Could not read your arena progress." }, { status: 500 });
  }
}

/**
 * POST { action: "run", score, wave, kills } saves a finished run.
 * POST { action: "upgrade", key } buys one upgrade level with earned cores.
 * Cores, costs and upgrade levels are all checked on the server.
 */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to play Neon Arena." }, { status: 401 });
  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("bad");
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Send a JSON body." }, { status: 400 });
  }

  try {
    const { state } = await readState(user.id);

    if (body.action === "run") {
      const rawScore = Number(body.score ?? 0);
      const rawWave = Number(body.wave ?? 0);
      const rawKills = Number(body.kills ?? 0);
      if (!Number.isFinite(rawScore) || !Number.isFinite(rawWave) || !Number.isFinite(rawKills) || rawScore < 0 || rawWave < 0 || rawKills < 0) {
        return NextResponse.json({ error: "Run values must be zero or positive." }, { status: 400 });
      }
      const score = intIn(rawScore, 0, ARENA_LIMITS.score);
      const wave = intIn(rawWave, 0, ARENA_LIMITS.wave);
      const kills = intIn(rawKills, 0, ARENA_LIMITS.kills);
      if (score <= 0 && wave <= 0) {
        return NextResponse.json({ error: "Finish a run first." }, { status: 400 });
      }
      const coresEarned = arenaCoresEarned(score, wave);
      const next: ArenaState = {
        ...state,
        bestScore: Math.max(state.bestScore, score),
        bestWave: Math.max(state.bestWave, wave),
        totalRuns: state.totalRuns + 1,
        totalKills: Math.min(1_000_000, state.totalKills + kills),
        cores: Math.min(10_000_000, state.cores + coresEarned),
      };
      const updatedAt = await writeState(user.id, next);
      return NextResponse.json({ ok: true, state: next, updatedAt, run: { score, wave, kills, coresEarned } });
    }

    if (body.action === "upgrade") {
      const key = String(body.key ?? "");
      if (!(ARENA_UPGRADE_KEYS as string[]).includes(key)) {
        return NextResponse.json({ error: "Unknown upgrade." }, { status: 400 });
      }
      const upgradeKey = key as ArenaUpgradeKey;
      const level = state.upgrades[upgradeKey];
      if (level >= ARENA_MAX_LEVEL) {
        return NextResponse.json({ error: "That upgrade is already at its top level." }, { status: 400 });
      }
      const cost = arenaUpgradeCost(level);
      if (state.cores < cost) {
        return NextResponse.json({ error: `This upgrade costs ${cost} cores. You have ${state.cores}.` }, { status: 400 });
      }
      const next: ArenaState = {
        ...state,
        cores: state.cores - cost,
        upgrades: { ...state.upgrades, [upgradeKey]: level + 1 },
      };
      const updatedAt = await writeState(user.id, next);
      return NextResponse.json({ ok: true, state: next, updatedAt, spent: cost });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Could not save your arena progress." }, { status: 500 });
  }
}
