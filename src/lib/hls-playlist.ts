import { allowedStreamUrl, isPlaylistTarget } from "./stream-guard";

/** Same-origin proxy URL for one stream resource. Absolute when an origin is given. */
export function proxyStreamUrl(raw: string, ref: string, origin = ""): string {
  const playlist = isPlaylistTarget(raw) ? "&pl=1" : "";
  const path = `/api/stream/hls?url=${encodeURIComponent(raw)}&ref=${encodeURIComponent(ref)}${playlist}`;
  return origin ? `${origin}${path}` : path;
}

/**
 * Rewrite every URL in an HLS playlist so it goes through the same-origin proxy.
 * Only allow-listed hosts are rewritten; anything else is left untouched.
 */
export function rewriteHlsPlaylist(text: string, baseUrl: string, ref: string, origin = ""): string {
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
            return `URI="${proxyStreamUrl(abs, ref, origin)}"`;
          } catch {
            return match;
          }
        });
      }
      try {
        const abs = new URL(trimmed, baseUrl).toString();
        if (!allowedStreamUrl(abs)) return line;
        return proxyStreamUrl(abs, ref, origin);
      } catch {
        return line;
      }
    })
    .join("\n");
}
