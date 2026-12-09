import { getSessionUser, publicUser } from "@/lib/auth";
import { jsonError, rewardsFor, touchPresence, unreadNotificationCount } from "@/lib/community";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) return Response.json({ user: null, rewards: null, unread: 0 });
    await touchPresence(user.id);
    return Response.json({
      user: publicUser(user),
      rewards: await rewardsFor(user.id),
      unread: await unreadNotificationCount(user.id),
    });
  } catch (error) {
    return jsonError(error);
  }
}
