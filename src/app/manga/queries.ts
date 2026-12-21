import { all, get, json } from "@/lib/db";
import type { MangaSummary } from "@/lib/manga";

export type MangaFilters = {
  q: string;
  genre: string;
  status: string;
  sort: string;
  page: number;
  publicOnly?: boolean;
};

export const PAGE_SIZE = 24;

export const SORT_OPTIONS = [
  { value: "popular", label: "Most popular" },
  { value: "score", label: "Highest rated" },
  { value: "newest", label: "Newest" },
  { value: "chapters", label: "Most chapters" },
  { value: "title", label: "Title A–Z" },
];

type Row = Record<string, unknown>;

type AniListManga = {
  id: number;
  title: { romaji: string; english: string | null };
  description: string | null;
  coverImage: { extraLarge: string | null; large: string | null; color: string | null } | null;
  bannerImage: string | null;
  genres: string[];
  averageScore: number | null;
  popularity: number | null;
  chapters: number | null;
  volumes: number | null;
  status: string | null;
  format: string | null;
  startDate: { year: number | null } | null;
  siteUrl: string | null;
  externalLinks?: { site: string; url: string; type: string | null }[];
};

const OFFICIAL_MANGA_PUBLISHERS = [
  { site: "MANGA Plus", host: "mangaplus.shueisha.co.jp" },
  { site: "MANGA MILLION", host: "mangamillion.shueisha.co.jp" },
  { site: "Shonen Jump", host: "shonenjump.com" },
  { site: "Shonen Jump+", host: "shonenjumpplus.com" },
  { site: "VIZ Media", host: "viz.com" },
  { site: "WEBTOON", host: "webtoons.com" },
  { site: "K MANGA", host: "kmanga.kodansha.com" },
  { site: "Comikey", host: "comikey.com" },
  { site: "BookWalker", host: "bookwalker.jp" },
  { site: "BookWalker", host: "bookwalker.com" },
];

function officialMangaLinks(links: AniListManga["externalLinks"]): { site: string; url: string }[] {
  const output = new Map<string, { site: string; url: string }>();
  for (const link of links ?? []) {
    if (link.type !== "STREAMING") continue;
    try {
      const url = new URL(link.url);
      if (url.protocol !== "https:") continue;
      const hostname = url.hostname.toLowerCase().replace(/^www\./, "");
      const publisher = OFFICIAL_MANGA_PUBLISHERS.find(
        (item) => hostname === item.host || hostname.endsWith(`.${item.host}`),
      );
      if (!publisher) continue;
      const destination = url.toString();
      output.set(`${publisher.site}:${destination}`, { site: publisher.site, url: destination });
    } catch {
      // Ignore malformed links from the upstream metadata response.
    }
  }
  return [...output.values()];
}

const ANILIST_SEARCH = `
query ($page: Int, $perPage: Int, $search: String, $genreIn: [String], $status: MediaStatus, $sort: [MediaSort]) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { total }
    media(type: MANGA, search: $search, genre_in: $genreIn, status: $status, sort: $sort, isAdult: false) {
      id
      title { romaji english }
      description(asHtml: false)
      coverImage { extraLarge large color }
      bannerImage
      genres
      averageScore
      popularity
      chapters
      volumes
      status
      format
      startDate { year }
      siteUrl
    }
  }
}`;
const ANILIST_DETAIL = `
query ($id: Int) {
  Media(id: $id, type: MANGA) {
    id
    title { romaji english }
    description(asHtml: false)
    coverImage { extraLarge large color }
    bannerImage
    genres
    averageScore
    popularity
    chapters
    volumes
    status
    format
    startDate { year }
    siteUrl
    externalLinks { site url type }
  }
}`;

const ANILIST_SORT: Record<string, string> = {
  popular: "POPULARITY_DESC",
  score: "SCORE_DESC",
  newest: "START_DATE_DESC",
  chapters: "CHAPTERS_DESC",
  title: "TITLE_ROMAJI",
};
const SEARCH_CACHE = new Map<string, { expiresAt: number; result: { items: MangaSummary[]; total: number } }>();
const DETAIL_CACHE = new Map<number, { expiresAt: number; result: MangaSummary | null }>();
let GENRE_CACHE: { expiresAt: number; genres: string[] } | null = null;

function mapAniListManga(media: AniListManga): MangaSummary {
  return {
    id: Number(media.id),
    title: media.title.romaji || media.title.english || `Manga ${media.id}`,
    title_english: media.title.english,
    description: (media.description ?? "").replace(/<[^>]+>/g, "").trim(),
    cover: media.coverImage?.extraLarge ?? media.coverImage?.large ?? null,
    banner: media.bannerImage,
    colour: media.coverImage?.color ?? null,
    genres: media.genres ?? [],
    score: media.averageScore,
    popularity: media.popularity,
    chapters: media.chapters,
    volumes: media.volumes,
    status: media.status,
    format: media.format,
    year: media.startDate?.year ?? null,
    site_url: media.siteUrl,
    official_links: officialMangaLinks(media.externalLinks),
    origin: "anilist",
    published: true,
  };
}

async function searchAniList(filters: MangaFilters): Promise<{ items: MangaSummary[]; total: number } | null> {
  const key = JSON.stringify({ q: filters.q.trim(), genre: filters.genre, status: filters.status, sort: filters.sort, page: filters.page });
  const cached = SEARCH_CACHE.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.result;
  try {
    const response = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        query: ANILIST_SEARCH,
        variables: {
          page: filters.page,
          perPage: PAGE_SIZE,
          search: filters.q.trim() || undefined,
          genreIn: filters.genre ? [filters.genre] : undefined,
          status: filters.status || undefined,
          sort: [ANILIST_SORT[filters.sort] ?? ANILIST_SORT.popular],
        },
      }),
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      data?: { Page?: { pageInfo?: { total?: number }; media?: AniListManga[] } };
      errors?: unknown;
    };
    if (payload.errors || !payload.data?.Page) return null;
    const result = {
      items: (payload.data.Page.media ?? []).map(mapAniListManga),
      total: Number(payload.data.Page.pageInfo?.total ?? 0),
    };
    if (SEARCH_CACHE.size >= 250) {
      const oldest = SEARCH_CACHE.keys().next().value;
      if (oldest) SEARCH_CACHE.delete(oldest);
    }
    SEARCH_CACHE.set(key, { expiresAt: Date.now() + 30 * 60 * 1000, result });
    return result;
  } catch {
    return null;
  }
}

async function getAniListManga(id: number): Promise<MangaSummary | null> {
  const cached = DETAIL_CACHE.get(id);
  if (cached && cached.expiresAt > Date.now()) return cached.result;
  try {
    const response = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ query: ANILIST_DETAIL, variables: { id } }),
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { data?: { Media?: AniListManga | null }; errors?: unknown };
    if (payload.errors || !payload.data?.Media) return null;
    const result = mapAniListManga(payload.data.Media);
    if (DETAIL_CACHE.size >= 500) {
      const oldest = DETAIL_CACHE.keys().next().value;
      if (oldest !== undefined) DETAIL_CACHE.delete(oldest);
    }
    DETAIL_CACHE.set(id, { expiresAt: Date.now() + 30 * 60 * 1000, result });
    return result;
  } catch {
    return null;
  }
}

function map(row: Row): MangaSummary {
  return {
    id: Number(row.id),
    title: String(row.title),
    title_english: (row.title_english as string) ?? null,
    description: (row.description as string) ?? null,
    cover: (row.cover as string) ?? null,
    banner: (row.banner as string) ?? null,
    colour: (row.colour as string) ?? null,
    genres: json<string[]>(row.genres, []),
    score: row.score === null ? null : Number(row.score),
    popularity: row.popularity === null ? null : Number(row.popularity),
    chapters: row.chapters === null ? null : Number(row.chapters),
    volumes: row.volumes === null ? null : Number(row.volumes),
    status: (row.status as string) ?? null,
    format: (row.format as string) ?? null,
    year: row.year === null ? null : Number(row.year),
    site_url: (row.site_url as string) ?? null,
    origin: (row.origin as MangaSummary["origin"]) ?? "anilist",
    published: Number(row.published ?? 1) === 1,
  };
}

function orderFor(sort: string): string {
  switch (sort) {
    case "score":
      return "score IS NULL, score DESC, popularity DESC";
    case "newest":
      return "year IS NULL, year DESC, popularity DESC";
    case "chapters":
      return "chapters IS NULL, chapters DESC, popularity DESC";
    case "title":
      return "lower(title) ASC";
    default:
      return "popularity IS NULL, popularity DESC";
  }
}

export function normaliseFilters(input: Record<string, string | string[] | undefined>): MangaFilters {
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
  const page = Math.max(1, Math.min(5000, Number.parseInt(one(input.page) || "1", 10) || 1));
  return {
    q: one(input.q).slice(0, 80),
    genre: one(input.genre).slice(0, 40),
    status: one(input.status).slice(0, 30),
    sort: SORT_OPTIONS.some((option) => option.value === one(input.sort)) ? one(input.sort) : "popular",
    page,
  };
}

async function listStoredManga(filters: MangaFilters): Promise<{ items: MangaSummary[]; total: number; pages: number }> {
  const where: string[] = ["published = 1"];
  if (filters.publicOnly) {
    where.push("origin <> 'admin'");
    where.push("(origin <> 'community' OR cover IS NULL OR cover NOT LIKE '/api/uploads/%')");
  }
  const params: unknown[] = [];

  if (filters.q) {
    where.push("(title ILIKE ? OR title_english ILIKE ?)");
    params.push(`%${filters.q}%`, `%${filters.q}%`);
  }
  if (filters.genre) {
    where.push("genres ILIKE ?");
    params.push(`%"${filters.genre}"%`);
  }
  if (filters.status) {
    where.push("status = ?");
    params.push(filters.status);
  }

  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const totalRow = await get<{ c: number }>(`SELECT COUNT(*) AS c FROM manga ${clause}`, ...params);
  const total = Number(totalRow?.c ?? 0);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(filters.page, pages);
  const rows = await all(
    `SELECT * FROM manga ${clause} ORDER BY ${orderFor(filters.sort)} LIMIT ? OFFSET ?`,
    ...params,
    PAGE_SIZE,
    (page - 1) * PAGE_SIZE,
  );
  return { items: rows.map(map), total, pages };
}

async function listLocalOriginals(filters: MangaFilters, offset: number, limit: number) {
  const where: string[] = ["published = 1", "origin <> 'anilist'"];
  if (filters.publicOnly) {
    where.push("origin <> 'admin'");
    where.push("(origin <> 'community' OR cover IS NULL OR cover NOT LIKE '/api/uploads/%')");
  }
  const params: unknown[] = [];
  if (filters.q) {
    where.push("(title ILIKE ? OR title_english ILIKE ?)");
    params.push(`%${filters.q}%`, `%${filters.q}%`);
  }
  if (filters.genre) {
    where.push("genres ILIKE ?");
    params.push(`%\"${filters.genre}\"%`);
  }
  if (filters.status) {
    where.push("status = ?");
    params.push(filters.status);
  }
  const clause = `WHERE ${where.join(" AND ")}`;
  const totalRow = await get<{ c: number }>(`SELECT COUNT(*) AS c FROM manga ${clause}`, ...params);
  const rows = await all(
    `SELECT * FROM manga ${clause} ORDER BY ${orderFor(filters.sort)} LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  );
  return { items: rows.map(map), total: Number(totalRow?.c ?? 0) };
}

export async function listManga(filters: MangaFilters): Promise<{ items: MangaSummary[]; total: number; pages: number }> {
  const remote = await searchAniList(filters);
  if (!remote) return listStoredManga(filters);

  const localTotal = await listLocalOriginals(filters, 0, 0);
  const total = remote.total + localTotal.total;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const offset = (filters.page - 1) * PAGE_SIZE;
  const items = offset < remote.total ? remote.items : [];
  if (items.length < PAGE_SIZE) {
    const localOffset = offset < remote.total ? 0 : offset - remote.total;
    const local = await listLocalOriginals(filters, localOffset, PAGE_SIZE - items.length);
    items.push(...local.items);
  }
  return { items, total, pages };
}

export async function getManga(id: number): Promise<MangaSummary | null> {
  const row = await get<Row>("SELECT * FROM manga WHERE id = ?", id);
  if (!row) return getAniListManga(id);
  const stored = map(row);
  if (stored.origin !== "anilist") return stored;
  const remote = await getAniListManga(id);
  return remote ? { ...stored, official_links: remote.official_links ?? [] } : stored;
}

export async function getGenres(publicOnly = false): Promise<{ name: string; count: number }[]> {
  const rows = await all<{ genres: string }>(
    `SELECT genres FROM manga WHERE published = 1${publicOnly ? " AND origin <> 'admin' AND (origin <> 'community' OR cover IS NULL OR cover NOT LIKE '/api/uploads/%')" : ""}`,
  );
  const counts = new Map<string, number>();
  for (const row of rows) {
    for (const genre of json<string[]>(row.genres, [])) {
      counts.set(genre, (counts.get(genre) ?? 0) + 1);
    }
  }
  const local = [...counts.entries()]
    .map(([name, count]) => ({ name, count }));
  let remote: string[] = [];
  if (GENRE_CACHE && GENRE_CACHE.expiresAt > Date.now()) {
    remote = GENRE_CACHE.genres;
  } else {
    try {
      const response = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ query: "query { GenreCollection }" }),
        next: { revalidate: 86400 },
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        const payload = (await response.json()) as { data?: { GenreCollection?: string[] }; errors?: unknown };
        if (!payload.errors && Array.isArray(payload.data?.GenreCollection)) {
          remote = payload.data.GenreCollection;
          GENRE_CACHE = { expiresAt: Date.now() + 24 * 60 * 60 * 1000, genres: remote };
        }
      }
    } catch {
      /* The stored catalogue still supplies genre choices when AniList is offline. */
    }
  }
  const merged = new Map(local.map((item) => [item.name, item]));
  for (const name of remote) if (!merged.has(name)) merged.set(name, { name, count: 0 });
  return [...merged.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export async function communityManga(limit = 8, publicOnly = false): Promise<MangaSummary[]> {
  const rows = await all(
    `SELECT * FROM manga WHERE published = 1 AND origin = 'community'${
      publicOnly ? " AND (cover IS NULL OR cover NOT LIKE '/api/uploads/%')" : ""
    } ORDER BY id DESC LIMIT ?`,
    limit,
  );
  return rows.map(map);
}

export async function featuredManga(publicOnly = false): Promise<MangaSummary | null> {
  const row = await get(
    `SELECT * FROM manga WHERE banner IS NOT NULL AND published = 1${publicOnly ? " AND origin <> 'admin' AND (origin <> 'community' OR cover IS NULL OR cover NOT LIKE '/api/uploads/%')" : ""} ORDER BY popularity DESC LIMIT 1`,
  );
  return row ? map(row) : null;
}

export async function catalogueCount(publicOnly = false): Promise<number> {
  return Number(
    (await get<{ c: number }>(
      `SELECT COUNT(*) AS c FROM manga WHERE published = 1${publicOnly ? " AND origin <> 'admin' AND (origin <> 'community' OR cover IS NULL OR cover NOT LIKE '/api/uploads/%')" : ""}`,
    ))?.c ?? 0,
  );
}
