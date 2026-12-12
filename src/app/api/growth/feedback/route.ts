import { NextResponse } from "next/server";
import { requireUser, Unauthorized } from "@/lib/auth";
import { all, run, uid } from "@/lib/db";
import { clientKey, rateLimit } from "@/lib/rate";

export const dynamic = "force-dynamic";

const KINDS = ["feedback", "feature", "bug", "beta"] as const;

export async function GET() {
  const user = await requireUser().catch((error) => {
    if (error instanceof Unauthorized) return null;
    throw error;
  });
  if (!user) return NextResponse.json({ error: "Sign in to see your messages." }, { status: 401 });
  const rows = await all<{ id: string; kind: string; subject: string; body: string; status: string; created_at: string }>(
    "SELECT id, kind, subject, body, status, created_at FROM feedback WHERE user_id = ? ORDER BY created_at DESC LIMIT 10",
    user.id,
  );
  return NextResponse.json({ items: rows });
}

export async function POST(request: Request) {
  const user = await requireUser().catch((error) => {
    if (error instanceof Unauthorized) return null;
    throw error;
  });
  if (!user) return NextResponse.json({ error: "Sign in to send feedback." }, { status: 401 });
  const limit = rateLimit(clientKey(request, "feedback"), 8, 60 * 60 * 1000);
  if (!limit.ok) return NextResponse.json({ error: "You sent a lot already. Try again later." }, { status: 429 });

  const body = (await request.json().catch(() => null)) as
    | { kind?: string; subject?: string; body?: string }
    | null;
  const kind = String(body?.kind ?? "feedback");
  const subject = String(body?.subject ?? "").trim();
  const message = String(body?.body ?? "").trim();

  if (!KINDS.includes(kind as (typeof KINDS)[number])) {
    return NextResponse.json({ error: "Pick a valid type." }, { status: 400 });
  }
  if (subject.length < 3 || subject.length > 120) {
    return NextResponse.json({ error: "Subject must be 3–120 characters." }, { status: 400 });
  }
  if (message.length < 10 || message.length > 4000) {
    return NextResponse.json({ error: "Message must be 10–4000 characters." }, { status: 400 });
  }

  await run(
    "INSERT INTO feedback (id, user_id, kind, subject, body, status, created_at) VALUES (?, ?, ?, ?, ?, 'new', ?)",
    uid("fb_"),
    user.id,
    kind,
    subject,
    message,
    new Date().toISOString(),
  );
  return NextResponse.json({ ok: true }, { status: 201 });
}
