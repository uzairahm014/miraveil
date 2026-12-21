import { mangaDexRequest } from "./mangaServer";

const ANILIST_URL = "https://graphql.anilist.co";
const MANGADEX_URL = "https://api.mangadex.org";
const CACHE_TTL = 5 * 60 * 1000;

const memoryCache = new Map();

export const MANGA_LANGUAGES = [
  ["en", "English"],
  ["ja", "Japanese"],
  ["ko", "Korean"],
  ["zh", "Chinese"],
  ["es", "Spanish"],
  ["fr", "French"],
  ["de", "German"],
  ["it", "Italian"],
  ["pt-BR", "Brazilian Portuguese"],
  ["ru", "Russian"],
  ["uk", "Ukrainian"],
  ["pl", "Polish"],
  ["id", "Indonesian"],
  ["vi", "Vietnamese"],
  ["th", "Thai"],
  ["ar", "Arabic"],
  ["tr", "Turkish"],
  ["hi", "Hindi"],
];

export const MANGA_GENRES = [
  "Action",
  "Adventure",
  "Comedy",
  "Drama",
  "Romance",
  "Fantasy",
  "Dark Fantasy",
  "Horror",
  "Mystery",
  "Thriller",
  "Psychological",
  "Sci-Fi",
  "Mecha",
  "Sports",
  "School",
  "Slice of Life",
  "Supernatural",
  "Historical",
  "Martial Arts",
  "Isekai",
  "Reincarnation",
  "Time Travel",
  "Survival",
  "Music",
  "Cooking",
  "Medical",
  "Crime",
  "Superhero",
];

function cacheKey(prefix, value) {
  return `${prefix}:${JSON.stringify(value)}`;
}

function getCached(key) {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  return Date.now() - entry.createdAt < CACHE_TTL ? entry.data : null;
}

function setCached(key, data) {
  memoryCache.set(key, { createdAt: Date.now(), data });
  return data;
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { Accept: "application/json", ...(options.headers || {}) },
  });
  if (!response.ok) {
    throw new Error(
      `${url.includes("anilist") ? "AniList" : "MangaDex"} returned HTTP ${response.status}.`,
    );
  }
  return response.json();
}

async function anilistRequest(query, variables = {}, signal) {
  const key = cacheKey("anilist", { query, variables });
  const cached = getCached(key);
  if (cached) return cached;
  const payload = await requestJson(ANILIST_URL, {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (payload.errors?.length) throw new Error(payload.errors[0].message || "AniList query failed.");
  return setCached(key, payload.data);
}

const LIST_FIELDS = `
  id
  title { romaji english native userPreferred }
  synonyms
  description(asHtml: false)
  coverImage { extraLarge large medium color }
  bannerImage
  genres
  tags { name rank }
  status
  format
  countryOfOrigin
  source
  startDate { year month day }
  endDate { year month day }
  chapters
  volumes
  averageScore
  meanScore
  popularity
  favourites
  isAdult
  updatedAt
`;

function normalizeDate(date) {
  if (!date?.year) return "";
  return [date.year, date.month, date.day].filter(Boolean).join("-");
}

function normalizeAniList(item) {
  return {
    id: String(item.id),
    provider: "anilist",
    providerId: String(item.id),
    providerUrl: `https://anilist.co/manga/${item.id}`,
    title:
      item.title?.userPreferred ||
      item.title?.english ||
      item.title?.romaji ||
      item.title?.native ||
      "Untitled manga",
    titleEnglish: item.title?.english || "",
    titleRomaji: item.title?.romaji || "",
    titleNative: item.title?.native || "",
    alternateTitles: Array.from(
      new Set(
        [
          ...(item.synonyms || []),
          item.title?.romaji,
          item.title?.english,
          item.title?.native,
        ].filter(Boolean),
      ),
    ),
    description: String(item.description || "").replace(/<[^>]*>/g, ""),
    cover: item.coverImage?.extraLarge || item.coverImage?.large || item.coverImage?.medium || "",
    banner: item.bannerImage || "",
    coverColor: item.coverImage?.color || "",
    genres: item.genres || [],
    tags: (item.tags || []).sort((a, b) => (b.rank || 0) - (a.rank || 0)).map((tag) => tag.name),
    status: item.status || "UNKNOWN",
    format: item.format || "MANGA",
    countryOfOrigin: item.countryOfOrigin || "",
    sourceType: item.source || "",
    startDate: normalizeDate(item.startDate),
    endDate: normalizeDate(item.endDate),
    chapters: item.chapters || null,
    volumes: item.volumes || null,
    rating: item.averageScore || item.meanScore || null,
    popularity: item.popularity || 0,
    saves: item.favourites || 0,
    updatedAt: item.updatedAt ? item.updatedAt * 1000 : null,
  };
}

const SEARCH_QUERY = `
  query ($page: Int, $perPage: Int, $search: String, $sort: [MediaSort], $genre: String, $status: MediaStatus, $countryOfOrigin: CountryCode, $format: MediaFormat) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { currentPage lastPage hasNextPage total }
      media(type: MANGA, search: $search, sort: $sort, genre: $genre, status: $status, countryOfOrigin: $countryOfOrigin, format: $format) {
        ${LIST_FIELDS}
      }
    }
  }
`;

export async function searchManga({
  query = "",
  page = 1,
  perPage = 18,
  sort = "POPULARITY_DESC",
  genre = "",
  status = "",
  countryOfOrigin = "",
  format = "",
} = {}) {
  const data = await anilistRequest(SEARCH_QUERY, {
    page,
    perPage,
    search: query.trim() || undefined,
    sort: [sort],
    genre: genre || undefined,
    status: status || undefined,
    countryOfOrigin: countryOfOrigin || undefined,
    format: format || undefined,
  });
  return {
    pageInfo: data.Page.pageInfo,
    items: (data.Page.media || []).map(normalizeAniList),
  };
}

const DETAIL_QUERY = `
  query ($id: Int) {
    Media(id: $id, type: MANGA) {
      ${LIST_FIELDS}
      staff(perPage: 20) { edges { role node { id name { full native alternative } image { large } } } }
      characters(perPage: 16) { edges { role node { id name { full native alternative } image { large } } } }
      relations { edges { relationType node { id type title { userPreferred romaji english native } coverImage { large medium } } } }
    }
  }
`;

export async function getManga(id) {
  const data = await anilistRequest(DETAIL_QUERY, { id: Number(id) });
  const item = normalizeAniList(data.Media);
  item.staff = (data.Media.staff?.edges || []).map((edge) => ({ role: edge.role, ...edge.node }));
  item.characters = (data.Media.characters?.edges || []).map((edge) => ({
    role: edge.role,
    ...edge.node,
  }));
  item.relations = (data.Media.relations?.edges || [])
    .filter((edge) => edge.node?.type === "MANGA")
    .map((edge) => ({ relation: edge.relationType, ...normalizeAniList(edge.node) }));
  item.relatedAnime = (data.Media.relations?.edges || [])
    .filter((edge) => edge.node?.type === "ANIME")
    .map((edge) => ({
      relation: edge.relationType,
      id: String(edge.node.id),
      title: edge.node.title?.userPreferred || edge.node.title?.romaji || "Anime",
      cover: edge.node.coverImage?.large || edge.node.coverImage?.medium || "",
      providerUrl: `https://anilist.co/anime/${edge.node.id}`,
    }));
  return item;
}

function normalizeMangaDex(item) {
  const attributes = item.attributes || {};
  const title =
    attributes.title?.en || Object.values(attributes.title || {})[0] || "MangaDex title";
  const altTitles = (attributes.altTitles || []).flatMap((entry) => Object.values(entry));
  const coverRelationship = (item.relationships || []).find((entry) => entry.type === "cover_art");
  return {
    id: item.id,
    provider: "mangadex",
    providerId: item.id,
    title,
    // Every spelling MangaDex knows, used for exact-match ranking. A lot of
    // Japanese series only have a romanised title, so the English key is often
    // absent entirely.
    titleKeys: Array.from(new Set([title, ...altTitles].filter(Boolean))),
    alternateTitles: Array.from(new Set([title, ...altTitles])),
    description: attributes.description?.en || Object.values(attributes.description || {})[0] || "",
    status: attributes.status || "unknown",
    year: attributes.year || null,
    contentRating: attributes.contentRating || "unknown",
    originalLanguage: attributes.originalLanguage || "",
    lastVolume: attributes.lastVolume || null,
    lastChapter: attributes.lastChapter || null,
    cover: coverRelationship?.attributes?.fileName
      ? `https://uploads.mangadex.org/covers/${item.id}/${coverRelationship.attributes.fileName}.256.jpg`
      : "",
    providerUrl: `https://mangadex.org/title/${item.id}`,
  };
}

async function requestMangaDexPath(path) {
  return mangaDexRequest({ data: { path } });
}

/**
 * Content ratings we are willing to return.
 *
 * MangaDex tags a lot of mainstream shonen as "erotica" purely for violence and
 * gore — Berserk, and plenty of others, simply do not exist in the "safe" and
 * "suggestive" buckets. We search the clean ratings first and only widen to
 * "erotica" when the clean search yields nothing readable, so browsing stays
 * tame but no main series disappears. "pornographic" is never requested.
 */
const DEFAULT_RATINGS = ["safe", "suggestive"];
const FALLBACK_RATINGS = ["safe", "suggestive", "erotica"];

/**
 * MangaDex title search, ranked so the main series comes first.
 *
 * Three things this deliberately does NOT do any more:
 *
 * 1. It does not send `availableTranslatedLanguage[]`. MangaDex hosts no
 *    Japanese "translation", so asking for `ja` returns zero titles — which is
 *    why Japanese selection used to look like every manga was empty.
 * 2. It does not trust the API's relevance order. MangaDex ranks spin-offs and
 *    doujinshi above the main series ("One Piece" returns "One Piece Academy"
 *    first), and a spin-off has no chapters, so the reader showed an empty
 *    list for most titles.
 * 3. It does not build repeated query keys with `new URLSearchParams({...})`.
 *    That constructor takes a plain object, and a plain object cannot hold two
 *    `"contentRating[]"` keys — the second one silently overwrote the first, so
 *    the request went out as `contentRating[]=suggestive` with no `safe` and no
 *    `includes[]=cover_art`. That one line hid Tokyo Ghoul, Fruits Basket,
 *    Solo Leveling, Berserk and every other series MangaDex rates "safe", and
 *    it also silently blanked the covers.
 *
 * Instead we widen the pool and rank it ourselves: exact title match, then a
 * title prefix, then the longest-running series.
 *
 * @param language accepted for call-site compatibility and deliberately unused
 */
export async function searchMangaDex(
  title,
  { language = "en", signal, ratings = DEFAULT_RATINGS } = {},
) {
  const clean = String(title || "").trim();
  if (!clean) return [];
  const key = cacheKey("mangadex-search", { clean, ratings });
  const cached = getCached(key);
  if (cached) return cached;

  const params = new URLSearchParams({ title: clean, limit: "100" });
  // Repeated keys MUST be appended one at a time — see note 3 above.
  for (const rating of ratings) params.append("contentRating[]", rating);
  params.append("includes[]", "cover_art");
  const payload = await requestMangaDexPath(`/manga?${params}`);
  const matches = (payload.data || []).map(normalizeMangaDex);
  const cleanLower = clean.toLowerCase();

  const score = (item) => {
    const keys = (item.titleKeys || [item.title]).map((k) => String(k).toLowerCase());
    if (keys.some((k) => k === cleanLower)) return 0;
    if (keys.some((k) => k.startsWith(cleanLower))) return 1;
    if (keys.some((k) => cleanLower.startsWith(k) && k.length > 3)) return 2;
    return 3;
  };
  const running = (item) => (item.status === "ongoing" ? 1 : 0);

  matches.sort((a, b) => {
    const byScore = score(a) - score(b);
    if (byScore !== 0) return byScore;
    const byRunning = running(b) - running(a);
    if (byRunning !== 0) return byRunning;
    return (b.year || 0) - (a.year || 0);
  });

  return setCached(key, matches);
}

const SPINOFF_RE = /\b(doujinshi|anthology|parody|4-?koma|spin-?off|academy|party|gakuen|chibi|junior high)\b/i;

function normalizeTitleKey(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[\u2018\u2019'`]/g, "")
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]+/g, " ")
    .trim();
}

function stripEditionTag(value) {
  return normalizeTitleKey(String(value || "").replace(/\([^)]*\)/g, " "));
}

/**
 * Title-match tier against one or more query titles:
 *   0 = exact title match (main series)
 *   1 = exact base title + edition tag, e.g. "One Piece (Official Colored)"
 *   2 = prefix match
 *   3 = contains / reverse-prefix match
 *   4 = unrelated
 */
function titleTierMulti(item, queryKeys) {
  const keys = (item.titleKeys || [item.title]).map(normalizeTitleKey).filter(Boolean);
  const baseKeys = (item.titleKeys || [item.title]).map(stripEditionTag).filter(Boolean);
  if (keys.some((k) => queryKeys.includes(k))) return 0;
  if (baseKeys.some((k) => k && queryKeys.includes(k))) return 1;
  if (keys.some((k) => queryKeys.some((q) => q.length >= 3 && k.startsWith(q)))) return 2;
  if (keys.some((k) => queryKeys.some((q) => (k.length >= 4 && q.startsWith(k)) || (q.length >= 4 && k.includes(q))))) return 3;
  return 4;
}

function isSpinoff(item, queryKeys) {
  const title = String(item?.title || "");
  if (!SPINOFF_RE.test(title)) return false;
  return !queryKeys.some((q) => SPINOFF_RE.test(q));
}

/**
 * Exact hosted-chapter count for one language (`includeExternalUrl=0` and
 * `includeEmptyPages=0`), so external VIZ/MANGA Plus stubs never mask real
 * readable MangaDex editions.
 */
export async function mangaDexLanguageTotal(
  mangaDexId,
  language,
  { hostedOnly = true } = {},
) {
  if (!mangaDexId || !language) return 0;
  const key = cacheKey("mangadex-lang-total", { mangaDexId, language, hostedOnly });
  const cached = getCached(key);
  if (cached !== null) return cached;
  const params = new URLSearchParams({ limit: "1", manga: mangaDexId });
  if (hostedOnly) {
    params.append("includeExternalUrl", "0");
    params.append("includeEmptyPages", "0");
  }
  params.append("translatedLanguage[]", language);
  const payload = await requestMangaDexPath(`/chapter?${params}`);
  return setCached(key, payload.total || 0);
}

/**
 * One request, no language filter: what HOSTED languages does this title actually
 * have, and how many of each?
 */
export async function mangaDexLanguageMix(mangaDexId, { hostedOnly = true } = {}) {
  if (!mangaDexId) return { total: 0, counts: {}, best: "", bestCount: 0 };
  const key = cacheKey("mangadex-mix", { mangaDexId, hostedOnly });
  const cached = getCached(key);
  if (cached) return cached;
  const params = new URLSearchParams({
    limit: "100",
    manga: mangaDexId,
    "order[chapter]": "desc",
    "includes[]": "scanlation_group",
  });
  if (hostedOnly) {
    params.append("includeExternalUrl", "0");
    params.append("includeEmptyPages", "0");
  }
  const payload = await requestMangaDexPath(`/chapter?${params}`);
  const counts = {};
  for (const item of payload.data || []) {
    const lang = item.attributes?.translatedLanguage;
    if (lang) counts[lang] = (counts[lang] || 0) + 1;
  }
  const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const result = {
    total: payload.total || 0,
    counts,
    best: ranked[0]?.[0] || "",
    bestCount: ranked[0]?.[1] || 0,
  };
  return setCached(key, result);
}

/** Content rating filter sets, exported so the UI can explain what it searched. */
export const MANGADEX_RATINGS = { primary: DEFAULT_RATINGS, fallback: FALLBACK_RATINGS };

async function pickReadableCandidate(candidates, queryTitles, language, maxCandidates) {
  if (!candidates.length) return null;
  const queryKeys = Array.from(new Set(queryTitles.map(normalizeTitleKey).filter(Boolean)));
  if (!queryKeys.length) return null;

  // Dedupe + order by (spinoff penalty, title tier, ongoing, older main series).
  const scored = candidates
    .map((c) => ({
      candidate: c,
      spin: isSpinoff(c, queryKeys) ? 1 : 0,
      tier: titleTierMulti(c, queryKeys),
    }))
    .filter((entry) => entry.tier <= 3);

  scored.sort((a, b) => {
    if (a.spin !== b.spin) return a.spin - b.spin;
    if (a.tier !== b.tier) return a.tier - b.tier;
    const runDiff =
      (b.candidate.status === "ongoing" ? 1 : 0) - (a.candidate.status === "ongoing" ? 1 : 0);
    if (runDiff !== 0) return runDiff;
    return (a.candidate.year || 9999) - (b.candidate.year || 9999);
  });

  // Probe the best exact + edition-tagged matches together (tiers 0 & 1) so
  // "One Piece (Official Colored)" (763 hosted chapters) beats an external-only
  // stub entry for "One Piece" (0 hosted chapters).
  const groups = [
    scored.filter((e) => e.spin === 0 && e.tier <= 1).slice(0, maxCandidates),
    scored.filter((e) => e.spin === 0 && e.tier === 2).slice(0, maxCandidates),
    scored.filter((e) => e.spin === 0 && e.tier === 3).slice(0, 4),
    scored.filter((e) => e.spin === 1 && e.tier <= 2).slice(0, 3),
  ];

  for (const group of groups) {
    if (!group.length) continue;
    const probed = await Promise.all(
      group.map(async ({ candidate, tier }) => {
        try {
          const [mix, requested] = await Promise.all([
            mangaDexLanguageMix(candidate.id, { hostedOnly: true }),
            language
              ? mangaDexLanguageTotal(candidate.id, language, { hostedOnly: true })
              : Promise.resolve(0),
          ]);
          return { source: candidate, tier, mix, requested };
        } catch {
          return null;
        }
      }),
    );
    const alive = probed.filter((entry) => entry && entry.mix.total > 0);
    if (!alive.length) continue;

    // Prefer entries with real hosted chapters in the requested language.
    const inLanguage = alive
      .filter((entry) => entry.requested > 0)
      .sort(
        (a, b) =>
          b.requested - a.requested ||
          a.tier - b.tier ||
          b.mix.total - a.mix.total,
      );

    if (inLanguage.length) {
      const winner = inLanguage[0];
      return {
        source: winner.source,
        language,
        fellBack: false,
        chapterCount: winner.requested,
        total: winner.mix.total,
        counts: winner.mix.counts,
        alternates: alive
          .sort((a, b) => b.requested - a.requested || b.mix.total - a.mix.total)
          .map((e) => ({
            id: e.source.id,
            title: e.source.title,
            language: e.requested > 0 ? language : e.mix.best,
            chapterCount: e.requested > 0 ? e.requested : e.mix.bestCount,
            total: e.mix.total,
          })),
      };
    }

    // No hosted chapters in requested language — fall back to richest hosted language.
    const sorted = alive.sort((a, b) => b.mix.total - a.mix.total || a.tier - b.tier);
    const richest = sorted[0];
    return {
      source: richest.source,
      language: richest.mix.best,
      fellBack: Boolean(language),
      chapterCount: richest.mix.bestCount,
      total: richest.mix.total,
      counts: richest.mix.counts,
      alternates: sorted.map((e) => ({
        id: e.source.id,
        title: e.source.title,
        language: e.mix.best,
        chapterCount: e.mix.bestCount,
        total: e.mix.total,
      })),
    };
  }

  return null;
}

/**
 * Pick the MangaDex entry that can actually be READ (hosted page files, not
 * external stubs) across one or more candidate titles (English, Romaji,
 * synonyms). Returns `alternates` so the user can switch editions (e.g. B&W vs
 * Official Colored).
 */
export async function resolveReadableManga(
  titleOrTitles,
  { language = "en", signal, maxCandidates = 8 } = {},
) {
  const list = Array.isArray(titleOrTitles) ? titleOrTitles : [titleOrTitles];
  const uniqueTitles = Array.from(
    new Set(list.map((t) => String(t || "").trim()).filter(Boolean)),
  ).slice(0, 3);
  if (!uniqueTitles.length) return null;

  const searches = await Promise.all(
    uniqueTitles.map((t) =>
      searchMangaDex(t, { signal, ratings: FALLBACK_RATINGS }).catch(() => []),
    ),
  );
  const seen = new Set();
  const pool = searches.flat().filter((candidate) => {
    if (!candidate?.id || seen.has(candidate.id)) return false;
    seen.add(candidate.id);
    return true;
  });
  return pickReadableCandidate(pool, uniqueTitles, language, maxCandidates);
}

export async function getMangaDexChapters(
  mangaDexId,
  {
    language = "en",
    offset = 0,
    limit = 100,
    order = "desc",
    hostedOnly = true,
    signal,
  } = {},
) {
  if (!mangaDexId) return { items: [], total: 0, hasNextPage: false };
  const safeOrder = order === "asc" ? "asc" : "desc";
  const key = cacheKey("mangadex-chapters", {
    mangaDexId,
    language,
    offset,
    limit,
    order: safeOrder,
    hostedOnly,
  });
  const cached = getCached(key);
  if (cached) return cached;
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
    "order[chapter]": safeOrder,
    "includes[]": "scanlation_group",
    // MangaDex validates "manga" as a single string while language filters stay arrays.
    manga: mangaDexId,
  });
  if (hostedOnly) {
    params.append("includeExternalUrl", "0");
    params.append("includeEmptyPages", "0");
  }
  if (language) params.append("translatedLanguage[]", language);
  const payload = await requestMangaDexPath(`/chapter?${params}`);
  const result = {
    items: (payload.data || []).map((item) => ({
      id: item.id,
      provider: "mangadex",
      providerId: item.id,
      chapter: item.attributes?.chapter || "0",
      title: item.attributes?.title || "",
      volume: item.attributes?.volume || "",
      language: item.attributes?.translatedLanguage || language,
      publishedAt: item.attributes?.publishAt || "",
      readableAt: item.attributes?.readableAt || "",
      pages: item.attributes?.pages || null,
      externalUrl: item.attributes?.externalUrl || `https://mangadex.org/chapter/${item.id}`,
      isExternal: Boolean(item.attributes?.externalUrl),
      group:
        (item.relationships || []).find((entry) => entry.type === "scanlation_group")?.attributes
          ?.name || "Community source",
    })),
    total: payload.total || 0,
    hasNextPage: offset + (payload.data || []).length < (payload.total || 0),
  };
  return setCached(key, result);
}

export async function getMangaDexPages(chapterId, { dataSaver = false, signal } = {}) {
  if (!chapterId) throw new Error("Chapter source is missing.");
  const key = cacheKey("mangadex-pages", { chapterId, dataSaver });
  const cached = getCached(key);
  if (cached) return cached;

  // MangaDex serves `/at-home/server` at 40 requests per minute and answers
  // with HTTP 200 plus `{ result: "error" }` once you cross that line — a shape
  // that is indistinguishable from a dead chapter. One short-delayed retry
  // turns the rate-limit case back into a readable chapter without hammering
  // the endpoint any harder.
  let payload = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 1200));
    payload = await requestMangaDexPath(`/at-home/server/${encodeURIComponent(chapterId)}`);
    if (payload?.baseUrl && payload?.chapter?.hash) break;
  }
  if (!payload?.baseUrl || !payload?.chapter?.hash)
    throw new Error("MangaDex returned no readable page source for this chapter.");
  // Not every chapter is stored with a data-saver rendition; falling back to the
  // full-size files beats showing an empty reader for no gain but bandwidth.
  const files = (dataSaver && payload.chapter.dataSaver?.length
    ? payload.chapter.dataSaver
    : payload.chapter.data) || [];
  const folder = files === payload.chapter.dataSaver ? "data-saver" : "data";
  const pages = files.map(
    (file) => `${payload.baseUrl}/${folder}/${payload.chapter.hash}/${encodeURIComponent(file)}`,
  );
  return setCached(key, { pages, chapter: payload.chapter, provider: "mangadex" });
}

export function getDownloadOptions(provider = "mangadex") {
  if (provider === "animevault") return { downloadable: true, reason: "" };
  return {
    downloadable: false,
    reason: "PROVIDER_DISABLED_DOWNLOAD",
    detail: "This provider exposes reading pages, not an AnimeVault-authorized offline file.",
  };
}

export function providerSummary(provider = "anilist") {
  if (provider === "mangadex")
    return {
      id: provider,
      label: "MangaDex",
      metadata: true,
      pages: true,
      downloads: false,
      url: MANGADEX_URL,
    };
  return {
    id: provider,
    label: "AniList",
    metadata: true,
    pages: false,
    downloads: false,
    url: "https://anilist.co",
  };
}
