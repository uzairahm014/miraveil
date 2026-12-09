import { requireUser } from "@/lib/auth";
import {
  canMessage,
  cleanText,
  isHandle,
  jsonError,
  listThreads,
  rateLimit,
  touchPresence,
  uid,
} from "@/lib/community";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    await touchPresence(user.id);
    return Response.json({ threads: await listThreads(user.id) });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (!rateLimit(`thread:${user.id}`, 30, 60 * 60 * 1000)) {
      return Response.json({ error: "Too many new conversations. Try later." }, { status: 429 });
    }
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return Response.json({ error: "Invalid request" }, { status: 400 });

    const rawHandles: unknown[] = body.handles ?? (body.handle ? [body.handle] : []);
    if (!Array.isArray(rawHandles) || rawHandles.length === 0) {
      return Response.json({ error: "Choose someone to message." }, { status: 400 });
    }
    if (rawHandles.length > 9) return Response.json({ error: "A group can hold up to 10 people." }, { status: 400 });

    const handles = [...new Set(rawHandles.map(isHandle).filter((h): h is string => Boolean(h)))].filter(
      (handle) => handle !== user.handle,
    );
    if (handles.length === 0) return Response.json({ error: "Choose someone else to message." }, { status: 400 });

    const members: { id: string; handle: string; display_name: string }[] = [];
    for (const handle of handles) {
      const target = await get<{ id: string; handle: string; display_name: string }>(
        "SELECT id, handle, display_name FROM users WHERE handle = ?",
        handle,
      );
      if (!target) return Response.json({ error: `@${handle} does not exist.` }, { status: 404 });
      if (!(await canMessage(user.id, target.id))) {
        return Response.json({ error: `You cannot message @${handle}.` }, { status: 403 });
      }
      members.push(target);
    }

    if (members.length === 1) {
      const existing = await get<{ id: string }>(
        `SELECT t.id FROM threads t
         WHERE t.kind = 'dm'
           AND EXISTS(SELECT 1 FROM thread_members m WHERE m.thread_id = t.id AND m.user_id = ?)
           AND EXISTS(SELECT 1 FROM thread_members m WHERE m.thread_id = t.id AND m.user_id = ?)
           AND (SELECT COUNT(*) FROM thread_members m WHERE m.thread_id = t.id) = 2`,
        user.id,
        members[0].id,
      );
      if (existing) return Response.json({ threadId: existing.id, created: false });
    }

    const threadId = uid("t_");
    const now = new Date().toISOString();
    await run(
      "INSERT INTO threads (id, kind, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      threadId,
      members.length === 1 ? "dm" : "group",
      members.length === 1 ? null : cleanText(body.title, 60) || members.map((m) => m.display_name).join(", "),
      now,
      now,
    );
    await run(
      "INSERT INTO thread_members (thread_id, user_id, last_read_at) VALUES (?, ?, ?)",
      threadId,
      user.id,
      now,
    );
    for (const member of members) {
      await run("INSERT INTO thread_members (thread_id, user_id, last_read_at) VALUES (?, ?, NULL)", threadId, member.id);
    }
    await touchPresence(user.id);
    return Response.json({ threadId, created: true }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
