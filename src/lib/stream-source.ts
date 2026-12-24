/**
 * Shared PlayAPI helpers for the native HLS player and the episode downloader.
 *
 * PlayAPI exposes one stream per server. `vidstream` and `megaplay` usually
 * return an HLS master playlist that already contains both video and audio, so
 * one file works for playback and for download. `acdn` and `flixcloud` often
 * separate audio; the caller checks the playlist before using one.
 */

import { resolveAcdnSource } from "./acdn-source";
import { allowedStreamUrl } from "./stream-guard";
export { allowedStreamUrl };

export type StreamAudio = "sub" | "dub";

export type StreamSubtitle = { file: string; label?: string; default?: boolean };

export type StreamRef = "playapi" | "megaup" | "acdn";

export type MuxedSource = {
  provider: string;
  label: string;
  server: string;
  hlsUrl: string;
  ref: StreamRef;
  rawStreamUrl?: string;
  subtitles: StreamSubtitle[];
  intro?: unknown;
  outro?: unknown;
};

/** A source the built-in player can play. It may carry separate audio tracks. */
export type PlaybackSource = MuxedSource & {
  demuxed?: boolean;
  audioTrack?: "jpn" | "eng";
};

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

export const PLAYAPI_SERVERS = ["vidstream", "megaplay", "acdn", "flixcloud"] as const;
type PlayApiServer = (typeof PLAYAPI_SERVERS)[number];

/** The upstream host that must see this referer for the request to pass. */
export function streamReferer(raw: string): string {
  try {
    const host = new URL(raw).hostname.toLowerCase();
    if (host.endsWith("lovable.app")) return "https://anime.playapi.cyou/";
    if (
      host.endsWith("nexabloom.top") ||
      host.endsWith("imgnex.top") ||
      host.endsWith("nekotube.cc") ||
      host.endsWith("veloxcdn.team") ||
      host.endsWith("flixcloud.cc") ||
      host.endsWith("ravok.buzz") ||
      host.endsWith("as-cdn27.top")
    ) {
      return "https://megaplay.buzz/";
    }
  } catch {
    /* fall through */
  }
  return "https://anime.playapi.cyou/";
}

/** True when a URL points at an HLS playlist, including inside the proxy URL. */
export function isPlaylistTarget(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.pathname.toLowerCase().endsWith(".m3u8")) return true;
    const inner = url.searchParams.get("url");
    if (inner) return new URL(inner).pathname.toLowerCase().endsWith(".m3u8");
  } catch {
    /* ignore */
  }
  return false;
}

export function playApiLabel(server: string): string {
  switch (server) {
    case "vidstream":
      return "PLAYAPI VIDSTREAM";
    case "megaplay":
      return "PLAYAPI MEGAPLAY";
    case "acdn":
      return "PLAYAPI ACDN";
    case "flixcloud":
      return "PLAYAPI HD";
    default:
      return `PLAYAPI ${server.toUpperCase()}`;
  }
}

type PlayApiStream = {
  success?: boolean;
  streamUrl?: string;
  rawStreamUrl?: string;
  subtitles?: StreamSubtitle[];
  intro?: unknown;
  outro?: unknown;
};

async function fetchJson(url: string, timeoutMs: number): Promise<PlayApiStream | null> {
  try {
    const res = await fetch(url, {
      headers: { accept: "application/json", "user-agent": UA, referer: "https://anime.playapi.cyou/" },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json().catch(() => null)) as PlayApiStream | null;
  } catch {
    return null;
  }
}

async function playlistIsMuxed(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      headers: { accept: "*/*", "user-agent": UA, referer: streamReferer(url) },
      signal: AbortSignal.timeout(9000),
      cache: "no-store",
    });
    if (!res.ok) return false;
    const text = (await res.text()).slice(0, 8000);
    if (!text.includes("#EXTM3U")) return false;
    const separateAudio = /#EXT-X-MEDIA:TYPE=AUDIO/i.test(text);
    const hasAudio =
      /CODECS="[^"]*mp4a/i.test(text) || !separateAudio;
    return hasAudio && !separateAudio;
  } catch {
    return false;
  }
}

const resolveCache = new Map<string, { at: number; data: MuxedSource | null }>();
const RESOLVE_TTL_MS = 4 * 60 * 1000;

/**
 * Find the first PlayAPI server that really serves a muxed HLS stream for this
 * exact episode and audio track. Returns null when none is available.
 */
export async function resolveMuxedSource(
  anilistId: number,
  episode: number,
  audio: StreamAudio,
  preferredServer?: string,
): Promise<MuxedSource | null> {
  const key = `${anilistId}|${episode}|${audio}|${preferredServer || ""}`;
  const cached = resolveCache.get(key);
  if (cached && Date.now() - cached.at < RESOLVE_TTL_MS) return cached.data;

  const order: PlayApiServer[] = [...PLAYAPI_SERVERS];
  if (preferredServer && (PLAYAPI_SERVERS as readonly string[]).includes(preferredServer)) {
    const preferred = preferredServer as PlayApiServer;
    order.splice(order.indexOf(preferred), 1);
    order.unshift(preferred);
  }

  let found: MuxedSource | null = null;
  for (const server of order) {
    const stream = await fetchJson(
      `https://anime.playapi.cyou/api/stream?id=${anilistId}&ep=${episode}&server=${server}&audio=${audio}`,
      9000,
    );
    if (!stream?.success) continue;
    // PlayAPI also returns the direct CDN playlist in rawStreamUrl. The wrapped
    // streamUrl goes through a third-party proxy that is often down, so try the
    // direct CDN link first and keep the wrapped link only as a backup.
    const candidates: string[] = [];
    for (const raw of [stream.rawStreamUrl, stream.streamUrl]) {
      if (typeof raw !== "string" || !raw) continue;
      try {
        const abs = new URL(raw, "https://anime.playapi.cyou/").toString();
        if (allowedStreamUrl(abs) && !candidates.includes(abs)) candidates.push(abs);
      } catch {
        /* skip a malformed link */
      }
    }
    let hlsUrl: string | null = null;
    for (const candidate of candidates) {
      if (await playlistIsMuxed(candidate)) {
        hlsUrl = candidate;
        break;
      }
    }
    if (!hlsUrl) continue;
    found = {
      provider: `playapi-${server}`,
      label: playApiLabel(server),
      server,
      hlsUrl,
      ref: "playapi",
      rawStreamUrl: typeof stream.rawStreamUrl === "string" ? stream.rawStreamUrl : undefined,
      subtitles: Array.isArray(stream.subtitles) ? stream.subtitles.filter((item) => item && typeof item.file === "string") : [],
      intro: stream.intro,
      outro: stream.outro,
    };
    break;
  }

  // Cache both hits and misses briefly. A miss is retried after a minute.
  if (found) resolveCache.set(key, { at: Date.now(), data: found });
  else {
    const stale = resolveCache.get(key);
    if (stale && Date.now() - stale.at < 60_000) return stale.data;
    resolveCache.set(key, { at: Date.now(), data: null });
  }
  return found;
}

const playbackCache = new Map<string, { at: number; data: PlaybackSource | null }>();

/**
 * Best source for the built-in player. A single-file PlayAPI stream is used
 * first when one exists. When PlayAPI has none, the ACDN resolver runs the
 * same provider path as the PlayAPI embed page, so playback still works.
 */
export async function resolvePlaybackSource(
  anilistId: number,
  episode: number,
  audio: StreamAudio,
  preferredServer?: string,
): Promise<PlaybackSource | null> {
  const key = `${anilistId}|${episode}|${audio}|${preferredServer || ""}`;
  const cached = playbackCache.get(key);
  if (cached && Date.now() - cached.at < RESOLVE_TTL_MS) return cached.data;

  let found: PlaybackSource | null = null;
  const muxed = await resolveMuxedSource(anilistId, episode, audio, preferredServer);
  if (muxed) {
    found = { ...muxed, demuxed: false };
  } else {
    const acdn = await resolveAcdnSource(anilistId, episode, audio);
    if (acdn) {
      found = {
        provider: "acdn",
        label: "ACDN HD",
        server: "acdn",
        hlsUrl: acdn.streamUrl,
        ref: "acdn",
        subtitles: acdn.subtitles,
        demuxed: acdn.demuxed,
        audioTrack: audio === "dub" ? "eng" : "jpn",
      };
    }
  }

  if (found) playbackCache.set(key, { at: Date.now(), data: found });
  else {
    const stale = playbackCache.get(key);
    if (stale && Date.now() - stale.at < 60_000) return stale.data;
    playbackCache.set(key, { at: Date.now(), data: null });
  }
  return found;
}
