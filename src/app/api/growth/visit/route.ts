import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSessionUser } from "@/lib/auth";
import { REF_KEY, recordVisit } from "@/lib/growth-analytics";
import { clientKey, rateLimit } from "@/lib/rate";

export const dynamic = "force-dynamic";

const BOT = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|headless/i;

export async function POST(request: Request) {
  const limit = rateLimit(clientKey(request, "growth-visit"), 120, 60_000);
  if (!limit.ok) return NextResponse.json({ ok: false }, { status: 429 });

  const ua = request.headers.get("user-agent") ?? "";
  if (!ua || BOT.test(ua)) return NextResponse.json({ ok: true, skipped: "bot" });

  const body = (await request.json().catch(() => null)) as
    | { path?: string; referrer?: string; ref?: string }
    | null;
  const path = String(body?.path ?? "");
  if (!path.startsWith("/")) return NextResponse.json({ ok: false }, { status: 400 });

  const jar = await cookies();
  const cookieRef = jar.get(REF_KEY)?.value ?? "";
  const refCode = String(body?.ref ?? cookieRef ?? "").slice(0, 16);
  const referrer = String(body?.referrer ?? "").slice(0, 240);
  const user = await getSessionUser().catch(() => null);

  const result = await recordVisit(request, {
    path,
    referrer,
    refCode,
    viewerId: user?.id ?? null,
  });
  return NextResponse.json({ ok: true, ...result });
}
