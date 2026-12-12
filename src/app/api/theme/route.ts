import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

const HEX = /^#[0-9a-f]{6}$/i;

function safeWallpaper(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  if (value.startsWith("/")) return value.slice(0, 500);
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url.toString().slice(0, 500);
  } catch {
    return null;
  }
  return null;
}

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
  const row = await get<{ config: string }>("SELECT config FROM themes WHERE user_id = ?", user.id);
  let previous: { scene?: string | null; roomScene?: string | null } = {};
  if (row) {
    try {
      previous = JSON.parse(row.config);
    } catch {
      /* ignore a corrupt saved theme */
    }
  }
  const theme = {
    id: String(body.id ?? "custom").slice(0, 40),
    name: String(body.name ?? "Custom").slice(0, 40),
    accent: HEX.test(body.accent) ? body.accent : "#8b5cf6",
    accent2: HEX.test(body.accent2) ? body.accent2 : "#22d3ee",
    bg: HEX.test(body.bg) ? body.bg : "#05050a",
    wallpaper: safeWallpaper(body.wallpaper),
    wallpaperKind: body.wallpaperKind === "video" ? "video" : body.wallpaperKind === "image" ? "image" : null,
    opacity: Math.min(0.85, Math.max(0, Number(body.opacity ?? 0.28))),
    // A theme save must not erase the animated background choice.
    scene: previous.scene ?? null,
    roomScene: previous.roomScene ?? null,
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
