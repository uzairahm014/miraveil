import { requireUser } from "@/lib/auth";
import { jsonError, rateLimit } from "@/lib/community";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

type PartyRow = {
  id: string;
  anime_id: number;
  episode_id: string;
  host_user_id: string;
  current_time: number;
  is_playing: number;
  is_active: number;
  updated_at: string;
  expires_at: string;
};

async function findParty(id: string) {
  if (!/^[a-f0-9]{32}$/i.test(id)) return null;
  return get<PartyRow>("SELECT * FROM watch_parties WHERE id = ?", id);
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const party = await findParty(id);
    if (!party) return Response.json({ error: "Watch party not found." }, { status: 404 });
    const member = await get<{ user_id: string }>(
      "SELECT user_id FROM watch_party_members WHERE party_id = ? AND user_id = ?",
      id,
      user.id,
    );
    if (!member) return Response.json({ error: "Join this watch party first." }, { status: 403 });
    if (Number(party.is_active) !== 1 || new Date(party.expires_at).getTime() <= Date.now()) {
      return Response.json({ error: "This watch party has ended." }, { status: 410 });
    }
    const members = await get<{ count: number }>(
      "SELECT COUNT(*) AS count FROM watch_party_members WHERE party_id = ?",
      id,
    );
    return Response.json(
      {
        id: party.id,
        animeId: Number(party.anime_id),
        episodeId: party.episode_id,
        host: party.host_user_id === user.id,
        position: Math.max(0, Number(party.current_time) || 0),
        playing: Number(party.is_playing) === 1,
        updatedAt: party.updated_at,
        expiresAt: party.expires_at,
        members: Number(members?.count ?? 0),
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    if (!rateLimit(`watch-party-sync:${user.id}`, 240, 10 * 60 * 1000)) {
      return Response.json({ error: "Watch party is syncing too often. Try again shortly." }, { status: 429 });
    }
    const { id } = await params;
    const party = await findParty(id);
    if (!party) return Response.json({ error: "Watch party not found." }, { status: 404 });
    if (party.host_user_id !== user.id) return Response.json({ error: "Only the host can control synced playback." }, { status: 403 });
    if (Number(party.is_active) !== 1 || new Date(party.expires_at).getTime() <= Date.now()) {
      return Response.json({ error: "This watch party has ended." }, { status: 410 });
    }
    const body = await request.json().catch(() => null);
    if (typeof body?.active === "boolean") {
      const now = new Date().toISOString();
      await run(
        "UPDATE watch_parties SET is_active = ?, is_playing = 0, updated_at = ? WHERE id = ? AND host_user_id = ?",
        body.active ? 1 : 0,
        now,
        id,
        user.id,
      );
      return Response.json({ ok: true, active: body.active });
    }
    const position = Number(body?.position);
    if (!Number.isFinite(position) || position < 0 || position > 24 * 60 * 60 || typeof body?.playing !== "boolean") {
      return Response.json({ error: "Send a valid playback position and play state." }, { status: 400 });
    }
    const updatedAt = new Date().toISOString();
    await run(
      'UPDATE watch_parties SET "current_time" = ?, is_playing = ?, updated_at = ? WHERE id = ? AND host_user_id = ? AND is_active = 1',
      position,
      body.playing ? 1 : 0,
      updatedAt,
      id,
      user.id,
    );
    return Response.json({ ok: true, updatedAt });
  } catch (error) {
    return jsonError(error);
  }
}
