import { all, get, json, type Row } from "./db";
import type { Anime, Manga, StreamingEpisode } from "./types";

export function rowToAnime(row: Row): Anime {
  return {
    id: Number(row.id),
    title: String(row.title),
    title_english: (row.title_english as string) ?? null,
    title_native: (row.title_native as string) ?? null,
    description: (row.description as string) ?? null,
    cover: (row.cover as string) ?? null,
    banner: (row.banner as string) ?? null,
    colour: (row.colour as string) ?? null,
    genres: json<string[]>(row.genres, []),
    score: row.score === null ? null : Number(row.score),
    popularity: row.popularity === null ? null : Number(row.popularity),
    season: (row.season as string) ?? null,
    year: row.year === null ? null : Number(row.year),
    status: (row.status as string) ?? null,
    format: (row.format as string) ?? null,
    episodes: row.episodes === null ? null : Number(row.episodes),
    duration: row.duration === null ? null : Number(row.duration),
    studio: (row.studio as string) ?? null,
    site_url: (row.site_url as string) ?? null,
    streaming: json<StreamingEpisode[]>(row.streaming, []),
    origin: (row.origin as Anime["origin"]) ?? "anilist",
    published: Number(row.published ?? 1) === 1,
  };
}

export function rowToManga(row: Row): Manga {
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
  };
}

export async function getAnimeById(id: number): Promise<Anime | null> {
  const row = await get("SELECT * FROM anime WHERE id = ?", id);
  return row ? rowToAnime(row) : null;
}

export async function getMangaById(id: number): Promise<Manga | null> {
  const row = await get("SELECT * FROM manga WHERE id = ?", id);
  return row ? rowToManga(row) : null;
}

export async function listAnime(limit = 20, where = "", params: unknown[] = []): Promise<Anime[]> {
  const rows = await all(`SELECT * FROM anime ${where} ORDER BY popularity DESC LIMIT ?`, ...params, limit);
  return rows.map(rowToAnime);
}

export async function listManga(limit = 20): Promise<Manga[]> {
  const rows = await all("SELECT * FROM manga ORDER BY popularity DESC LIMIT ?", limit);
  return rows.map(rowToManga);
}

export function episodeCount(anime: Anime): number {
  return anime.streaming.length || anime.episodes || 0;
}

export function titleOf(item: { title: string; title_english?: string | null }): string {
  return item.title_english || item.title;
}

export function stripTags(text: string | null): string {
  return (text ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}
