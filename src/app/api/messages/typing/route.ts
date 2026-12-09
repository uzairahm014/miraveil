import { requireUser } from "@/lib/auth";
import { jsonError, setTyping, touchPresence, typingIn } from "@/lib/community";
import { get } from "@/lib/db";

export const dynamic = "force-dynamic";

async function membership(userId: string, threadId: string) {
  return Boolean(
    await get<{ one: number }>("SELECT 1 AS one FROM thread_members WHERE thread_id = ? AND user_id = ?", threadId, userId),
  );
}

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const threadId = new URL(request.url).searchParams.get("threadId") ?? "";
    if (!threadId || !(await membership(user.id, threadId))) {
      return Response.json({ typing: [] });
    }
    await touchPresence(user.id);
    return Response.json({ typing: typingIn(threadId, user.id) });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => null);
    const threadId = typeof body?.threadId === "string" ? body.threadId : "";
    if (!threadId || !(await membership(user.id, threadId))) {
      return Response.json({ error: "Conversation not found" }, { status: 404 });
    }
    setTyping(threadId, user.id, body?.typing !== false);
    await touchPresence(user.id);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
