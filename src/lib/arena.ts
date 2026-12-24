/** Shared Neon Arena progress model (client + server). */

export type ArenaUpgradeKey = "damage" | "vitality" | "focus";

export type ArenaUpgrades = Record<ArenaUpgradeKey, number>;

export type ArenaState = {
  bestScore: number;
  bestWave: number;
  totalRuns: number;
  totalKills: number;
  cores: number;
  upgrades: ArenaUpgrades;
};

export const ARENA_UPGRADE_KEYS: ArenaUpgradeKey[] = ["damage", "vitality", "focus"];
export const ARENA_MAX_LEVEL = 5;
export const ARENA_LIMITS = { score: 1_000_000, wave: 200, kills: 2000 } as const;

export const ARENA_DEFAULT_STATE: ArenaState = {
  bestScore: 0,
  bestWave: 0,
  totalRuns: 0,
  totalKills: 0,
  cores: 0,
  upgrades: { damage: 0, vitality: 0, focus: 0 },
};

/** Cost of the next level when the current level is `level` (0 to 4). */
export function arenaUpgradeCost(level: number): number {
  const safe = Math.max(0, Math.min(ARENA_MAX_LEVEL - 1, Math.floor(Number(level) || 0)));
  return 60 + safe * 40;
}

/** Cores a finished run earns. The server recomputes this; the client never sends it. */
export function arenaCoresEarned(score: number, wave: number): number {
  const s = Math.max(0, Math.floor(Number(score) || 0));
  const w = Math.max(0, Math.floor(Number(wave) || 0));
  return Math.floor(s / 25) + w * 5;
}

function intIn(value: unknown, min: number, max: number): number {
  const n = typeof value === "number" ? Math.round(value) : Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

export function cleanArenaState(raw: unknown): ArenaState {
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const up = (input.upgrades && typeof input.upgrades === "object" ? input.upgrades : {}) as Record<string, unknown>;
  return {
    bestScore: intIn(input.bestScore, 0, ARENA_LIMITS.score),
    bestWave: intIn(input.bestWave, 0, ARENA_LIMITS.wave),
    totalRuns: intIn(input.totalRuns, 0, 100_000),
    totalKills: intIn(input.totalKills, 0, 1_000_000),
    cores: intIn(input.cores, 0, 10_000_000),
    upgrades: {
      damage: intIn(up.damage, 0, ARENA_MAX_LEVEL),
      vitality: intIn(up.vitality, 0, ARENA_MAX_LEVEL),
      focus: intIn(up.focus, 0, ARENA_MAX_LEVEL),
    },
  };
}

export function arenaUpgradeBlurb(key: ArenaUpgradeKey, level: number): string {
  if (key === "damage") return `Blade damage +${level * 15}%`;
  if (key === "vitality") return `Max HP +${level * 20}`;
  return `Energy gain +${level * 20}%`;
}

export function arenaUpgradeLabel(key: ArenaUpgradeKey): string {
  if (key === "damage") return "Blade tuning";
  if (key === "vitality") return "Reinforced frame";
  return "Aether flow";
}
