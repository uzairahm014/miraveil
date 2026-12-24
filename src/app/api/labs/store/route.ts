import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { all, get, run } from "@/lib/db";
import { isLabSlug } from "@/lib/labs-catalog";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const KEY_RE = /^[a-zA-Z0-9:_-]{1,64}$/;
const MAX_BYTES = 64 * 1024;
const MAX_KEYS = 200;

function safeParse(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

/** GET ?app=&key= returns one saved item; GET ?app= returns every item for that app. */
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to use Miraveil Apps." }, { status: 401 });
  const url = new URL(request.url);
  const app = String(url.searchParams.get("app") ?? "");
  if (!isLabSlug(app)) return NextResponse.json({ error: "Unknown app." }, { status: 400 });
  const key = url.searchParams.get("key");
  try {
    if (key) {
      if (!KEY_RE.test(key)) return NextResponse.json({ error: "Bad key." }, { status: 400 });
      const row = await get<{ data: string; updated_at: string }>(
        "SELECT data, updated_at FROM lab_saves WHERE user_id = ? AND app = ? AND key = ?",
        user.id,
        app,
        key,
      );
      if (!row) return NextResponse.json({ ok: true, data: null });
      return NextResponse.json({ ok: true, data: safeParse(row.data), updatedAt: row.updated_at });
    }
    const rows = await all<{ key: string; data: string; updated_at: string }>(
      "SELECT key, data, updated_at FROM lab_saves WHERE user_id = ? AND app = ? ORDER BY updated_at DESC",
      user.id,
      app,
    );
    return NextResponse.json({
      ok: true,
      items: rows.map((row) => ({ key: row.key, data: safeParse(row.data), updatedAt: row.updated_at })),
    });
  } catch {
    return NextResponse.json({ error: "Could not read saved data." }, { status: 500 });
  }
}

/** POST { app, key, data } upserts one JSON value for the signed-in user. */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to use Miraveil Apps." }, { status: 401 });
  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("bad");
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Send a JSON body." }, { status: 400 });
  }
  const app = String(body.app ?? "");
  const key = String(body.key ?? "");
  if (!isLabSlug(app)) return NextResponse.json({ error: "Unknown app." }, { status: 400 });
  if (!KEY_RE.test(key)) return NextResponse.json({ error: "Bad key." }, { status: 400 });
  if (!("data" in body) || body.data === undefined) return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
  let serialized: string;
  try {
    serialized = JSON.stringify(body.data);
  } catch {
    return NextResponse.json({ error: "This data cannot be saved." }, { status: 400 });
  }
  if (typeof serialized !== "string") return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
  if (Buffer.byteLength(serialized, "utf8") > MAX_BYTES) {
    return NextResponse.json({ error: "This item is larger than the 64 KB limit." }, { status: 400 });
  }
  try {
    const existing = await get("SELECT 1 AS x FROM lab_saves WHERE user_id = ? AND app = ? AND key = ?", user.id, app, key);
    if (!existing) {
      const countRow = await get<{ n: number | string }>(
        "SELECT COUNT(*) AS n FROM lab_saves WHERE user_id = ? AND app = ?",
        user.id,
        app,
      );
      if (Number(countRow?.n ?? 0) >= MAX_KEYS) {
        return NextResponse.json({ error: `This app already holds ${MAX_KEYS} saved items. Delete one first.` }, { status: 400 });
      }
    }
    const now = new Date().toISOString();
    await run(
      `INSERT INTO lab_saves (user_id, app, key, data, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id, app, key) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
      user.id,
      app,
      key,
      serialized,
      now,
    );
    return NextResponse.json({ ok: true, updatedAt: now });
  } catch {
    return NextResponse.json({ error: "Could not save this item." }, { status: 500 });
  }
}

/** DELETE ?app=&key= removes one saved item. */
export async function DELETE(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to use Miraveil Apps." }, { status: 401 });
  const url = new URL(request.url);
  const app = String(url.searchParams.get("app") ?? "");
  const key = String(url.searchParams.get("key") ?? "");
  if (!isLabSlug(app) || !KEY_RE.test(key)) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  try {
    await run("DELETE FROM lab_saves WHERE user_id = ? AND app = ? AND key = ?", user.id, app, key);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Could not delete this item." }, { status: 500 });
  }
}
