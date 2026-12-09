import { getSessionUser, requireUser } from "@/lib/auth";
import {
  cleanText,
  getPostById,
  isBlocked,
  jsonError,
  notify,
  notifyMentions,
  postComments,
  rateLimit,
  uid,
} from "@/lib/community";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const viewer = await getSessionUser();
    if (!(await getPostById(id, viewer?.id ?? ""))) {
      return Response.json({ error: "Post not found" }, { status: 404 });
    }
    return Response.json({ comments: await postComments(id, viewer?.id ?? "") });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    if (!rateLimit(`comment:${user.id}`, 20, 5 * 60 * 1000)) {
      return Response.json({ error: "Slow down. You can comment 20 times every 5 minutes." }, { status: 429 });
    }
    const post = await getPostById(id, user.id);
    if (!post) return Response.json({ error: "Post not found" }, { status: 404 });
    if (await isBlocked(user.id, post.author.id)) {
      return Response.json({ error: "This account is blocked." }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return Response.json({ error: "Invalid request" }, { status: 400 });
    const text = cleanText(body.body, 800);
    if (!text) return Response.json({ error: "Write a comment first." }, { status: 400 });

    let parentId: string | null = null;
    if (typeof body.parentId === "string" && body.parentId) {
      const parent = await get<{ id: string; user_id: string; parent_id: string | null }>(
        "SELECT id, user_id, parent_id FROM comments WHERE id = ? AND post_id = ?",
        body.parentId,
        id,
      );
      if (!parent) return Response.json({ error: "The comment you replied to is gone." }, { status: 400 });
      // Replies are kept one level deep: a reply to a reply attaches to the root comment.
      parentId = parent.parent_id ?? parent.id;
      if (parent.user_id !== user.id && !(await isBlocked(user.id, parent.user_id))) {
        await notify(parent.user_id, "reply", `${user.display_name} replied to your comment`, `/community?post=${id}`);
      }
    }

    const commentId = uid("c_");
    await run(
      "INSERT INTO comments (id, post_id, user_id, body, parent_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      commentId,
      id,
      user.id,
      text,
      parentId,
      new Date().toISOString(),
    );
    if (post.author.id !== user.id) {
      await notify(post.author.id, "comment", `${user.display_name} commented on your post`, `/community?post=${id}`);
    }
    await notifyMentions(text, { id: user.id, display_name: user.display_name }, `/community?post=${id}`);

    const comments = await postComments(id, user.id);
    return Response.json({ comments, created: commentId }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
