import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { all, get, run, uid } from "@/lib/db";
import { notifyUser } from "@/lib/notifications";

export const dynamic = "force-dynamic";

type Row = { id: string; body: string; created_at: string; handle: string; display_name: string };

async function ensure() {
  await run(
    `CREATE TABLE IF NOT EXISTS title_comments (
       id TEXT PRIMARY KEY,
       user_id TEXT NOT NULL,
       kind TEXT NOT NULL,
       title_id INTEGER NOT NULL,
       body TEXT NOT NULL,
       created_at TEXT NOT NULL
     )`,
  );
}

function titleFor(kind: string, id: number): string {
  return `${kind === "manga" ? "manga" : "anime"} #${id}`;
}

export async function GET(request: Request) {
  await ensure();
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind") === "manga" ? "manga" : "anime";
  const titleId = Number(url.searchParams.get("id"));
  if (!Number.isInteger(titleId) || titleId <= 0) return NextResponse.json({ comments: [] });
  const comments = await all<Row>(
    `SELECT c.id, c.body, c.created_at, u.handle, u.display_name
       FROM title_comments c JOIN users u ON u.id = c.user_id
      WHERE c.kind = ? AND c.title_id = ?
      ORDER BY c.created_at ASC LIMIT 100`,
    kind,
    titleId,
  );
  return NextResponse.json({ comments });
}

export async function POST(request: Request) {
  await ensure();
  const user = await requireUser();
  const body = await request.json().catch(() => null);
  const kind = body?.kind === "manga" ? "manga" : "anime";
  const titleId = Number(body?.id);
  const text = String(body?.body ?? "").trim().slice(0, 1000);
  if (!Number.isInteger(titleId) || titleId <= 0) return NextResponse.json({ error: "Bad title." }, { status: 400 });
  if (!text) return NextResponse.json({ error: "Write a comment first." }, { status: 400 });

  await run(
    "INSERT INTO title_comments (id, user_id, kind, title_id, body, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    uid("tc_"),
    user.id,
    kind,
    titleId,
    text,
    new Date().toISOString(),
  );

  const others = await all<{ user_id: string }>(
    "SELECT DISTINCT user_id FROM title_comments WHERE kind = ? AND title_id = ? AND user_id != ?",
    kind,
    titleId,
    user.id,
  );
  const name = titleFor(kind, titleId);
  for (const row of others) {
    await notifyUser({
      userId: row.user_id,
      kind: "message",
      title: `New comment on ${name}`,
      body: `${user.display_name}: ${text.slice(0, 140)}`,
      href: kind === "manga" ? `/manga/${titleId}` : `/anime/${titleId}`,
    }).catch(() => undefined);
  }
  return NextResponse.json({ ok: true });
}
