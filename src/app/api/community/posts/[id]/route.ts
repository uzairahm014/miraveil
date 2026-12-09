import { getSessionUser, requireUser } from "@/lib/auth";
import { getPostById, jsonError } from "@/lib/community";
import { all, get, run, uid } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const viewer = await getSessionUser();
    const post = await getPostById(id, viewer?.id ?? "");
    if (!post) return Response.json({ error: "Post not found" }, { status: 404 });
    return Response.json({ post });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const post = await get<{ id: string; user_id: string }>("SELECT id, user_id FROM posts WHERE id = ?", id);
    if (!post) return Response.json({ error: "Post not found" }, { status: 404 });
    if (post.user_id !== user.id) return Response.json({ error: "You can only delete your own post." }, { status: 403 });

    const awards = await all<{ points: number; ref: string | null }>(
      "SELECT points, ref FROM points_ledger WHERE user_id = ? AND kind = 'post_created' AND ref = ?",
      user.id,
      id,
    );
    for (const award of awards) {
      const reversalRef = `${id}:deleted`;
      const reversed = await get<{ id: string }>(
        "SELECT id FROM points_ledger WHERE user_id = ? AND kind = 'post_deleted' AND ref = ?",
        user.id,
        reversalRef,
      );
      if (!reversed && award.points > 0) {
        await run(
          "INSERT INTO points_ledger (id, user_id, kind, points, note, ref, created_at) VALUES (?, ?, 'post_deleted', ?, ?, ?, ?)",
          uid("pt_"),
          user.id,
          -award.points,
          "Post deleted",
          reversalRef,
          new Date().toISOString(),
        );
        await run("UPDATE users SET points = GREATEST(0, points - ?) WHERE id = ?", award.points, user.id);
      }
    }

    await run("DELETE FROM library_items WHERE kind = 'post' AND ref = ?", id);
    await run("DELETE FROM posts WHERE id = ?", id);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
