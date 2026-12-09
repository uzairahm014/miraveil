import { requireUser } from "@/lib/auth";
import { cleanText, isHandle, jsonError, rateLimit, uid } from "@/lib/community";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (!rateLimit(`user-report:${user.id}`, 10, 60 * 60 * 1000)) {
      return Response.json({ error: "Too many reports. Try again later." }, { status: 429 });
    }
    const body = await request.json().catch(() => null);
    const handle = isHandle(body?.handle);
    if (!handle) return Response.json({ error: "Invalid account." }, { status: 400 });
    const target = await get<{ id: string }>("SELECT id FROM users WHERE handle = ?", handle);
    if (!target) return Response.json({ error: "Account not found." }, { status: 404 });
    if (target.id === user.id) return Response.json({ error: "You cannot report yourself." }, { status: 400 });
    await run(
      "INSERT INTO reports (id, reporter_id, target_kind, target_id, reason, created_at) VALUES (?, ?, 'user', ?, ?, ?)",
      uid("r_"),
      user.id,
      target.id,
      cleanText(body?.reason ?? "Reported profile", 300) || "Reported profile",
      new Date().toISOString(),
    );
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
