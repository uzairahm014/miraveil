import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

const HEX = /^#[0-9a-f]{6}$/i;

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ theme: null });
  const row = await get<{ config: string }>("SELECT config FROM themes WHERE user_id = ?", user.id);
  return NextResponse.json({ theme: row ? JSON.parse(row.config) : null });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: true, stored: false });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid theme" }, { status: 400 });
  const theme = {
    id: String(body.id ?? "custom").slice(0, 40),
    name: String(body.name ?? "Custom").slice(0, 40),
    accent: HEX.test(body.accent) ? body.accent : "#8b5cf6",
    accent2: HEX.test(body.accent2) ? body.accent2 : "#22d3ee",
    bg: HEX.test(body.bg) ? body.bg : "#05050a",
    wallpaper: typeof body.wallpaper === "string" && body.wallpaper.startsWith("/") ? body.wallpaper.slice(0, 500) : null,
    wallpaperKind: body.wallpaperKind === "video" ? "video" : body.wallpaperKind === "image" ? "image" : null,
    opacity: Math.min(0.85, Math.max(0, Number(body.opacity ?? 0.28))),
  };
  await run(
    `INSERT INTO themes (user_id, config, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET config = excluded.config, updated_at = excluded.updated_at`,
    user.id,
    JSON.stringify(theme),
    new Date().toISOString(),
  );
  return NextResponse.json({ ok: true, stored: true, theme });
}
