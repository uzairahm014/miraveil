import { requireUser } from "@/lib/auth";
import { awardPoints, jsonError, rateLimit, rewardsFor } from "@/lib/community";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const user = await requireUser();
    if (!rateLimit(`checkin:${user.id}`, 5, 60 * 1000)) {
      return Response.json({ error: "Wait a moment, then try again." }, { status: 429 });
    }
    const today = new Date().toISOString().slice(0, 10);
    const awarded = await awardPoints(user.id, "checkin", 5, "Daily check-in", today);
    return Response.json({ awarded, points: awarded ? 5 : 0, rewards: await rewardsFor(user.id) });
  } catch (error) {
    return jsonError(error);
  }
}
