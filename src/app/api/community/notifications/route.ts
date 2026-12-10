import { requireUser } from "@/lib/auth";
import { jsonError, notificationsFor, unreadNotificationCount } from "@/lib/community";
import { run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    return Response.json({
      notifications: await notificationsFor(user.id),
      unread: await unreadNotificationCount(user.id),
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => null);
    const id = typeof body?.id === "string" ? body.id.slice(0, 60) : "";
    const readAt = new Date().toISOString();
    if (id) {
      await run(
        "UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL",
        readAt,
        id,
        user.id,
      );
    } else {
      await run("UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL", readAt, user.id);
    }
    return Response.json({ ok: true, unread: await unreadNotificationCount(user.id) });
  } catch (error) {
    return jsonError(error);
  }
}
