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

export async function POST() {
  try {
    const user = await requireUser();
    await run("UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL", new Date().toISOString(), user.id);
    return Response.json({ ok: true, unread: 0 });
  } catch (error) {
    return jsonError(error);
  }
}
