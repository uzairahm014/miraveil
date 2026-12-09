import { requireUser } from "@/lib/auth";
import { isHandle, jsonError } from "@/lib/community";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => null);
    const handle = isHandle(body?.handle);
    if (!handle) return Response.json({ error: "Invalid account." }, { status: 400 });
    const target = await get<{ id: string }>("SELECT id FROM users WHERE handle = ?", handle);
    if (!target) return Response.json({ error: "Account not found." }, { status: 404 });
    if (target.id === user.id) return Response.json({ error: "You cannot block yourself." }, { status: 400 });

    if (body?.blocked === false) {
      await run("DELETE FROM blocks WHERE user_id = ? AND blocked_id = ?", user.id, target.id);
      return Response.json({ blocked: false });
    }

    await run(
      "INSERT INTO blocks (user_id, blocked_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
      user.id,
      target.id,
      new Date().toISOString(),
    );
    await run(
      "DELETE FROM follows WHERE (follower_id = ? AND following_id = ?) OR (follower_id = ? AND following_id = ?)",
      user.id,
      target.id,
      target.id,
      user.id,
    );
    return Response.json({ blocked: true });
  } catch (error) {
    return jsonError(error);
  }
}
