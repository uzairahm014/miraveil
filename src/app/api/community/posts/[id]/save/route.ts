import { requireUser } from "@/lib/auth";
import { checkAchievements, getPostById, jsonError } from "@/lib/community";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const post = await getPostById(id, user.id);
    if (!post) return Response.json({ error: "Post not found" }, { status: 404 });

    const existing = await get<{ one: number }>(
      "SELECT 1 AS one FROM post_saves WHERE post_id = ? AND user_id = ?",
      id,
      user.id,
    );
    if (existing) {
      await run("DELETE FROM post_saves WHERE post_id = ? AND user_id = ?", id, user.id);
      await run("DELETE FROM library_items WHERE user_id = ? AND kind = 'post' AND ref = ?", user.id, id);
      return Response.json({ saved: false });
    }

    await run(
      "INSERT INTO post_saves (post_id, user_id, created_at) VALUES (?, ?, ?)",
      id,
      user.id,
      new Date().toISOString(),
    );
    await run(
      `INSERT INTO library_items (user_id, kind, ref, title, meta, created_at) VALUES (?, 'post', ?, ?, ?, ?)
       ON CONFLICT(user_id, kind, ref) DO UPDATE SET title = excluded.title`,
      user.id,
      id,
      post.title || post.body.slice(0, 80) || "Saved post",
      JSON.stringify({ author: post.author.handle, url: `/community?post=${id}` }),
      new Date().toISOString(),
    );
    await checkAchievements(user.id);
    return Response.json({ saved: true });
  } catch (error) {
    return jsonError(error);
  }
}
