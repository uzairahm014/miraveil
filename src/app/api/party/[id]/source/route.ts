import { NextResponse } from "next/server";
import { requireUser, Unauthorized } from "@/lib/auth";
import { get } from "@/lib/db";
import { resolvePlaybackSource } from "@/lib/stream-source";
import { rewriteHlsPlaylist } from "@/lib/hls-playlist";
import { getPartyRoom, partyEnded } from "@/lib/party";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Resolves one playable source for the room's episode. Every member resolves
 * the same episode and audio, so everyone plays the same file in sync.
 *  - Miraveil originals: the first owner-supplied episode source.
 *  - Catalogue anime: the built-in direct HD stream (same as the native player).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireUser();
    const { id } = await params;
    const room = await getPartyRoom(id);
    if (!room) return NextResponse.json({ error: "Watch party not found." }, { status: 404 });
    if (partyEnded(room)) return NextResponse.json({ error: "This watch party has ended." }, { status: 410 });

    const anime = await get<{ origin: string | null }>(
      "SELECT origin FROM anime WHERE id = ?",
      room.anime_id,
    );
    if (anime?.origin === "admin") {
      const episode = await get<{ id: string }>(
        `SELECT e.id FROM series_episodes e
         WHERE e.anime_id = ? AND e.number = ? AND e.published = 1
         LIMIT 1`,
        room.anime_id,
        room.episode,
      );
      if (!episode) {
        return NextResponse.json({ error: "This episode is no longer published." }, { status: 404 });
      }
      const source = await get<{ url: string }>(
        "SELECT url FROM episode_sources WHERE episode_id = ? ORDER BY created_at LIMIT 1",
        episode.id,
      );
      if (!source) {
        return NextResponse.json({ error: "This episode has no playable source." }, { status: 404 });
      }
      return NextResponse.json(
        { ok: true, kind: "direct", url: source.url, ref: "original", subtitles: [], label: "Miraveil original" },
        { headers: { "cache-control": "no-store" } },
      );
    }

    const audio = room.audio === "dub" ? "dub" : "sub";
    const source = await resolvePlaybackSource(Number(room.anime_id), Number(room.episode), audio);
    if (!source) {
      return NextResponse.json(
        { error: "No direct stream is available for this episode right now." },
        { status: 404 },
      );
    }
    const { masterText } = source;
    const payload: Record<string, unknown> = {
      ok: true,
      kind: "hls",
      hlsUrl: source.hlsUrl,
      ref: source.ref ?? "playapi",
      audioTrack: source.audioTrack ?? null,
      subtitles: Array.isArray(source.subtitles) ? source.subtitles.slice(0, 4) : [],
      label: source.label || "HD stream",
    };
    if (source.ref === "acdn" && masterText && masterText.includes("#EXTM3U")) {
      payload.masterPlaylist = rewriteHlsPlaylist(masterText, source.hlsUrl, "acdn");
    }
    return NextResponse.json(payload, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof Unauthorized) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    return NextResponse.json({ error: "The stream source could not be loaded." }, { status: 500 });
  }
}
