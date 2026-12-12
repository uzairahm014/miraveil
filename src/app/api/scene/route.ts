import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { get, run } from "@/lib/db";
import { isSceneId } from "@/lib/scene-themes";

export const dynamic = "force-dynamic";

const BASE = {
  id: "custom",
  name: "Custom",
  accent: "#8b5cf6",
  accent2: "#22d3ee",
  bg: "#05050a",
  wallpaper: null,
  wallpaperKind: null,
  opacity: 0.28,
};

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid theme" }, { status: 400 });

  const row = await get<{ config: string }>("SELECT config FROM themes WHERE user_id = ?", user.id);
  let current: Record<string, unknown> = { ...BASE };
  if (row) {
    try {
      current = { ...BASE, ...JSON.parse(row.config) };
    } catch {
      /* keep defaults */
    }
  }
  const next = { ...current };
  if ("profile" in body) next.scene = isSceneId(body.profile) ? body.profile : null;
  if ("room" in body) next.roomScene = isSceneId(body.room) ? body.room : null;

  await run(
    `INSERT INTO themes (user_id, config, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET config = excluded.config, updated_at = excluded.updated_at`,
    user.id,
    JSON.stringify(next),
    new Date().toISOString(),
  );
  return NextResponse.json({ ok: true, theme: next });
}
