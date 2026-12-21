import { requireUser } from "@/lib/auth";
import { jsonError, rateLimit } from "@/lib/community";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";
const MAX_PARTY_MEMBERS = 16;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    if (!rateLimit(`watch-party-join:${user.id}`, 40, 10 * 60 * 1000)) {
      return Response.json({ error: "Too many watch party joins. Try again later." }, { status: 429 });
    }
    const { id } = await params;
    if (!/^[a-f0-9]{32}$/i.test(id)) return Response.json({ error: "Invalid watch party." }, { status: 404 });
    const body = await request.json().catch(() => null);
    const episodeId = typeof body?.episodeId === "string" ? body.episodeId : "";
    const party = await get<{ episode_id: string; is_active: number; expires_at: string }>(
      "SELECT episode_id, is_active, expires_at FROM watch_parties WHERE id = ?",
      id,
    );
    if (!party) return Response.json({ error: "Watch party not found." }, { status: 404 });
    if (party.episode_id !== episodeId) return Response.json({ error: "This link is for a different episode." }, { status: 409 });
    if (Number(party.is_active) !== 1 || new Date(party.expires_at).getTime() <= Date.now()) {
      return Response.json({ error: "This watch party has ended." }, { status: 410 });
    }
    const existing = await get<{ user_id: string }>(
      "SELECT user_id FROM watch_party_members WHERE party_id = ? AND user_id = ?",
      id,
      user.id,
    );
    if (!existing) {
      const count = await get<{ count: number }>("SELECT COUNT(*) AS count FROM watch_party_members WHERE party_id = ?", id);
      if (Number(count?.count ?? 0) >= MAX_PARTY_MEMBERS) {
        return Response.json({ error: `Watch parties support up to ${MAX_PARTY_MEMBERS} signed in viewers.` }, { status: 409 });
      }
      await run(
        "INSERT INTO watch_party_members (party_id, user_id, joined_at) VALUES (?, ?, ?) ON CONFLICT (party_id, user_id) DO NOTHING",
        id,
        user.id,
        new Date().toISOString(),
      );
    }
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
