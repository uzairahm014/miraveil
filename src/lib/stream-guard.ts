/**
 * Host allow-list for the stream proxy. It is not an open proxy: only the
 * anime CDN hosts that Miraveil's players use can be fetched.
 */

const ALLOWED_HOSTS = [
  "codebase-to-canvas-journey.lovable.app",
  "anime.playapi.cyou",
  "enc-dec.app",
  "flixcloud.cc",
  "fetch9.flixcloud.cc",
  "ravok.buzz",
  "as-cdn27.top",
  "nexabloom.top",
  "fetch1.nexabloom.top",
  "imgnex.top",
  "ncdn.imgnex.top",
  "nekotube.cc",
  "veloxcdn.team",
  "bb.veloxcdn.team",
  "qra5z.mysubsplay.com",
];

// ACDN rotates its media segments over numbered sub-hosts (as-cdn27..31.top and
// above). Only that exact host shape is allowed, never arbitrary *.top hosts.
const ACDN_SEGMENT_HOST = /^as-cdn\d{1,3}\.top$/;

export function allowedStreamUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    const ok = ACDN_SEGMENT_HOST.test(host) || ALLOWED_HOSTS.some((allowed) => host === allowed || host.endsWith("." + allowed));
    return ok ? url : null;
  } catch {
    return null;
  }
}

/** True when the URL (or the url= parameter inside a proxy URL) points to an HLS playlist. */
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
