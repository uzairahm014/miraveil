import { NextResponse } from "next/server";
import { resolvePlaybackSource } from "@/lib/stream-source";
import { rewriteHlsPlaylist } from "@/lib/hls-playlist";

export const dynamic = "force-dynamic";

/**
 * Source for the built-in watch player. It accepts a stream with separate
 * audio tracks (hls.js plays those), which is what the ACDN fallback returns.
 * Downloads keep using /api/stream/download-source (single-file streams only).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  const episode = Number(url.searchParams.get("ep"));
  const audioRaw = (url.searchParams.get("audio") || "sub").toLowerCase();
  const audio = audioRaw === "dub" ? "dub" : "sub";
  const server = (url.searchParams.get("server") || "").replace(/[^a-z0-9]/gi, "").slice(0, 16);
  if (!Number.isInteger(id) || id <= 0 || !Number.isFinite(episode) || episode <= 0) {
    return NextResponse.json({ ok: false, error: "Use a valid anime id and episode." }, { status: 400 });
  }

  const source = await resolvePlaybackSource(id, Math.floor(episode), audio, server || undefined);
  if (!source) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "No HD source is available for this episode right now. Try another episode, SUB/DUB or server.",
      },
      { headers: { "cache-control": "no-store" } },
    );
  }
  // ACDN's master playlist is protected and was already fetched while the source was
  // validated. Send it rewritten to this proxy so the player does not fetch it a second
  // time (a second immediate fetch can be answered with 403).
  const { masterText, ...rest } = source;
  const payload: Record<string, unknown> = { ok: true, ...rest };
  if (source.ref === "acdn" && masterText && masterText.includes("#EXTM3U")) {
    payload.masterPlaylist = rewriteHlsPlaylist(masterText, source.hlsUrl, "acdn");
  }
  return NextResponse.json(payload, { headers: { "cache-control": "no-store" } });
}
