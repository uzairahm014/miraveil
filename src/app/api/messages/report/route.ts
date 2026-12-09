import { requireUser } from "@/lib/auth";
import { cleanText, jsonError, rateLimit, uid } from "@/lib/community";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (!rateLimit(`msg-report:${user.id}`, 10, 60 * 60 * 1000)) {
      return Response.json({ error: "Too many reports. Try again later." }, { status: 429 });
    }
    const body = await request.json().catch(() => null);
    const threadId = typeof body?.threadId === "string" ? body.threadId : "";
    const member = await get<{ one: number }>(
      "SELECT 1 AS one FROM thread_members WHERE thread_id = ? AND user_id = ?",
      threadId,
      user.id,
    );
    if (!threadId || !member) return Response.json({ error: "Conversation not found" }, { status: 404 });
    await run(
      "INSERT INTO reports (id, reporter_id, target_kind, target_id, reason, created_at) VALUES (?, ?, 'thread', ?, ?, ?)",
      uid("r_"),
      user.id,
      threadId,
      cleanText(body?.reason ?? "Reported from messages", 300) || "Reported from messages",
      new Date().toISOString(),
    );
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
