import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { all, get, run } from "@/lib/db";
import { awardPoints } from "@/lib/community";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ items: [] });
  const kind = new URL(request.url).searchParams.get("kind") ?? "episode";
  const items = await all(
    "SELECT ref, label, position, duration, meta, updated_at FROM progress WHERE user_id = ? AND kind = ? ORDER BY updated_at DESC LIMIT 100",
    user.id,
    kind,
  );
  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false, stored: false });
  const body = await request.json().catch(() => null);
  const kind = String(body?.kind ?? "episode").slice(0, 24);
  const ref = String(body?.ref ?? "").slice(0, 80);
  const position = Number(body?.position);
  const duration = Number(body?.duration);
  if (!ref || !Number.isFinite(position) || !Number.isFinite(duration) || position < 0 || duration <= 0) {
    return NextResponse.json({ error: "Invalid progress." }, { status: 400 });
  }
  const label = body?.label ? String(body.label).slice(0, 160) : null;
  const meta = body?.meta ? JSON.stringify(body.meta).slice(0, 1000) : null;
  await run(
    `INSERT INTO progress (user_id, kind, ref, label, position, duration, meta, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, kind, ref) DO UPDATE SET
       position = excluded.position, duration = excluded.duration, label = COALESCE(excluded.label, progress.label),
       meta = COALESCE(excluded.meta, progress.meta), updated_at = excluded.updated_at`,
    user.id,
    kind,
    ref,
    label,
    Math.round(position),
    Math.round(duration),
    meta,
    new Date().toISOString(),
  );
  let awarded = false;
  if (kind === "episode" && position / duration >= 0.9) {
    awarded = await awardPoints(user.id, "episode_complete", 10, label ? `Finished ${label}` : "Finished an episode", ref);
  }
  return NextResponse.json({ ok: true, stored: true, awarded });
}
