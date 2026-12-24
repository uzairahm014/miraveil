import type { DailySave, DistrictId, MissionEvent } from "./types";

export type MissionDef = {
  id: string;
  label: string;
  event: MissionEvent;
  target: number;
};

/**
 * Daily missions per district. Three are chosen from the pool for each local
 * date, so every player gets the same set on the same day. Progress lives in
 * the world save and resets when the date changes.
 */
export const MISSION_POOLS: Record<DistrictId, MissionDef[]> = {
  "neon-downtown": [
    { id: "n-shards", label: "Recover 2 neon shards", event: "shard", target: 2 },
    { id: "n-order", label: "Order once at Midnight Ramen or Smart Vending", event: "order", target: 1 },
    { id: "n-visit", label: "Visit 3 different spots", event: "visit", target: 3 },
    { id: "n-arcade", label: "Win 3 calls in Neon Arcade", event: "arcade", target: 3 },
    { id: "n-reflex", label: "Finish a Neon Reflex run in 500 ms or faster", event: "reflex", target: 1 },
    { id: "n-photo", label: "Take 1 photo", event: "photo", target: 1 },
    { id: "n-npc", label: "Talk to 2 Neon Downtown residents", event: "npc", target: 2 },
  ],
  "sakura-district": [
    { id: "s-shards", label: "Recover 2 sakura petals", event: "shard", target: 2 },
    { id: "s-order", label: "Order at the tea house or dango stall", event: "order", target: 1 },
    { id: "s-visit", label: "Visit 3 different spots", event: "visit", target: 3 },
    { id: "s-fortune", label: "Draw 2 omikuji fortunes", event: "fortune", target: 2 },
    { id: "s-photo", label: "Take 1 photo", event: "photo", target: 1 },
    { id: "s-npc", label: "Talk to 2 Sakura District residents", event: "npc", target: 2 },
  ],
  "rooftop-loft": [
    { id: "r-stars", label: "Recover 2 rooftop stars", event: "shard", target: 2 },
    { id: "r-visit", label: "Visit 3 different spots", event: "visit", target: 3 },
    { id: "r-order", label: "Order a drink at the Loft Kitchen or Poolside Bar", event: "order", target: 1 },
    { id: "r-hangout", label: "Hang out at the Loft Lounge", event: "hangout", target: 1 },
    { id: "r-decor", label: "Place a piece of furniture in the loft", event: "decor", target: 1 },
    { id: "r-photo", label: "Take 1 photo of the skyline", event: "photo", target: 1 },
    { id: "r-npc", label: "Talk to 2 Rooftop Loft residents", event: "npc", target: 2 },
  ],
  aetherveil: [
    { id: "a-shards", label: "Recover 2 aether shards", event: "shard", target: 2 },
    { id: "a-order", label: "Order once at Night Market Ramen or Aether Vending", event: "order", target: 1 },
    { id: "a-visit", label: "Visit 3 different spots on the terrace", event: "visit", target: 3 },
    { id: "a-arcade", label: "Win 3 calls in Veil Arcade", event: "arcade", target: 3 },
    { id: "a-fortune", label: "Draw 2 omikuji fortunes at Aetherveil Shrine", event: "fortune", target: 2 },
    { id: "a-photo", label: "Take 1 photo of the skyline", event: "photo", target: 1 },
    { id: "a-npc", label: "Talk to 2 Aetherveil residents", event: "npc", target: 2 },
  ],
};

/** Local calendar date as YYYY-MM-DD. */
export function todayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Three missions for this district on this date, in a stable order. */
export function dailyMissions(world: DistrictId, date: string): MissionDef[] {
  const pool = [...MISSION_POOLS[world]];
  let seed = hashString(`${world}|${date}`) || 1;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 3);
}

export function freshDaily(date: string): DailySave {
  return { date, progress: {}, claimed: false };
}

/** Reset the daily block when the stored date is not today. */
export function normalizeDaily(daily: DailySave | undefined | null, date: string): DailySave {
  if (!daily || daily.date !== date) return freshDaily(date);
  return { date, progress: { ...(daily.progress ?? {}) }, claimed: Boolean(daily.claimed) };
}

export function progressOf(daily: DailySave, id: string): number {
  const n = Number(daily.progress?.[id] ?? 0);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

export function missionDone(daily: DailySave, mission: MissionDef): boolean {
  return progressOf(daily, mission.id) >= mission.target;
}

export function allMissionsDone(world: DistrictId, daily: DailySave): boolean {
  if (!daily.date) return false;
  return dailyMissions(world, daily.date).every((m) => missionDone(daily, m));
}

/**
 * Add progress for an event to today's missions. Returns the new daily block,
 * or null when nothing changed (for example all matching missions are done).
 */
export function bumpDaily(
  world: DistrictId,
  daily: DailySave | undefined | null,
  date: string,
  event: MissionEvent,
  amount = 1,
): DailySave | null {
  const base = normalizeDaily(daily, date);
  const missions = dailyMissions(world, date);
  let changed = base.date !== (daily?.date ?? "") || !daily;
  const progress = { ...base.progress };
  for (const m of missions) {
    if (m.event !== event) continue;
    const cur = progressOf(base, m.id);
    if (cur >= m.target) continue;
    progress[m.id] = Math.min(m.target, cur + Math.max(0, amount));
    changed = true;
  }
  if (!changed) return null;
  return { date, progress, claimed: base.claimed };
}
