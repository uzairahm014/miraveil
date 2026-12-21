import { randomUUID } from "node:crypto";
import { requireUser } from "@/lib/auth";
import { jsonError, rateLimit } from "@/lib/community";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (!rateLimit(`watch-party-create:${user.id}`, 8, 60 * 60 * 1000)) {
      return Response.json({ error: "Too many watch parties. Try again later." }, { status: 429 });
    }
    const body = await request.json().catch(() => null);
    const episodeId = typeof body?.episodeId === "string" ? body.episodeId : "";
    if (!/^ep_[a-zA-Z0-9]+$/.test(episodeId)) {
      return Response.json({ error: "Choose a published episode." }, { status: 400 });
    }
    const episode = await get<{
      id: string;
      anime_id: number;
      origin: string;
      published: number;
      anime_published: number;
      source_count: number;
    }>(
      `SELECT e.id, e.anime_id, e.published, a.origin, a.published AS anime_published,
              (SELECT COUNT(*) FROM episode_sources s WHERE s.episode_id = e.id) AS source_count
       FROM series_episodes e JOIN anime a ON a.id = e.anime_id WHERE e.id = ?`,
      episodeId,
    );
    if (!episode || episode.origin !== "admin" || Number(episode.published) !== 1 || Number(episode.anime_published) !== 1) {
      return Response.json({ error: "Watch parties are available for published owner supplied episodes." }, { status: 403 });
    }
    if (Number(episode.source_count) < 1) {
      return Response.json({ error: "This episode has no playable owner supplied source yet." }, { status: 409 });
    }

    const id = randomUUID().replaceAll("-", "");
    const now = new Date();
    const updatedAt = now.toISOString();
    const expiresAt = new Date(now.getTime() + 12 * 60 * 60 * 1000).toISOString();
    await run(
      `INSERT INTO watch_parties (id, anime_id, episode_id, host_user_id, "current_time", is_playing, is_active, updated_at, expires_at)
       VALUES (?, ?, ?, ?, 0, 0, 1, ?, ?)`,
      id,
      episode.anime_id,
      episode.id,
      user.id,
      updatedAt,
      expiresAt,
    );
    await run(
      "INSERT INTO watch_party_members (party_id, user_id, joined_at) VALUES (?, ?, ?) ON CONFLICT (party_id, user_id) DO NOTHING",
      id,
      user.id,
      updatedAt,
    );
    return Response.json({ id, expiresAt }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
