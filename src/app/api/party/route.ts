import { NextResponse } from "next/server";
import { requireUser, Unauthorized } from "@/lib/auth";
import { rateLimit } from "@/lib/community";
import { get, run } from "@/lib/db";
import { fetchAniListDetail } from "@/lib/anilist";
import { resolvePlaybackSource } from "@/lib/stream-source";
import { PARTY_TTL_MS, newPartyId } from "@/lib/party";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AnimeRow = {
  id: number;
  title: string;
  title_english: string | null;
  cover: string | null;
  origin: string | null;
  owner_id: string | null;
  published: number;
};

/** Starts a watch party room for one episode. The host is added as first member. */
export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (!rateLimit(`party-create:${user.id}`, 30, 60 * 60 * 1000)) {
      return NextResponse.json(
        { error: "Too many watch parties started. Try again later." },
        { status: 429 },
      );
    }
    const body = await request.json().catch(() => null);
    const animeId = Number(body?.animeId);
    const episode = Number(body?.episode);
    const audio: "sub" | "dub" = body?.audio === "dub" ? "dub" : "sub";
    if (!Number.isInteger(animeId) || animeId <= 0) {
      return NextResponse.json({ error: "Choose an anime first." }, { status: 400 });
    }
    if (!Number.isInteger(episode) || episode < 1 || episode > 5000) {
      return NextResponse.json({ error: "Choose an episode number between 1 and 5000." }, { status: 400 });
    }

    const row = await get<AnimeRow>(
      "SELECT id, title, title_english, cover, origin, owner_id, published FROM anime WHERE id = ?",
      animeId,
    );
    const original = row?.origin === "admin";
    let title = "";
    let cover: string | null = row?.cover ?? null;

    if (original) {
      if (Number(row?.published) !== 1 && row?.owner_id !== user.id) {
        return NextResponse.json({ error: "That series is not available." }, { status: 404 });
      }
      const ep = await get<{ id: string; source_count: number }>(
        `SELECT e.id, (SELECT COUNT(*) FROM episode_sources s WHERE s.episode_id = e.id) AS source_count
         FROM series_episodes e
         WHERE e.anime_id = ? AND e.number = ? AND e.published = 1
         LIMIT 1`,
        animeId,
        episode,
      );
      if (!ep || Number(ep.source_count) < 1) {
        return NextResponse.json(
          { error: "That Miraveil original episode has no playable source yet." },
          { status: 409 },
        );
      }
      title = row?.title_english || row?.title || "Miraveil original";
    } else {
      if (row) {
        title = row.title_english || row.title;
      } else {
        const { detail } = await fetchAniListDetail(animeId);
        if (!detail) return NextResponse.json({ error: "That anime was not found." }, { status: 404 });
        title = detail.titleEnglish || detail.titleRomaji || detail.title;
        cover = detail.cover;
      }
      const source = await resolvePlaybackSource(animeId, episode, audio);
      if (!source) {
        return NextResponse.json(
          {
            error:
              "No direct stream is available for this episode right now, so synced playback has nothing to control. Try another episode or title, or a Miraveil original episode.",
          },
          { status: 409 },
        );
      }
    }

    const id = newPartyId();
    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + PARTY_TTL_MS).toISOString();
    await run(
      `INSERT INTO party_rooms
         (id, host_user_id, anime_id, episode, audio, title, cover, created_at, updated_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      user.id,
      animeId,
      episode,
      audio,
      title.slice(0, 160),
      cover,
      nowIso,
      nowIso,
      expiresAt,
    );
    await run(
      `INSERT INTO party_members (room_id, user_id, mic_on, in_voice, joined_at, last_seen_at)
       VALUES (?, ?, 0, 0, ?, ?) ON CONFLICT (room_id, user_id) DO NOTHING`,
      id,
      user.id,
      nowIso,
      nowIso,
    );
    return NextResponse.json({ id }, { status: 201, headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof Unauthorized) {
      return NextResponse.json({ error: "Sign in to start a watch party." }, { status: 401 });
    }
    return NextResponse.json({ error: "The watch party could not be started." }, { status: 500 });
  }
}
