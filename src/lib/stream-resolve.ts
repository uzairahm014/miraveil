/**
 * Server-side stream resolver for the AnimeVault player.
 *
 * The client cannot check third-party embed hosts itself (CORS hides their
 * status and body). This module runs on the server, where it can:
 *
 *   1. read the ani.pm partner catalogue (correct episode count + real
 *      SUB/DUB availability for every episode of a season),
 *   2. ask PlayAPI which of its servers really have this exact episode/audio
 *      right now (its own availability API),
 *   3. verify MegaUp's stream API for this exact episode/audio, and
 *   4. check AniXo / AniEmbed embed pages before handing the URL to the player.
 *
 * The resolver returns an ordered list of playable candidate URLs so the
 * player can move to the next host without the user doing anything.
 */

export type StreamCategory = "sub" | "dub";

export type StreamCandidate = {
  provider: string;
  label: string;
  url: string;
};

export type StreamCatalogue = {
  ok: boolean;
  total: number;
  sub: number[];
  dub: number[];
  title: string | null;
};

export type StreamResolution = {
  ok: boolean;
  candidates: StreamCandidate[];
  catalogue: { ok: boolean; total: number; subMax: number; dubMax: number };
};

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

const CATALOGUE_TTL_MS = 30 * 60 * 1000;
const RESOLVE_TTL_MS = 10 * 60 * 1000;

const catalogueCache = new Map<number, { at: number; data: StreamCatalogue }>();
const resolveCache = new Map<string, { at: number; data: StreamResolution }>();

function timeout(ms: number): AbortSignal {
  return AbortSignal.timeout(ms);
}

/* ── ani.pm catalogue ─────────────────────────────────────────────────── */

export async function fetchAniPmCatalogue(anilistId: number): Promise<StreamCatalogue> {
  const cached = catalogueCache.get(anilistId);
  if (cached && Date.now() - cached.at < CATALOGUE_TTL_MS) return cached.data;

  const empty: StreamCatalogue = { ok: false, total: 0, sub: [], dub: [], title: null };
  try {
    const res = await fetch(`https://ani.pm/api/partner/v1/series/${anilistId}`, {
      headers: { accept: "application/json", "user-agent": UA },
      signal: timeout(12000),
      cache: "no-store",
    });
    if (!res.ok) return empty;
    const json = (await res.json()) as {
      data?: {
        title?: string;
        episodes?: { total?: number; sub?: number; dub?: number };
        episodeList?: { number?: number; available?: { sub?: boolean; dub?: boolean } }[];
      };
    };
    const data = json?.data;
    const list = Array.isArray(data?.episodeList) ? data!.episodeList! : [];
    const sub: number[] = [];
    const dub: number[] = [];
    for (const ep of list) {
      const n = Number(ep?.number);
      if (!Number.isFinite(n) || n <= 0) continue;
      if (ep?.available?.sub) sub.push(n);
      if (ep?.available?.dub) dub.push(n);
    }
    const totals = [Number(data?.episodes?.total) || 0, Number(data?.episodes?.sub) || 0, Number(data?.episodes?.dub) || 0, list.length];
    const total = Math.max(...totals);
    const result: StreamCatalogue = {
      ok: list.length > 0 || total > 0,
      total,
      sub,
      dub,
      title: data?.title ?? null,
    };
    if (result.ok) catalogueCache.set(anilistId, { at: Date.now(), data: result });
    return result;
  } catch {
    return empty;
  }
}

/* ── PlayAPI: real per-server availability ────────────────────────────── */

const PLAYAPI_SERVERS = ["flixcloud", "acdn", "vidstream", "megaplay"] as const;

async function fetchPlayApiCandidates(
  anilistId: number,
  episode: number,
  audio: StreamCategory,
): Promise<StreamCandidate[]> {
  try {
    const res = await fetch(
      `https://anime.playapi.cyou/api/servers-available?id=${anilistId}&ep=${episode}`,
      {
        headers: {
          accept: "application/json",
          "user-agent": UA,
          referer: "https://anime.playapi.cyou/",
        },
        signal: timeout(10000),
        cache: "no-store",
      },
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      success?: boolean;
      servers?: Record<string, { sub?: boolean; dub?: boolean }>;
    };
    if (!json?.success) return [];
    const servers = json.servers || {};
    const listed = PLAYAPI_SERVERS.filter((server) => servers[server]?.[audio]);
    // Some availability replies are stale or rate-limited. If none is listed,
    // still ask every server directly; the stream check below only keeps real hits.
    const usable = listed.length > 0 ? listed : [...PLAYAPI_SERVERS];
    // Confirm each server with PlayAPI's own stream endpoint. A server can be
    // listed as available and still fail; only keep the ones that succeed now.
    const checks = await Promise.all(
      usable.map(async (server) => {
        try {
          const r = await fetch(
            `https://anime.playapi.cyou/api/stream?id=${anilistId}&ep=${episode}&server=${server}&audio=${audio}`,
            {
              headers: {
                accept: "application/json",
                "user-agent": UA,
                referer: "https://anime.playapi.cyou/",
              },
              signal: timeout(8000),
              cache: "no-store",
            },
          );
          if (!r.ok) return null;
          const j = (await r.json()) as { success?: boolean; streamUrl?: string };
          return j?.success && j?.streamUrl ? server : null;
        } catch {
          return null;
        }
      }),
    );
    const out: StreamCandidate[] = [];
    for (const server of PLAYAPI_SERVERS) {
      if (!checks.includes(server)) continue;
      out.push({
        provider: `playapi-${server}`,
        label:
          server === "flixcloud" ? "PLAYAPI HD" : server === "acdn" ? "PLAYAPI ACDN" : `PLAYAPI ${server.toUpperCase()}`,
        url: `https://anime.playapi.cyou/embed?id=${anilistId}&ep=${episode}&server=${server}&audio=${audio}`,
      });
    }
    return out;
  } catch {
    return [];
  }
}

/* ── MegaUp: real stream lookup ───────────────────────────────────────── */

async function fetchMegaUpCandidate(
  anilistId: number,
  episode: number,
  audio: StreamCategory,
): Promise<StreamCandidate | null> {
  try {
    const res = await fetch(
      `https://megaup.buzz/api/stream/resolve/ani/${anilistId}?ep=${episode}&lang=${audio}&server=hd1&type=ani&mode=masked`,
      {
        headers: {
          accept: "application/json",
          "user-agent": UA,
          referer: `https://megaup.buzz/embed/ani/${anilistId}/${episode}/${audio}`,
        },
        signal: timeout(12000),
        cache: "no-store",
      },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { ok?: boolean; sources?: unknown[] };
    if (!json?.ok || !Array.isArray(json.sources) || json.sources.length === 0) return null;
    return {
      provider: "megaup",
      label: "MEGAUP",
      url: `https://megaup.buzz/embed/ani/${anilistId}/${episode}/${audio}`,
    };
  } catch {
    return null;
  }
}

/* ── embed probe ──────────────────────────────────────────────────────── */

type ProbeKind = "anixo" | "aniembed";

async function probeEmbed(url: string, kind: ProbeKind): Promise<boolean> {
  try {
    const parsed = new URL(url);
    const res = await fetch(url, {
      headers: {
        accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
        "user-agent": UA,
        referer: `${parsed.origin}/`,
      },
      redirect: "follow",
      signal: timeout(8000),
      cache: "no-store",
    });
    if (res.status < 200 || res.status >= 400) return false;
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (contentType && !/text\/html|application\/xhtml|text\/plain/.test(contentType)) return false;
    const text = await res.text();
    if (text.length < 400) return false;

    if (kind === "anixo") {
      // AniXo: playable episode -> window.__INITIAL_STREAM__ = {"success":true,...}
      // Missing episode -> window.__INITIAL_STREAM__ = null
      // (Do not fetch streamUrl here: that link is tied to the viewer's IP.)
      return /window\.__INITIAL_STREAM__\s*=\s*\{\s*"success"\s*:\s*true/.test(text);
    }
    if (kind === "aniembed") {
      // aniembed.se answers 200 with a small error shell for a missing episode.
      return res.status === 200 && !/\b404\b/.test(text) && !/No anime found/i.test(text);
    }
    return true;
  } catch {
    return false;
  }
}

/* ── resolver ─────────────────────────────────────────────────────────── */

export async function resolveStream(
  anilistId: number,
  episode: number,
  audio: StreamCategory,
  parentHost: string,
): Promise<StreamResolution> {
  const key = `${anilistId}|${episode}|${audio}|${parentHost}`;
  const cached = resolveCache.get(key);
  if (cached && Date.now() - cached.at < RESOLVE_TTL_MS) return cached.data;

  const anixoBase = `https://anixo.buzz/embed/ani/${anilistId}/${episode}/${audio}`;
  const anixoUrl = parentHost ? `${anixoBase}?parentHost=${encodeURIComponent(parentHost)}` : anixoBase;

  // Run every independent probe together (one slow provider cannot block the rest).
  const [cat, playapi, megaup, anixoOk, aniembedOk] = await Promise.all([
    fetchAniPmCatalogue(anilistId),
    fetchPlayApiCandidates(anilistId, episode, audio),
    fetchMegaUpCandidate(anilistId, episode, audio),
    probeEmbed(anixoUrl, "anixo"),
    probeEmbed(`https://aniembed.se/e/${anilistId}/${episode}?lang=${audio}`, "aniembed"),
  ]);

  const hasOnAniPm = cat.ok && (audio === "dub" ? cat.dub : cat.sub).includes(episode);

  const candidates: StreamCandidate[] = [];

  // 1. PlayAPI — verified per server for this exact episode and audio.
  candidates.push(...playapi);

  // 2. MegaUp — verified by its own stream lookup.
  if (megaup) candidates.push(megaup);

  // 3. AniXo — only when its embed has a live stream right now.
  if (anixoOk) {
    candidates.push({ provider: "anixo", label: "ANIXO", url: anixoUrl });
  }

  // 4. ani.pm — only when the catalogue confirms this audio track exists.
  if (hasOnAniPm) {
    candidates.push({
      provider: "anipm",
      label: "ANI.PM",
      url: `https://ani.pm/embed/ani/${anilistId}/${episode}/${audio}`,
    });
  }

  // 5. AniEmbed — only when the embed page looks healthy.
  if (aniembedOk) {
    candidates.push({
      provider: "aniembed",
      label: "ANIEMBED",
      url: `https://aniembed.se/e/${anilistId}/${episode}?lang=${audio}`,
    });
  }

  // 6. Vidnest — last resort only when nothing else verified (its page often shows blank).
  if (candidates.length === 0) {
    candidates.push({
      provider: "vidnest",
      label: "VIDNEST",
      url: `https://vidnest.fun/anime/${anilistId}/${episode}/${audio}`,
    });
  }

  const result: StreamResolution = {
    ok: candidates.length > 0,
    candidates,
    catalogue: {
      ok: cat.ok,
      total: cat.total,
      subMax: cat.sub.length ? cat.sub[cat.sub.length - 1] : 0,
      dubMax: cat.dub.length ? cat.dub[cat.dub.length - 1] : 0,
    },
  };
  if (candidates.length > 0) resolveCache.set(key, { at: Date.now(), data: result });
  return result;
}
