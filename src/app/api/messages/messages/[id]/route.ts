import { requireUser } from "@/lib/auth";
import { jsonError } from "@/lib/community";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const message = await get<{ id: string; sender_id: string; thread_id: string }>(
      "SELECT id, sender_id, thread_id FROM messages WHERE id = ?",
      id,
    );
    if (!message) return Response.json({ error: "Message not found" }, { status: 404 });
    if (message.sender_id !== user.id) return Response.json({ error: "You can only delete your own message." }, { status: 403 });
    await run(
      "UPDATE messages SET body = '', media_url = NULL, deleted_at = ? WHERE id = ?",
      new Date().toISOString(),
      id,
    );
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
