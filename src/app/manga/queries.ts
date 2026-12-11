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
  const page = Math.max(1, Math.min(40, Number.parseInt(one(input.page) || "1", 10) || 1));
  return {
    q: one(input.q).slice(0, 80),
    genre: one(input.genre).slice(0, 40),
    status: one(input.status).slice(0, 30),
    sort: SORT_OPTIONS.some((option) => option.value === one(input.sort)) ? one(input.sort) : "popular",
    page,
  };
}

export async function listManga(filters: MangaFilters): Promise<{ items: MangaSummary[]; total: number; pages: number }> {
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

export async function getManga(id: number): Promise<MangaSummary | null> {
  const row = await get("SELECT * FROM manga WHERE id = ?", id);
  return row ? map(row) : null;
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
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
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
