import { all } from "./db";

export type SeriesEpisode = {
  id: string;
  seasonId: string;
  seasonNumber: number;
  number: number;
  title: string;
  description: string;
  runtime: number;
  subtitleUrl: string | null;
  dubAudioUrl: string | null;
  published: boolean;
  sources: { id: string; kind: "upload" | "url"; url: string; quality: string }[];
};

export async function seriesEpisodes(animeId: number, includeDrafts = false): Promise<SeriesEpisode[]> {
  const episodes = await all<{
    id: string;
    season_id: string;
    season_number: number;
    number: number;
    title: string;
    description: string;
    runtime: number;
    subtitle_url: string | null;
    dub_audio_url: string | null;
    published: number;
  }>(
    `SELECT e.id, e.season_id, s.number AS season_number, e.number, e.title, e.description, e.runtime, e.subtitle_url, e.dub_audio_url, e.published
     FROM series_episodes e JOIN series_seasons s ON s.id = e.season_id
     WHERE e.anime_id = ? ${includeDrafts ? "" : "AND e.published = 1"}
     ORDER BY s.number, e.number`,
    animeId,
  );
  if (!episodes.length) return [];
  const sources = await all<{ id: string; episode_id: string; kind: "upload" | "url"; url: string; quality: string }>(
    `SELECT id, episode_id, kind, url, quality FROM episode_sources
     WHERE episode_id IN (SELECT id FROM series_episodes WHERE anime_id = ?) ORDER BY created_at`,
    animeId,
  );
  const byEpisode = new Map<string, SeriesEpisode["sources"]>();
  for (const source of sources) {
    const list = byEpisode.get(source.episode_id) ?? [];
    list.push({ id: source.id, kind: source.kind, url: source.url, quality: source.quality });
    byEpisode.set(source.episode_id, list);
  }
  return episodes.map((episode) => ({
    id: episode.id,
    seasonId: episode.season_id,
    seasonNumber: Number(episode.season_number),
    number: Number(episode.number),
    title: episode.title,
    description: episode.description,
    runtime: Number(episode.runtime),
    subtitleUrl: episode.subtitle_url ?? null,
    dubAudioUrl: episode.dub_audio_url ?? null,
    published: Number(episode.published) === 1,
    sources: byEpisode.get(episode.id) ?? [],
  }));
}

export type MangaChapter = {
  id: string;
  number: number;
  title: string;
  archiveUrl: string;
  pageCount: number;
  published: boolean;
};

export async function mangaChapters(mangaId: number, includeDrafts = false): Promise<MangaChapter[]> {
  const rows = await all<{
    id: string;
    number: number;
    title: string;
    archive_url: string;
    page_count: number;
    published: number;
  }>(
    `SELECT id, number, title, archive_url, page_count, published FROM manga_chapters
     WHERE manga_id = ? ${includeDrafts ? "" : "AND published = 1"} ORDER BY number`,
    mangaId,
  );
  return rows.map((row) => ({
    id: row.id,
    number: Number(row.number),
    title: row.title,
    archiveUrl: row.archive_url,
    pageCount: Number(row.page_count),
    published: Number(row.published) === 1,
  }));
}
