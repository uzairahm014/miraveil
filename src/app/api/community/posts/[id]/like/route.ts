import { requireUser } from "@/lib/auth";
import { awardPoints, checkAchievements, getPostById, isBlocked, jsonError, notify, rateLimit } from "@/lib/community";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    if (!rateLimit(`like:${user.id}`, 60, 60 * 1000)) {
      return Response.json({ error: "Too many likes. Try again in a minute." }, { status: 429 });
    }
    const post = await getPostById(id, user.id);
    if (!post) return Response.json({ error: "Post not found" }, { status: 404 });
    if (post.author.id === user.id) return Response.json({ error: "You cannot like your own post." }, { status: 400 });
    if (await isBlocked(user.id, post.author.id)) {
      return Response.json({ error: "This account is blocked." }, { status: 403 });
    }

    const previousLike = await get<{ one: number }>(
      "SELECT 1 AS one FROM points_ledger WHERE user_id = ? AND kind = 'like_received' AND ref = ?",
      post.author.id,
      `${id}:${user.id}`,
    );

    const existing = await get<{ one: number }>(
      "SELECT 1 AS one FROM post_likes WHERE post_id = ? AND user_id = ?",
      id,
      user.id,
    );

    let liked: boolean;
    if (existing) {
      await run("DELETE FROM post_likes WHERE post_id = ? AND user_id = ?", id, user.id);
      liked = false;
      const award = await get<{ points: number }>(
        "SELECT points FROM points_ledger WHERE user_id = ? AND kind = 'like_received' AND ref = ?",
        post.author.id,
        `${id}:${user.id}`,
      );
      const reversed = await get<{ one: number }>(
        "SELECT 1 AS one FROM points_ledger WHERE user_id = ? AND kind = 'like_reversed' AND ref = ?",
        post.author.id,
        `${id}:${user.id}`,
      );
      if (award && award.points > 0 && !reversed) {
        await run(
          "INSERT INTO points_ledger (id, user_id, kind, points, note, ref, created_at) VALUES (?, ?, 'like_reversed', ?, ?, ?, ?)",
          `pt_${crypto.randomUUID().replaceAll("-", "").slice(0, 20)}`,
          post.author.id,
          -award.points,
          "Like removed",
          `${id}:${user.id}`,
          new Date().toISOString(),
        );
        await run("UPDATE users SET points = GREATEST(0, points - ?) WHERE id = ?", award.points, post.author.id);
      }
    } else {
      await run(
        "INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)",
        id,
        user.id,
        new Date().toISOString(),
      );
      liked = true;
      if (post.author.handle !== "miraveil") {
        const reversal = await get<{ id: string; points: number }>(
          "SELECT id, points FROM points_ledger WHERE user_id = ? AND kind = 'like_reversed' AND ref = ?",
          post.author.id,
          `${id}:${user.id}`,
        );
        if (reversal) {
          await run("DELETE FROM points_ledger WHERE id = ?", reversal.id);
          const restore = Math.abs(Number(reversal.points));
          if (restore > 0) await run("UPDATE users SET points = points + ? WHERE id = ?", restore, post.author.id);
        } else {
          await awardPoints(
            post.author.id,
            "like_received",
            1,
            `First like from @${user.handle}`,
            `${id}:${user.id}`,
          );
        }
        await checkAchievements(post.author.id);
      }
      if (!previousLike && post.author.handle !== "miraveil") {
        await notify(post.author.id, "like", `${user.display_name} liked your post`, `/community?post=${id}`);
      }
    }

    const row = await get<{ count: number }>("SELECT COUNT(*) AS count FROM post_likes WHERE post_id = ?", id);
    return Response.json({ liked, likes: Number(row?.count ?? 0) });
  } catch (error) {
    return jsonError(error);
  }
}
