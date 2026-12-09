import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { get, run } from "@/lib/db";
import { sanitiseSave } from "@/game/state";

export const dynamic = "force-dynamic";

const MAX_BYTES = 220_000;

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ signedIn: false, save: null });
  const row = await get<{ data: string; updated_at: string }>("SELECT data, updated_at FROM game_saves WHERE user_id = ?", user.id);
  if (!row) return NextResponse.json({ signedIn: true, save: null, savedAt: null });
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(row.data);
  } catch {
    parsed = null;
  }
  const save = sanitiseSave(parsed);
  return NextResponse.json({ signedIn: true, save, savedAt: row.updated_at });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, signedIn: false, error: "Sign in to sync this save across devices." },
      { status: 401 },
    );
  }
  const text = await request.text();
  if (text.length > MAX_BYTES) {
    return NextResponse.json({ ok: false, error: "Save is too large." }, { status: 413 });
  }
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
  }
  const incoming = (body as { save?: unknown } | null)?.save;
  const save = sanitiseSave(incoming);
  if (!save) {
    return NextResponse.json({ ok: false, error: "This save is not a valid Nightfall save (version 1)." }, { status: 400 });
  }
  const now = new Date().toISOString();
  await run(
    `INSERT INTO game_saves (user_id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
    user.id,
    JSON.stringify(save),
    now,
  );
  return NextResponse.json({ ok: true, signedIn: true, savedAt: now, day: save.day, zone: save.zone });
}
