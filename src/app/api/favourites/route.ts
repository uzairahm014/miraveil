import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first.", needsAuth: true }, { status: 401 });
  const body = await request.json().catch(() => null);
  const kind = String(body?.kind ?? "").slice(0, 24);
  const ref = String(body?.ref ?? "").slice(0, 80);
  if (!kind || !ref) return NextResponse.json({ error: "Missing item." }, { status: 400 });

  const existing = await get("SELECT 1 AS x FROM favourites WHERE user_id = ? AND kind = ? AND ref = ?", user.id, kind, ref);
  if (existing) {
    await run("DELETE FROM favourites WHERE user_id = ? AND kind = ? AND ref = ?", user.id, kind, ref);
    return NextResponse.json({ ok: true, saved: false });
  }
  await run(
    "INSERT INTO favourites (user_id, kind, ref, created_at) VALUES (?, ?, ?, ?)",
    user.id,
    kind,
    ref,
    new Date().toISOString(),
  );
  return NextResponse.json({ ok: true, saved: true });
}
