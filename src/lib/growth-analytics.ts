import crypto from "node:crypto";
import { all, get, run, uid } from "./db";

/**
 * Free, first-party growth tracking.
 *
 * No cookies, no third-party scripts, no full IP addresses. A visit is a
 * salted daily hash of the network address and browser string, so the same
 * browser counts once per page per day and cannot be followed across days.
 */

export const REF_KEY = "miraveil_ref";

const SECRET = process.env.AFTERHOUR_SECRET ?? "miraveil-growth";

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://miraveil.vercel.app").replace(/\/+$/, "");
}

function hostOf(raw: string): string {
  if (!raw) return "";
  const value = raw.trim();
  try {
    return new URL(value).hostname.replace(/^www\./, "").toLowerCase().slice(0, 120);
  } catch {
    return value.replace(/^www\./, "").split("/")[0].split(":")[0].toLowerCase().slice(0, 120);
  }
}

export function classifySource(raw: string): string {
  if (!raw) return "direct";
  const host = hostOf(raw);
  if (!host) return "direct";
  if (/(^|\.)(google|bing|duckduckgo|yahoo|ecosia|brave)\./.test(host) || host === "search.brave.com") return "search";
  if (/(^|\.)(tiktok|instagram|reddit|x|twitter|youtube|youtu|discord|facebook|threads|pinterest|tumblr)\./.test(host)) {
    return "social";
  }
  if (host === "miraveil.vercel.app" || /^localhost$|^127\./.test(host)) return "internal";
  return "referral";
}

export function visitorHash(request: Request, bucket: string): string {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local";
  const ua = request.headers.get("user-agent") ?? "unknown";
  return crypto.createHash("sha256").update(`${SECRET}|${bucket}|${ip}|${ua}`).digest("hex").slice(0, 24);
}

export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

export type VisitInput = {
  path: string;
  referrer: string;
  refCode: string;
  viewerId?: string | null;
};

export async function recordVisit(request: Request, input: VisitInput): Promise<{ stored: boolean; referral: boolean }> {
  const day = todayUtc();
  // The hash is stable for one calendar month, so a week or a month counts
  // real people once. It rotates every month and cannot be reversed.
  const visitor = visitorHash(request, day.slice(0, 7));
  const path = input.path.split("?")[0].slice(0, 180) || "/";
  if (path.startsWith("/api/") || path.startsWith("/admin")) return { stored: false, referral: false };
  // Store only the referrer hostname. Search queries and paths stay private.
  const referrer = hostOf(input.referrer);
  const source = classifySource(referrer);

  await run(
    `INSERT INTO growth_visits (id, day, path, referrer, source, visitor, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (visitor, path, day) DO NOTHING`,
    uid("gv_"),
    day,
    path,
    referrer,
    source,
    visitor,
    new Date().toISOString(),
  );

  let referral = false;
  const code = input.refCode.trim().toUpperCase();
  if (code) {
    const referrerUser = await get<{ id: string }>("SELECT id FROM users WHERE referral_code = ?", code);
    if (referrerUser && referrerUser.id !== input.viewerId) {
      await run(
        `INSERT INTO growth_referrals (id, referrer_id, visitor, landing, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (referrer_id, visitor) DO NOTHING`,
        uid("gr_"),
        referrerUser.id,
        visitor,
        path,
        new Date().toISOString(),
      );
      referral = true;
    }
  }
  return { stored: true, referral };
}

function newCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(8);
  let code = "";
  for (const byte of bytes) code += alphabet[byte % alphabet.length];
  return code;
}

export async function ensureReferralCode(userId: string): Promise<string> {
  const row = await get<{ referral_code: string | null }>("SELECT referral_code FROM users WHERE id = ?", userId);
  if (row?.referral_code) return row.referral_code;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = newCode();
    const taken = await get("SELECT id FROM users WHERE referral_code = ?", code);
    if (taken) continue;
    await run("UPDATE users SET referral_code = ? WHERE id = ? AND referral_code IS NULL", code, userId);
    const next = await get<{ referral_code: string | null }>("SELECT referral_code FROM users WHERE id = ?", userId);
    if (next?.referral_code) return next.referral_code;
  }
  throw new Error("Could not create a referral code.");
}

export async function referralSummary(userId: string) {
  const code = await ensureReferralCode(userId);
  const [visits, signups] = await Promise.all([
    get<{ c: number }>("SELECT COUNT(*) AS c FROM growth_referrals WHERE referrer_id = ?", userId),
    get<{ c: number }>("SELECT COUNT(*) AS c FROM users WHERE referred_by = ?", userId),
  ]);
  return {
    code,
    link: `${siteUrl()}/?ref=${code}`,
    visits: Number(visits?.c ?? 0),
    signups: Number(signups?.c ?? 0),
  };
}

export async function creditReferral(newUserId: string, code: string): Promise<boolean> {
  const clean = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{6,12}$/.test(clean)) return false;
  const referrer = await get<{ id: string }>("SELECT id FROM users WHERE referral_code = ?", clean);
  if (!referrer || referrer.id === newUserId) return false;
  await run("UPDATE users SET referred_by = ? WHERE id = ?", referrer.id, newUserId);
  // A verified registration is worth one referral row even if the visitor
  // cleared storage before signing up. Hash the new account instead of the IP.
  await run(
    `INSERT INTO growth_referrals (id, referrer_id, visitor, landing, created_at)
     VALUES (?, ?, ?, 'signup', ?)
     ON CONFLICT (referrer_id, visitor) DO NOTHING`,
    uid("gr_"),
    referrer.id,
    `signup:${newUserId}`,
    new Date().toISOString(),
  );
  return true;
}

export type GrowthSummary = {
  today: number;
  week: number;
  month: number;
  signupsToday: number;
  signupsWeek: number;
  signupsMonth: number;
  sources: { source: string; c: number }[];
  pages: { path: string; c: number }[];
  referrals: { handle: string; display_name: string; code: string; visits: number; signups: number }[];
  feedback: { id: string; kind: string; subject: string; body: string; created_at: string; handle: string | null }[];
  referralTotal: number;
  returning: number;
};

export async function growthSummary(): Promise<GrowthSummary> {
  const today = todayUtc();
  const week = daysAgo(7);
  const month = daysAgo(30);
  const [todayRow, weekRow, monthRow, signupsToday, signupsWeek, signupsMonth, sources, pages, referrals, feedback, referralTotal, returning] =
    await Promise.all([
      get<{ c: number }>("SELECT COUNT(DISTINCT visitor) AS c FROM growth_visits WHERE day = ?", today),
      get<{ c: number }>("SELECT COUNT(DISTINCT visitor) AS c FROM growth_visits WHERE day >= ?", week),
      get<{ c: number }>("SELECT COUNT(DISTINCT visitor) AS c FROM growth_visits WHERE day >= ?", month),
      get<{ c: number }>("SELECT COUNT(*) AS c FROM users WHERE created_at >= ?", `${today}T00:00:00.000Z`),
      get<{ c: number }>("SELECT COUNT(*) AS c FROM users WHERE created_at >= ?", `${week}T00:00:00.000Z`),
      get<{ c: number }>("SELECT COUNT(*) AS c FROM users WHERE created_at >= ?", `${month}T00:00:00.000Z`),
      all<{ source: string; c: number }>(
        "SELECT source, COUNT(*) AS c FROM growth_visits WHERE day >= ? GROUP BY source ORDER BY c DESC LIMIT 8",
        month,
      ),
      all<{ path: string; c: number }>(
        "SELECT path, COUNT(*) AS c FROM growth_visits WHERE day >= ? GROUP BY path ORDER BY c DESC LIMIT 10",
        month,
      ),
      all<{ handle: string; display_name: string; code: string; visits: number; signups: number }>(
        `SELECT u.handle, u.display_name, u.referral_code AS code,
                (SELECT COUNT(*) FROM growth_referrals r WHERE r.referrer_id = u.id) AS visits,
                (SELECT COUNT(*) FROM users s WHERE s.referred_by = u.id) AS signups
         FROM users u
         WHERE u.referral_code IS NOT NULL
         ORDER BY signups DESC, visits DESC
         LIMIT 8`,
      ),
      all<{ id: string; kind: string; subject: string; body: string; created_at: string; handle: string | null }>(
        `SELECT f.id, f.kind, f.subject, f.body, f.created_at, u.handle
         FROM feedback f LEFT JOIN users u ON u.id = f.user_id
         ORDER BY f.created_at DESC LIMIT 12`,
      ),
      get<{ c: number }>("SELECT COUNT(*) AS c FROM growth_referrals"),
      get<{ c: number }>(
        `SELECT COUNT(*) AS c FROM (
           SELECT visitor FROM growth_visits WHERE day >= ? GROUP BY visitor HAVING COUNT(DISTINCT day) > 1
         ) AS repeated`,
        month,
      ),
    ]);

  return {
    today: Number(todayRow?.c ?? 0),
    week: Number(weekRow?.c ?? 0),
    month: Number(monthRow?.c ?? 0),
    signupsToday: Number(signupsToday?.c ?? 0),
    signupsWeek: Number(signupsWeek?.c ?? 0),
    signupsMonth: Number(signupsMonth?.c ?? 0),
    sources,
    pages,
    referrals,
    feedback,
    referralTotal: Number(referralTotal?.c ?? 0),
    returning: Number(returning?.c ?? 0),
  };
}
