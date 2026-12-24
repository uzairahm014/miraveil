/**
 * ACDN resolver — server-side.
 *
 * The PlayAPI embed page uses a small resolver in the browser: anime mapping
 * -> animesalt episode page -> provider player page -> provider getVideo API.
 * Miraveil runs the same steps on the server (no CORS limits), so the
 * built-in HD player still gets a real HLS stream when the PlayAPI JSON API
 * itself is down. Only allow-listed hosts are returned to the stream proxy.
 */

import mapping from "./acdn-mapping.json";
import { allowedStreamUrl } from "./stream-guard";
import type { StreamAudio, StreamSubtitle } from "./stream-source";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

const SALT_BASES = ["https://animesalt.cx", "https://animesalt.ac", "https://animesalt.ro"];
const MAX_DEPTH = 3;

type MapEntry = {
  saltId: string;
  season: number | null;
  startEpisode?: number;
  episodeOffset?: number;
  isMovie?: boolean;
};

const MAP = mapping as Record<string, MapEntry[]>;

export type AcdnSource = {
  streamUrl: string;
  referer: string;
  subtitles: StreamSubtitle[];
  demuxed: boolean;
  /** Master playlist text already fetched during validation; reused by the player. */
  masterText: string;
};

type Found = { streamUrl: string; referer: string; subtitles: StreamSubtitle[] };

const cache = new Map<string, { at: number; data: AcdnSource | null }>();
const TTL_MS = 4 * 60 * 1000;
const MISS_TTL_MS = 60 * 1000;

// Provider pages redirect between mirror domains. Follow redirects by hand and
// refuse private, loopback and non-HTTP targets on every hop.
function isPublicHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    if (u.username || u.password) return false;
    const h = u.hostname.toLowerCase();
    if (!h || h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return false;
    if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) return false;
    if (h.includes(":") || h.startsWith("[")) return false;
    return true;
  } catch {
    return false;
  }
}

async function fetchPublic(url: string, init: RequestInit, hops = 3): Promise<Response> {
  let current = url;
  for (let i = 0; i <= hops; i += 1) {
    if (!isPublicHttpUrl(current)) throw new Error("blocked host");
    const res = await fetch(current, { ...init, redirect: "manual" });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) return res;
      current = new URL(location, current).toString();
      continue;
    }
    return res;
  }
  throw new Error("too many redirects");
}

async function getText(url: string, ms = 8000, referer?: string): Promise<string | null> {
  try {
    const res = await fetchPublic(url, {
      headers: {
        accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
        "user-agent": UA,
        ...(referer ? { referer } : {}),
      },
      signal: AbortSignal.timeout(ms),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const text = await res.text();
    return text.length > 0 ? text : null;
  } catch {
    return null;
  }
}

function parseSubtitles(html: string, host: string): StreamSubtitle[] {
  const out: StreamSubtitle[] = [];
  const push = (label: string, file: string) => {
    if (!file || out.some((item) => item.file === file)) return;
    out.push({ label: label || `Subtitle ${out.length + 1}`, file });
  };
  const raw =
    html.match(/playerjsSubtitle\s*=\s*["']([^"']+)["']/i)?.[1] ||
    html.match(/Subtitle\s*=\s*["'](\[[^"']+\]https?[^"']+)["']/i)?.[1] ||
    "";
  if (raw.trim()) {
    for (const part of raw.trim().split(/,(?=\[|https?:\/\/)/)) {
      const item = part.trim();
      if (!item) continue;
      const bracketed = item.match(/^\[([^\]]+)\](.*)$/);
      if (bracketed) {
        let file = bracketed[2].trim();
        if (file.startsWith("//")) file = `https:${file}`;
        if (file.startsWith("http")) push(bracketed[1].trim(), file);
      } else if (item.startsWith("http") || item.startsWith("//")) {
        push("English", item.startsWith("//") ? `https:${item}` : item);
      }
    }
  }
  for (const match of html.matchAll(/<track[^>]+(?:src|data-src)=["']([^"']+)["'][^>]*>/gi)) {
    let file = match[1].trim();
    if (file.startsWith("//")) file = `https:${file}`;
    else if (file.startsWith("/")) file = `https://${host}${file}`;
    if (!file.startsWith("http")) continue;
    const label =
      match[0].match(/label=["']([^"']+)["']/i)?.[1] ||
      match[0].match(/srclang=["']([^"']+)["']/i)?.[1] ||
      "English";
    push(label, file);
  }
  return out;
}

function decodeBase64(value: string): string {
  const clean = value.replace(/-/g, "+").replace(/_/g, "/").replace(/\s+/g, "");
  const padded = clean + "=".repeat((4 - (clean.length % 4)) % 4);
  try {
    return atob(padded);
  } catch {
    return "";
  }
}

async function resolveVideoPage(host: string, hash: string, pageReferer: string): Promise<Found | null> {
  const videoUrl = `https://${host}/video/${hash}`;
  const html = (await getText(videoUrl, 8000, pageReferer)) || "";
  let stream: string | null = null;
  try {
    const res = await fetch(
      `https://${host}/player/index.php?data=${encodeURIComponent(hash)}&do=getVideo`,
      {
        method: "POST",
        headers: {
          accept: "application/json, text/javascript, */*; q=0.01",
          "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
          "x-requested-with": "XMLHttpRequest",
          origin: `https://${host}`,
          referer: videoUrl,
          "user-agent": UA,
        },
        body: `hash=${encodeURIComponent(hash)}&r=${encodeURIComponent(`https://${host}/`)}`,
        signal: AbortSignal.timeout(9000),
        cache: "no-store",
      },
    );
    if (res.ok) {
      const text = await res.text();
      try {
        const json = JSON.parse(text) as { videoSource?: unknown; securedLink?: unknown; hls?: unknown };
        for (const value of [json.videoSource, json.securedLink, json.hls]) {
          if (typeof value === "string" && value.startsWith("http")) {
            stream = value;
            break;
          }
        }
      } catch {
        /* not JSON: some providers answer with their player page */
      }
    }
  } catch {
    /* fall through to the page itself */
  }
  if (!stream && html) {
    const direct = html.match(/"(https?:\\?\/\\?\/[^"]+\.m3u8[^"]*)"/i)?.[1];
    if (direct) stream = direct.replace(/\\\//g, "/");
  }
  if (!stream) return null;
  return {
    streamUrl: stream.replace(/\\\//g, "/"),
    referer: `https://${host}/`,
    subtitles: parseSubtitles(html, host),
  };
}

async function resolveFrame(
  rawUrl: string,
  referer: string,
  audio: StreamAudio,
  depth = 0,
): Promise<Found | null> {
  if (depth > MAX_DEPTH) return null;
  let url: string;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    url = parsed.href;
  } catch {
    return null;
  }

  if (/\.(m3u8|mp4)(\?|$)/i.test(url)) return { streamUrl: url, referer, subtitles: [] };

  // Multi-language player bridge: ?data=<base64 JSON list of language links>.
  if (/player\.php|multi-lang-plyr\.php/i.test(url)) {
    const data = url.match(/[?&]data=([a-zA-Z0-9%+/=_-]+)/)?.[1];
    if (data) {
      let list: { language?: string; link?: string }[] = [];
      try {
        let decoded = data;
        try {
          decoded = decodeURIComponent(data);
        } catch {
          /* keep raw */
        }
        const parsed = JSON.parse(decodeBase64(decoded));
        if (Array.isArray(parsed)) list = parsed;
      } catch {
        list = [];
      }
      const links = list
        .map((item) => ({
          language: String(item?.language || ""),
          link: String(item?.link || "").replace(/\\\//g, "/"),
        }))
        .filter((item) => item.link.startsWith("http"));
      let chosen: string | undefined;
      if (audio === "dub") {
        chosen = links.find((item) => /english|dub/i.test(item.language))?.link;
      } else {
        chosen = links.find((item) => /japan|sub/i.test(item.language))?.link;
      }
      chosen = chosen || links.find((item) => /hindi/i.test(item.language))?.link || links[0]?.link;
      if (chosen) return resolveFrame(chosen, referer, audio, depth + 1);
    }
    return null;
  }

  // Provider video page: https://<host>/video/<hash>
  const directVideo = url.match(/^https?:\/\/([a-zA-Z0-9_.-]+)\/video\/([a-zA-Z0-9_-]+)/i);
  if (directVideo) return resolveVideoPage(directVideo[1], directVideo[2], referer);

  // Any other embed page: read it, then follow its iframe or embedded link.
  const html = await getText(url, 8000, referer);
  if (!html) return null;

  const iframeRaw = html.match(/<iframe[^>]+(?:data-src|src)=["']([^"']+)["']/i)?.[1]?.trim();
  if (iframeRaw && iframeRaw !== "about:blank") {
    try {
      const nested = await resolveFrame(new URL(iframeRaw, url).href, url, audio, depth + 1);
      if (nested) {
        if (nested.subtitles.length === 0) {
          try {
            nested.subtitles = parseSubtitles(html, new URL(url).hostname);
          } catch {
            /* ignore */
          }
        }
        return nested;
      }
    } catch {
      /* try the patterns below */
    }
  }

  const linkedVideo = html.match(/https?:\/\/([a-zA-Z0-9_.-]+)\/video\/([a-zA-Z0-9_-]+)/i);
  if (linkedVideo) {
    const found = await resolveVideoPage(linkedVideo[1], linkedVideo[2], url);
    if (found) return found;
  }

  const fileMatch = html.match(
    /(?:file|source|src)\s*:\s*["'](https?:\/\/[^"']+\.(?:m3u8|mp4)[^"']*)["']/i,
  )?.[1];
  if (fileMatch) {
    let host = "";
    try {
      host = new URL(url).hostname;
    } catch {
      /* ignore */
    }
    return {
      streamUrl: fileMatch.replace(/\\\//g, "/"),
      referer: url,
      subtitles: parseSubtitles(html, host),
    };
  }
  return null;
}

function slugCandidates(anilistId: number, episode: number): string[] {
  const list = MAP[String(anilistId)];
  if (!Array.isArray(list) || list.length === 0) return [];
  const entry =
    [...list]
      .sort((a, b) => (b.startEpisode || 1) - (a.startEpisode || 1))
      .find((item) => episode >= (item.startEpisode || 1)) || list[0];
  if (!entry?.saltId) return [];
  const isMovie = Boolean(entry.isMovie) || entry.season === null || entry.season === 0;
  const localEp =
    entry.episodeOffset === undefined ? episode : Math.max(1, episode + Number(entry.episodeOffset || 0));
  const slug = isMovie ? entry.saltId : `${entry.saltId}-${entry.season ?? 1}x${localEp}`;
  return [slug, `private-${slug}`];
}

function iframeFromPage(html: string, optionId: string, pageUrl: string): string | null {
  const pattern = new RegExp(
    `<div[^>]+id=["']${optionId}["'][^>]*>[\\s\\S]*?<iframe[^>]+(?:data-src|src)=["']([^"']+)["']`,
    "i",
  );
  const raw = html.match(pattern)?.[1]?.trim();
  if (!raw || raw === "about:blank") return null;
  try {
    return new URL(raw, pageUrl).href;
  } catch {
    return null;
  }
}

async function inspectPlaylist(
  url: string,
  referer: string,
): Promise<{ ok: boolean; hasAudio: boolean; demuxed: boolean; text: string }> {
  try {
    const res = await fetchPublic(url, {
      headers: { accept: "*/*", "user-agent": UA, referer },
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
    if (!res.ok) return { ok: false, hasAudio: false, demuxed: false, text: "" };
    const text = (await res.text()).slice(0, 200000);
    if (!text.includes("#EXTM3U")) return { ok: false, hasAudio: false, demuxed: false, text: "" };
    const separateAudio = /#EXT-X-MEDIA:TYPE=AUDIO/i.test(text);
    const muxedAudio = !separateAudio && /CODECS="[^"]*mp4a/i.test(text);
    return { ok: true, hasAudio: separateAudio || muxedAudio, demuxed: separateAudio, text };
  } catch {
    return { ok: false, hasAudio: false, demuxed: false, text: "" };
  }
}

/**
 * Find a verified HLS stream for this exact anime episode and audio track
 * through the ACDN/animesalt provider path. Returns null when none is found.
 */
export async function resolveAcdnSource(
  anilistId: number,
  episode: number,
  audio: StreamAudio,
): Promise<AcdnSource | null> {
  const key = `acdn|${anilistId}|${episode}|${audio}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < TTL_MS) return cached.data;

  const slugs = slugCandidates(anilistId, episode);
  if (slugs.length === 0) {
    cache.set(key, { at: Date.now(), data: null });
    return null;
  }

  const optionOrder = audio === "dub" ? ["options-1", "options-0"] : ["options-0", "options-1"];
  let found: AcdnSource | null = null;

  outer: for (const base of SALT_BASES) {
    for (const slug of slugs) {
      const pageUrl = `${base}/episode/${slug}/`;
      const html = await getText(pageUrl, 7000, `${base}/`);
      if (!html || html.length < 500) continue;
      for (const optionId of optionOrder) {
        const iframe = iframeFromPage(html, optionId, pageUrl);
        if (!iframe) continue;
        const resolved = await resolveFrame(iframe, `${base}/`, audio, 0);
        if (!resolved) continue;
        const streamUrl = resolved.streamUrl;
        if (!allowedStreamUrl(streamUrl)) continue;
        const info = await inspectPlaylist(streamUrl, resolved.referer);
        if (!info.ok || !info.hasAudio) continue;
        const subtitles = resolved.subtitles.filter((item) => {
          try {
            return Boolean(allowedStreamUrl(item.file));
          } catch {
            return false;
          }
        });
        found = {
          streamUrl,
          referer: resolved.referer,
          subtitles,
          demuxed: info.demuxed,
          masterText: info.text,
        };
        break outer;
      }
    }
  }

  if (found) {
    cache.set(key, { at: Date.now(), data: found });
    return found;
  }
  const stale = cache.get(key);
  if (stale && Date.now() - stale.at < MISS_TTL_MS) return stale.data;
  cache.set(key, { at: Date.now(), data: null });
  return null;
}
