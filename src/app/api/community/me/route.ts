import { getSessionUser, publicUser } from "@/lib/auth";
import { jsonError, rewardsFor, touchPresence, unreadNotificationCount } from "@/lib/community";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) return Response.json({ user: null, rewards: null, unread: 0 });
    touchPresence(user.id);
    return Response.json({
      user: publicUser(user),
      rewards: rewardsFor(user.id),
      unread: unreadNotificationCount(user.id),
    });
  } catch (error) {
    return jsonError(error);
  }
}
