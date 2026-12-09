import { requireUser } from "@/lib/auth";
import {
  awardPoints,
  checkAchievements,
  followerCounts,
  isBlocked,
  isHandle,
  jsonError,
  notify,
  rateLimit,
} from "@/lib/community";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (!rateLimit(`follow:${user.id}`, 40, 60 * 60 * 1000)) {
      return Response.json({ error: "Too many follow actions. Try again later." }, { status: 429 });
    }
    const body = await request.json().catch(() => null);
    const handle = isHandle(body?.handle);
    if (!handle) return Response.json({ error: "Invalid account." }, { status: 400 });
    const target = await get<{ id: string; handle: string; display_name: string }>(
      "SELECT id, handle, display_name FROM users WHERE handle = ?",
      handle,
    );
    if (!target) return Response.json({ error: "Account not found." }, { status: 404 });
    if (target.id === user.id) return Response.json({ error: "You cannot follow yourself." }, { status: 400 });
    if (await isBlocked(user.id, target.id)) return Response.json({ error: "This account is blocked." }, { status: 403 });

    const existing = await get<{ one: number }>(
      "SELECT 1 AS one FROM follows WHERE follower_id = ? AND following_id = ?",
      user.id,
      target.id,
    );

    let following: boolean;
    if (existing) {
      await run("DELETE FROM follows WHERE follower_id = ? AND following_id = ?", user.id, target.id);
      following = false;
    } else {
      await run(
        "INSERT INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)",
        user.id,
        target.id,
        new Date().toISOString(),
      );
      following = true;
      if (target.handle !== "miraveil") {
        await awardPoints(target.id, "follower_gained", 2, `New follower: @${user.handle}`, user.id);
        await checkAchievements(target.id);
      }
      await notify(target.id, "follow", `${user.display_name} started following you`, `/u/${user.handle}`);
    }

    return Response.json({ following, counts: await followerCounts(target.id) });
  } catch (error) {
    return jsonError(error);
  }
}
