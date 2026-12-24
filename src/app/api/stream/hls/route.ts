import { NextResponse } from "next/server";
import { allowedStreamUrl, isPlaylistTarget, streamReferer } from "@/lib/stream-source";

export const dynamic = "force-dynamic";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

function proxyUrl(raw: string, ref: string): string {
  const playlist = isPlaylistTarget(raw) ? "&pl=1" : "";
  return `/api/stream/hls?url=${encodeURIComponent(raw)}&ref=${encodeURIComponent(ref)}${playlist}`;
}

/**
 * Rewrite every playlist URL to this same-origin proxy so hls.js (and Safari's
 * native HLS) never need to reach a third-party host directly and never hit a
 * missing CORS header or a host that requires a secret referer.
 */
function rewritePlaylist(text: string, baseUrl: string, ref: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith("#")) {
        if (!trimmed.includes('URI="')) return line;
        return line.replace(/URI="([^"]+)"/g, (match, rawUri: string) => {
          try {
            const abs = new URL(rawUri, baseUrl).toString();
            if (!allowedStreamUrl(abs)) return match;
            return `URI="${proxyUrl(abs, ref)}"`;
          } catch {
            return match;
          }
        });
      }
      try {
        const abs = new URL(trimmed, baseUrl).toString();
        if (!allowedStreamUrl(abs)) return line;
        return proxyUrl(abs, ref);
      } catch {
        return line;
      }
    })
    .join("\n");
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const targetRaw = url.searchParams.get("url") || "";
  const refRaw = url.searchParams.get("ref");
  const ref = refRaw === "megaup" ? "megaup" : refRaw === "acdn" ? "acdn" : "playapi";
  const wantsPlaylist = url.searchParams.get("pl") === "1";
  const rawMode = url.searchParams.get("raw") === "1";
  const target = allowedStreamUrl(targetRaw);
  if (!target) {
    return NextResponse.json({ ok: false, error: "That stream URL is not allowed." }, { status: 400 });
  }
  const referer =
    ref === "megaup"
      ? "https://megaup.buzz/"
      : ref === "acdn"
        ? "https://ravok.buzz/"
        : streamReferer(target.toString());
  try {
    const requestHeaders = { accept: "*/*", "user-agent": UA, referer };
    // CDN edges sometimes return a short-lived 429/502/503/504 or drop the connection.
    // Retry the same hop a few times before giving up so a blip does not stop playback.
    const fetchHop = async (hopUrl: string): Promise<Response> => {
      let lastError: unknown = null;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          const res = await fetch(hopUrl, {
            headers: requestHeaders,
            redirect: "manual",
            signal: AbortSignal.timeout(20000),
            cache: "no-store",
          });
          if ((res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) && attempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, 300 + attempt * 350));
            continue;
          }
          return res;
        } catch (error) {
          lastError = error;
          if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 300 + attempt * 350));
        }
      }
      throw lastError instanceof Error ? lastError : new Error("The stream source did not answer.");
    };
    // Follow redirects by hand so every hop is checked against the same allow-list.
    let current = target.toString();
    let upstream: Response | null = null;
    for (let hop = 0; hop < 4; hop += 1) {
      const res = await fetchHop(current);
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location) {
          upstream = res;
          break;
        }
        let nextRaw = "";
        try {
          nextRaw = new URL(location, current).toString();
        } catch {
          nextRaw = "";
        }
        const next = allowedStreamUrl(nextRaw);
        if (!next) {
          return NextResponse.json(
            { ok: false, error: "The stream redirected to a host that is not allowed." },
            { status: 502 },
          );
        }
        current = next.toString();
        continue;
      }
      upstream = res;
      break;
    }
    if (!upstream || !upstream.ok || !upstream.body) {
      return NextResponse.json(
        { ok: false, error: `Source returned ${upstream?.status ?? "no response"}.` },
        { status: 502 },
      );
    }
    const contentType = upstream.headers.get("content-type") || "application/octet-stream";
    const isPlaylist =
      !rawMode && (wantsPlaylist || isPlaylistTarget(target.toString()) || contentType.toLowerCase().includes("mpegurl"));
    if (isPlaylist) {
      const text = await upstream.text();
      const rewritten = text.includes("#EXTM3U") ? rewritePlaylist(text, current, ref) : text;
      return new Response(rewritten, {
        status: 200,
        headers: {
          "content-type": "application/vnd.apple.mpegurl; charset=utf-8",
          "cache-control": "no-store",
          "access-control-allow-origin": "*",
        },
      });
    }
    const headers = new Headers();
    headers.set("content-type", contentType);
    headers.set("cache-control", "no-store");
    headers.set("access-control-allow-origin", "*");
    return new Response(upstream.body, { status: 200, headers });
  } catch {
    return NextResponse.json({ ok: false, error: "Could not reach the stream source." }, { status: 502 });
  }
}
