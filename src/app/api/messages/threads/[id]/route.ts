import { requireUser } from "@/lib/auth";
import {
  cleanText,
  getThread,
  isBlocked,
  isValidMediaUrl,
  jsonError,
  rateLimit,
  touchPresence,
  typingIn,
  uid,
} from "@/lib/community";
import { get, run } from "@/lib/db";
import { markUploadsShared } from "@/lib/uploads";
import { notifyUser } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const thread = await getThread(user.id, id);
    if (!thread) return Response.json({ error: "Conversation not found" }, { status: 404 });
    await run(
      "UPDATE thread_members SET last_read_at = ? WHERE thread_id = ? AND user_id = ?",
      new Date().toISOString(),
      id,
      user.id,
    );
    await touchPresence(user.id);
    return Response.json({ thread, typing: typingIn(id, user.id) });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    if (!rateLimit(`message:${user.id}`, 60, 2 * 60 * 1000)) {
      return Response.json({ error: "Slow down. You can send 60 messages every 2 minutes." }, { status: 429 });
    }
    const membership = await get<{ one: number }>(
      "SELECT 1 AS one FROM thread_members WHERE thread_id = ? AND user_id = ?",
      id,
      user.id,
    );
    if (!membership) return Response.json({ error: "Conversation not found" }, { status: 404 });

    const others = await get<{ user_id: string }>(
      "SELECT user_id FROM thread_members WHERE thread_id = ? AND user_id != ?",
      id,
      user.id,
    );
    if (others && (await isBlocked(user.id, others.user_id))) {
      return Response.json({ error: "This conversation is blocked." }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return Response.json({ error: "Invalid request" }, { status: 400 });
    const text = cleanText(body.body, 2000);
    const mediaUrl = body.mediaUrl ?? null;
    if (!text && !mediaUrl) return Response.json({ error: "Write a message first." }, { status: 400 });
    if (mediaUrl !== null && !isValidMediaUrl(mediaUrl)) {
      return Response.json({ error: "Upload attachments through Miraveil." }, { status: 400 });
    }

    const now = new Date().toISOString();
    const messageId = uid("msg_");
    await run(
      "INSERT INTO messages (id, thread_id, sender_id, body, media_url, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      messageId,
      id,
      user.id,
      text,
      mediaUrl,
      now,
    );
    // Only share the file after the message is stored successfully.
    await markUploadsShared(user.id, [mediaUrl]);
    await run("UPDATE threads SET updated_at = ? WHERE id = ?", now, id);
    await run(
      "UPDATE thread_members SET last_read_at = ? WHERE thread_id = ? AND user_id = ?",
      now,
      id,
      user.id,
    );
    await touchPresence(user.id);

    // In-app notifications are always written. Push is optional and is
    // controlled by the recipient's per-kind notification switches.
    const threadKind = await get<{ kind: string }>("SELECT kind FROM threads WHERE id = ?", id);
    if (threadKind?.kind === "dm") {
      const recipient = await get<{ id: string }>(
        "SELECT user_id AS id FROM thread_members WHERE thread_id = ? AND user_id != ? LIMIT 1",
        id,
        user.id,
      );
      if (recipient) {
        const preview = text.replace(/^\[\[(voice|sticker)\]\]/, "").trim();
        await notifyUser({
          userId: recipient.id,
          kind: "message",
          title: `New message from ${user.display_name}`,
          body: preview ? preview.slice(0, 140) : mediaUrl ? "Sent an attachment" : "New message",
          href: `/messages?thread=${encodeURIComponent(id)}`,
        });
      }
    }

    const thread = await getThread(user.id, id);
    return Response.json({ thread, typing: [] }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
