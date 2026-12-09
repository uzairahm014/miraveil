import { get, getMeta, run, setMeta } from "./db";

export const MILESTONE = 100_000;

export type LaunchPhase = "free" | "premium";

export type Growth = {
  count: number;
  milestone: number;
  remaining: number;
  percent: number;
  phase: LaunchPhase;
  premiumEnabled: boolean;
  reachedAt: string | null;
  checkedAt: string;
};

export function memberCount(): number {
  const row = get<{ c: number }>("SELECT COUNT(*) AS c FROM users");
  return Number(row?.c ?? 0);
}

export function getGrowth(): Growth {
  const count = memberCount();
  const phase = (getMeta("launch_phase") as LaunchPhase | null) ?? "free";
  const reachedAt = getMeta("launch_phase_changed_at");
  return {
    count,
    milestone: MILESTONE,
    remaining: Math.max(0, MILESTONE - count),
    percent: Math.min(100, Math.round((count / MILESTONE) * 10000) / 100),
    phase,
    premiumEnabled: phase === "premium",
    reachedAt,
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Called by the public counter on every request and by the daily Vercel cron.
 * It changes the launch phase exactly once when the real member count reaches the milestone.
 * Nothing is charged here; it only opens the paid plan that the pricing page already describes.
 */
export function advanceLaunchPhase(): Growth {
  const count = memberCount();
  const phase = (getMeta("launch_phase") as LaunchPhase | null) ?? "free";
  if (count >= MILESTONE && phase !== "premium") {
    const now = new Date().toISOString();
    setMeta("launch_phase", "premium");
    setMeta("launch_phase_changed_at", now);
    run(
      "INSERT INTO meta (key, value) VALUES ('launch_notice', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      `Miraveil reached ${count.toLocaleString("en-GB")} members on ${now}. The paid plan is now available.`,
    );
  }
  return getGrowth();
}
