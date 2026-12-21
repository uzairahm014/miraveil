/* ======================================================================
   ANIVEXA — additional streaming provider (aggregator API)
   Docs / source: https://github.com/walterwhite-69/Anivexa-API
   Live API shape verified against the deployed instance:
     GET /                       -> { name, providers[], routes[] }
     GET /episodes/:anilistId    -> { mappings, <provider>: { meta, episodes:{sub[],dub[]} } | { error } }
     GET /watch/:provider/:anilistId/sub|dub/:provider-:ep
          -> { streams[], subtitles[] }  OR  { ssub|sdub: { streams[], subtitles[] } }
   Base URL is configured ONLY here, via VITE_ANIVEXA_API_URL.

   Failure policy (per the AnimeVault streaming spec):
   - 404 / 410 / 4xx / 5xx / timeout / network / CORS / empty / malformed
     responses are all treated as provider failures.
   - A provider that fails for a specific (anime, episode, audio mode) is
     marked DEAD for the current session — the exact same dead URL is never
     retried. Resolution moves on to the next genuine provider.
   - DUB never falls back to SUB (and SUB never pretends to be DUB).
   - AnimeGG is excluded because its embed is the watermarked/ad-backed source.
   - No stream is handed to the player unless it passes URL validation.
   ====================================================================== */

const RAW_BASE =
  (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_ANIVEXA_API_URL) ||
  "https://anivexa-api.vercel.app";

export const ANIVEXA_BASE = String(RAW_BASE).replace(/\/+$/, "");

/* ------------------------------------------------------------------ */
/* Error helper — carries the HTTP status so callers can decide       */
/* whether a source is permanently dead (404/410/5xx) vs transient.   */
/* ------------------------------------------------------------------ */
export class AnivexaError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = "AnivexaError";
    this.status = status; // 0 = network/timeout/parse failure
  }
}

/* ------------------------------------------------------------------ */
/* Session-scoped dead-source memo                                     */
/*                                                                     */
/* Key: `${provider}|${anilistId}|${episodeNumber}|${audio}`           */
/* A dead entry means: this exact source already failed this session.  */
/* It is skipped immediately on the next attempt (no repeated dead     */
/* requests, no delays, no popup loops). Entries are scoped so a       */
/* dead episode 4 doesn't block episode 5, and a dead provider doesn't */
/* block the other providers. resetDeadSources() clears the scoped     */
/* keys (used by the Retry button).                                    */
/* ------------------------------------------------------------------ */
const deadSources = new Set();
const sourceKey = (provider, anilistId, ep, dub) =>
  `${provider}|${anilistId}|${ep}|${dub ? "dub" : "sub"}`;

export function markDeadSource(provider, anilistId, ep, dub) {
  deadSources.add(sourceKey(provider, anilistId, ep, dub));
}

export function isDeadSource(provider, anilistId, ep, dub) {
  return deadSources.has(sourceKey(provider, anilistId, ep, dub));
}

export function resetDeadSources(anilistId, ep, dub) {
  const prefix = `|${anilistId}|${ep}|${dub ? "dub" : "sub"}`;
  for (const key of Array.from(deadSources)) {
    if (key.endsWith(prefix)) deadSources.delete(key);
  }
}

/* ------------------------------------------------------------------ */
/* Stream URL validation                                               */
/*                                                                     */
/* A "valid" stream URL must be a real, embeddable HTTP(S) resource —  */
/* not empty, not "null", not javascript: or other dangerous schemes.  */
/* ------------------------------------------------------------------ */
export function isValidStreamUrl(url) {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length < 8) return false;
  if (/^(javascript|data|vbscript|file|about):/i.test(trimmed)) return false;
  try {
    const u = new URL(trimmed);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch (e) {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* HTTP helper                                                         */
/* ------------------------------------------------------------------ */
async function getJSON(path, { timeout = 45000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    let r;
    try {
      r = await fetch(`${ANIVEXA_BASE}${path}`, {
        signal: ctrl.signal,
        headers: { Accept: "application/json" },
      });
    } catch (err) {
      // network error / CORS failure / aborted timeout
      const e = new AnivexaError(
        err && err.name === "AbortError" ? "Anivexa timeout" : "Anivexa network error",
        0,
      );
      throw e;
    }
    if (!r.ok) {
      // 404 / 410 / 429 / 5xx — all treated as provider failures.
      throw new AnivexaError(`Anivexa ${r.status}`, r.status);
    }
    let j;
    try {
      j = await r.json();
    } catch (err) {
      throw new AnivexaError("Anivexa malformed response", r.status);
    }
    if (!j || typeof j !== "object") throw new AnivexaError("Anivexa empty response", r.status);
    return j;
  } finally {
    clearTimeout(t);
  }
}

/* ── Episode catalogue ────────────────────────────────────────────────
   Returns:
   {
     providers: [{ key, sub:[epNumbers], dub:[epNumbers], subMax, dubMax }],
     subMax, dubMax, hasSub, hasDub
   }
   Episode counts come purely from the API response — nothing is hard-coded,
   so 12-episode shows and 1000+ episode shows (One Piece) both work.        */
export async function fetchAnivexaCatalog(anilistId, opts = {}) {
  const data = await getJSON(`/episodes/${anilistId}`, opts);
  const providers = [];
  const blockedProviders = new Set(["animegg"]);

  for (const [key, val] of Object.entries(data)) {
    if (blockedProviders.has(String(key).toLowerCase())) continue;
    if (key === "mappings" || key === "page" || key === "type") continue;
    if (!val || typeof val !== "object" || val.error) continue;
    const eps = val.episodes;
    if (!eps || typeof eps !== "object") continue;

    const nums = (list) =>
      Array.isArray(list)
        ? list
            .map((e) => Number(e?.number))
            .filter((n) => Number.isFinite(n) && n > 0)
            .sort((a, b) => a - b)
        : [];

    const sub = nums(eps.sub);
    const dub = nums(eps.dub);
    if (!sub.length && !dub.length) continue;

    providers.push({
      key,
      sub,
      dub,
      subSet: new Set(sub),
      dubSet: new Set(dub),
      subMax: sub.length ? sub[sub.length - 1] : 0,
      dubMax: dub.length ? dub[dub.length - 1] : 0,
    });
  }

  /* Best coverage first — the provider with the most episodes is tried first. */
  providers.sort((a, b) => Math.max(b.subMax, b.dubMax) - Math.max(a.subMax, a.dubMax));

  const subMax = providers.reduce((m, p) => Math.max(m, p.subMax), 0);
  const dubMax = providers.reduce((m, p) => Math.max(m, p.dubMax), 0);

  return {
    providers,
    subMax,
    dubMax,
    hasSub: subMax > 0,
    hasDub: dubMax > 0,
    title: data?.mappings?.title || null,
  };
}

/* Providers that genuinely carry the requested episode in the requested audio. */
export function providersFor(catalog, epNumber, dub) {
  if (!catalog) return [];
  const n = Number(epNumber);
  return catalog.providers.filter((p) => (dub ? p.dubSet.has(n) : p.subSet.has(n)));
}

/* ── Stream resolution ──────────────────────────────────────────────── */
function streamQualityRank(quality) {
  const match = String(quality || "").match(/\b(\d{3,4})p?\b/i);
  return match ? Number(match[1]) : 0;
}

function normaliseStreamPayload(json, dub) {
  /* Both response shapes seen in the live API are supported. Only inspect
     the requested audio bucket so a SUB response can never satisfy DUB. */
  const buckets = [];
  // The API documents the unwrapped {streams:[]} shape as audio-specific
  // because the request path already contains /sub or /dub.
  if (Array.isArray(json.streams)) buckets.push(json);
  for (const k of dub ? ["sdub", "dub"] : ["ssub", "sub"]) {
    if (json[k] && Array.isArray(json[k].streams)) buckets.push(json[k]);
  }
  const streams = [];
  const subtitles = [];
  for (const b of buckets) {
    for (const s of b.streams) {
      if (!s || !isValidStreamUrl(s.url)) continue;
      streams.push({
        url: s.url,
        embed: s.type === "embed" ? s.url : s.embed || null,
        type: s.type || null,
        server: s.server || null,
        quality: s.quality || null,
        qualityRank: streamQualityRank(s.quality),
        priority: Number(s.priority) || 0,
      });
    }
    for (const t of b.subtitles || []) {
      if (t && t.file) {
        subtitles.push({
          file: t.file,
          label: t.label || t.language || "Subtitle",
          language: t.language || null,
          default: !!t.default,
        });
      }
    }
  }
  /* Prefer the highest declared resolution, then the provider's priority.
     This keeps the clean Anivexa-backed Anixo player HD-first without
     inventing a quality URL that the provider may not support. */
  streams.sort((a, b) => b.qualityRank - a.qualityRank || b.priority - a.priority);
  return { streams, subtitles };
}

/* Resolves one provider/episode/audio combination.
   Returns { embedUrl, hls, subtitles, server } or null when nothing playable. */
export async function fetchAnivexaStream(provider, anilistId, epNumber, dub, opts = {}) {
  const audio = dub ? "dub" : "sub";
  const json = await getJSON(
    `/watch/${provider}/${anilistId}/${audio}/${provider}-${epNumber}`,
    opts,
  );
  const { streams, subtitles } = normaliseStreamPayload(json, dub);
  if (!streams.length) return null;

  /* The existing AnimeVault player is an iframe embed player, so an embeddable
     stream is preferred. HLS/mp4 URLs are still returned for reference. */
  const embed = streams.find((s) => s.embed && isValidStreamUrl(s.embed));
  const hls = streams.find((s) => s.type === "hls" || /\.m3u8(\?|$)/i.test(s.url));
  const direct = streams.find((s) => s.type === "mp4" || /\.mp4(\?|$)/i.test(s.url));

  // The API may return an HLS source alongside an embed. HLS is only useful
  // when the existing player can consume it directly; otherwise use the
  // provider's explicitly returned embed URL. Never invent a player route.
  if (!embed) return null;

  return {
    embedUrl: embed.embed,
    server: embed.server || provider,
    hls: hls ? hls.url : null,
    direct: direct ? direct.url : null,
    subtitles,
  };
}

/* Walk every genuine provider for the requested audio until one yields a
   playable, validated embed. Never falls back from DUB to SUB.

   Returns:
   {
     embedUrl, server, provider, subtitles,
     tried: [{ provider, status, error }]   // every provider that failed
   }
   or null when no provider yielded a playable source.                    */
export async function resolveAnivexaEpisode(catalog, anilistId, epNumber, dub, opts = {}) {
  const candidates = providersFor(catalog, epNumber, dub);
  const tried = [];

  for (const p of candidates) {
    /* Skip sources already proven dead this session — never re-request the
       same dead URL (404 / 410 / 502 / CORS / timeout / empty response). */
    if (isDeadSource(p.key, anilistId, epNumber, dub)) {
      tried.push({ provider: p.key, status: "dead", error: "marked unavailable this session" });
      continue;
    }
    try {
      const res = await fetchAnivexaStream(p.key, anilistId, epNumber, dub, opts);
      if (res) {
        return { ...res, provider: p.key, tried };
      }
      /* Empty / no-playable-stream response — treat as a failure for this
         episode and move to the next provider. */
      markDeadSource(p.key, anilistId, epNumber, dub);
      tried.push({ provider: p.key, status: "empty", error: "no playable stream" });
    } catch (err) {
      const status = err && err.status ? err.status : 0;
      /* 404 / 410 / 5xx and network/timeout failures mean this exact source
         is unusable right now — don't hammer it again this session. */
      if (status === 404 || status === 410 || status >= 500 || status === 429 || status === 0) {
        markDeadSource(p.key, anilistId, epNumber, dub);
      }
      tried.push({
        provider: p.key,
        status: status || "network",
        error: String(err && err.message ? err.message : err),
      });
    }
  }
  return null;
}
