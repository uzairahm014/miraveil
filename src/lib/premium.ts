import { get, getMeta, run, setMeta } from "./db";

/**
 * The free launch phase ends automatically when the real member count reaches
 * 100,000. The switch is visible in /pricing and on the live counter.
 *
 * Accounts created before the switch are founding members and keep the full
 * allowance. Accounts created after it get the free allowance until a real
 * checkout exists. Nothing is charged without an explicit payment.
 */
export const MILESTONE = 100_000;

export const PREMIUM_FEATURES = [
  {
    id: "ai-images",
    label: "High daily AI image allowance",
    freeAfterLaunch: "10 images per day",
    fullAllowance: "120 images per day",
  },
  {
    id: "batch-downloads",
    label: "Batch ZIP downloads",
    freeAfterLaunch: "Single-file downloads",
    fullAllowance: "Batch ZIP downloads",
  },
] as const;

export type PremiumFeature = (typeof PREMIUM_FEATURES)[number]["id"];

export type PremiumAccess = {
  allowed: boolean;
  phase: "free" | "premium";
  founding: boolean;
  reason: string | null;
};

export function launchPhase(knownCount?: number): "free" | "premium" {
  const stored = getMeta("launch_phase");
  if (stored === "premium") return "premium";

  // Count here as well as in /api/growth. A bulk import or a restored database
  // must not leave the paid phase asleep until somebody opens the counter.
  const count = knownCount ?? Number(get<{ c: number }>("SELECT COUNT(*) AS c FROM users")?.c ?? 0);
  if (count < MILESTONE) return "free";

  const now = new Date().toISOString();
  setMeta("launch_phase", "premium");
  setMeta("launch_phase_changed_at", now);
  run(
    "INSERT INTO meta (key, value) VALUES ('launch_notice', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    `Miraveil reached ${count.toLocaleString("en-GB")} members on ${now}. The post-launch phase is active. Founding members keep full access; no charge happens without checkout.`,
  );
  return "premium";
}

export function isFoundingMember(userId: string): boolean {
  const reachedAt = getMeta("launch_phase_changed_at");
  if (!reachedAt) return false;
  const row = get<{ plan: string; created_at: string }>("SELECT plan, created_at FROM users WHERE id = ?", userId);
  if (!row) return false;
  if (row.plan !== "free") return true;
  const joined = new Date(row.created_at).getTime();
  const switched = new Date(reachedAt).getTime();
  return Number.isFinite(joined) && Number.isFinite(switched) && joined <= switched;
}

export function premiumAccess(userId: string | null): PremiumAccess {
  const phase = launchPhase();
  if (phase === "free") {
    return { allowed: true, phase, founding: false, reason: null };
  }
  if (!userId) {
    return {
      allowed: false,
      phase,
      founding: false,
      reason: "Sign in to use this feature in the post-launch phase.",
    };
  }
  if (isFoundingMember(userId)) {
    return { allowed: true, phase, founding: true, reason: null };
  }
  return {
    allowed: false,
    phase,
    founding: false,
    reason: "This feature moves to the post-launch plan after 100,000 members. No charge can happen without checkout.",
  };
}

/**
 * Before the switch every account gets 120 images a day. After it, founding
 * members keep 120 and new accounts get 10 until a paid plan is connected.
 */
export function imageLimitFor(userId: string | null): number {
  if (launchPhase() === "free") return 120;
  return premiumAccess(userId).allowed ? 120 : 10;
}

/** A compact public description for the pricing page and API clients. */
export function premiumFeatureList() {
  return PREMIUM_FEATURES.map((feature) => ({ ...feature }));
}
