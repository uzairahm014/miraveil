import { requireUser } from "@/lib/auth";
import { cleanText, jsonError, rateLimit, uid } from "@/lib/community";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    if (!rateLimit(`report:${user.id}`, 10, 60 * 60 * 1000)) {
      return Response.json({ error: "Too many reports. Try again later." }, { status: 429 });
    }
    const post = await get<{ id: string }>("SELECT id FROM posts WHERE id = ?", id);
    if (!post) return Response.json({ error: "Post not found" }, { status: 404 });
    const body = await request.json().catch(() => null);
    const reason = cleanText(body?.reason ?? "Reported from the feed", 300) || "Reported from the feed";
    await run(
      "INSERT INTO reports (id, reporter_id, target_kind, target_id, reason, created_at) VALUES (?, ?, 'post', ?, ?, ?)",
      uid("r_"),
      user.id,
      id,
      reason,
      new Date().toISOString(),
    );
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
