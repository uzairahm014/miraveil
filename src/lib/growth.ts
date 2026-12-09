import { get, getMeta } from "./db";
import { MEMBER_COUNT_SQL, MILESTONE, launchPhase, premiumFeatureList } from "./premium";

export { MILESTONE };

export type LaunchPhase = "free" | "premium";

export type Growth = {
  count: number;
  milestone: number;
  remaining: number;
  percent: number;
  phase: LaunchPhase;
  premiumEnabled: boolean;
  premiumFeatures: { id: string; label: string; freeAfterLaunch: string; fullAllowance: string }[];
  reachedAt: string | null;
  checkedAt: string;
};

/** Real members only. The official team account is excluded. */
export async function memberCount(): Promise<number> {
  const row = await get<{ c: number }>(MEMBER_COUNT_SQL);
  return Number(row?.c ?? 0);
}

export async function getGrowth(): Promise<Growth> {
  const count = await memberCount();
  const phase = await launchPhase(count);
  const reachedAt = await getMeta("launch_phase_changed_at");
  return {
    count,
    milestone: MILESTONE,
    remaining: Math.max(0, MILESTONE - count),
    percent: Math.min(100, Math.round((count / MILESTONE) * 10000) / 100),
    phase,
    premiumEnabled: phase === "premium",
    premiumFeatures: premiumFeatureList(),
    reachedAt,
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Called by the public counter on every request and by the daily Vercel cron.
 * launchPhase() performs the one-time switch when the real member count reaches
 * the milestone. Nothing is charged here; it only opens the plan that the
 * pricing page already describes.
 */
export async function advanceLaunchPhase(): Promise<Growth> {
  return getGrowth();
}
