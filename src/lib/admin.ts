import { unzipSync } from "fflate";
import { all, get, run, uid } from "./db";
import { notifyNewChapter, notifyNewEpisode } from "./notifications";
import { markUploadsShared, readLocalUpload } from "./uploads";

export const ADMIN_ORIGIN = "admin";
export const ADMIN_ID_FLOOR = 900_000_000;

export const SERIES_STATUSES = ["RELEASING", "FINISHED", "HIATUS", "NOT_YET_RELEASED"] as const;
export const MANGA_STATUSES = ["RELEASING", "FINISHED", "HIATUS", "NOT_YET_RELEASED"] as const;

export type SeriesStatus = (typeof SERIES_STATUSES)[number];
export type MangaStatus = (typeof MANGA_STATUSES)[number];

export class AdminError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "AdminError";
    this.status = status;
  }
}

type AnimeRow = {
  id: number;
  title: string;
  title_english: string | null;
  description: string | null;
  cover: string | null;
  genres: string | null;
  status: string | null;
  year: number | null;
  origin: string;
  owner_id: string | null;
  published: number;
  created_at?: string;
};

type MangaRow = {
  id: number;
  title: string;
  description: string | null;
  cover: string | null;
  genres: string | null;
  status: string | null;
  chapters: number | null;
  origin: string;
  owner_id: string | null;
  published: number;
};

export type AdminSeason = {
  id: string;
  number: number;
  title: string | null;
  episodes: AdminEpisode[];
};

export type AdminEpisodeSource = {
  id: string;
  kind: "upload" | "url";
  uploadId: string | null;
  url: string;
  quality: string;
};

export type AdminEpisode = {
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
  sources: AdminEpisodeSource[];
};

export type AdminSeries = {
  id: number;
  title: string;
  description: string;
  cover: string | null;
  genres: string[];
  status: string;
  published: boolean;
  seasons: AdminSeason[];
};

export type AdminChapter = {
  id: string;
  number: number;
  title: string;
  archiveUrl: string;
  pageCount: number;
  published: boolean;
};

export type AdminManga = {
  id: number;
  title: string;
  description: string;
  cover: string | null;
  genres: string[];
  status: string;
  published: boolean;
  chapters: AdminChapter[];
};

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\u0000/g, "").trim().slice(0, max) : "";
}

function integer(value: unknown, min: number, max: number, label: string): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new AdminError(`${label} must be a whole number between ${min} and ${max}.`);
  }
  return number;
}

function genres(value: unknown): string[] {
  const list = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  const unique = [...new Set(list.map((item) => clean(item, 40)).filter(Boolean))];
  if (!unique.length) throw new AdminError("Choose at least one genre.");
  return unique.slice(0, 6);
}

function httpsOrUpload(value: unknown, kind: string): string {
  const url = clean(value, 600);
  if (!url) throw new AdminError(`Choose a ${kind}.`);
  if (/^\/api\/uploads\/up_[a-zA-Z0-9]+\?kind=image&ext=(jpg|jpeg|png|webp|gif)$/.test(url)) return url;
  if (/^https:\/\//i.test(url)) return url;
  throw new AdminError(`The ${kind} must be an uploaded image or an HTTPS URL.`);
}

function seriesRow(ownerId: string, id: number): Promise<AnimeRow | undefined> {
  return get<AnimeRow>(
    "SELECT * FROM anime WHERE id = ? AND origin = ? AND owner_id = ?",
    id,
    ADMIN_ORIGIN,
    ownerId,
  );
}

function mangaRow(ownerId: string, id: number): Promise<MangaRow | undefined> {
  return get<MangaRow>(
    "SELECT * FROM manga WHERE id = ? AND origin = ? AND owner_id = ?",
    id,
    ADMIN_ORIGIN,
    ownerId,
  );
}

async function nextId(table: "anime" | "manga"): Promise<number> {
  const row = await get<{ max: number }>(
    `SELECT COALESCE(MAX(id), 0) AS max FROM ${table} WHERE id >= ?`,
    ADMIN_ID_FLOOR,
  );
  return Math.max(ADMIN_ID_FLOOR + 1, Number(row?.max ?? 0) + 1);
}

export async function listAdminSeries(ownerId: string): Promise<AnimeRow[]> {
  return all<AnimeRow>(
    "SELECT * FROM anime WHERE origin = ? AND owner_id = ? ORDER BY id DESC",
    ADMIN_ORIGIN,
    ownerId,
  );
}

export async function listAdminManga(ownerId: string): Promise<MangaRow[]> {
  return all<MangaRow>(
    "SELECT * FROM manga WHERE origin = ? AND owner_id = ? ORDER BY id DESC",
    ADMIN_ORIGIN,
    ownerId,
  );
}

export async function getAdminSeries(ownerId: string, id: number): Promise<AdminSeries | null> {
  const row = await seriesRow(ownerId, id);
  if (!row) return null;
  const [seasonRows, episodeRows, sourceRows] = await Promise.all([
    all<{ id: string; number: number; title: string | null }>(
      "SELECT id, number, title FROM series_seasons WHERE anime_id = ? ORDER BY number",
      id,
    ),
    all<{
      id: string;
      season_id: string;
      number: number;
      title: string;
      description: string;
      runtime: number;
      subtitle_url: string | null;
      dub_audio_url: string | null;
      published: number;
    }>(
      "SELECT id, season_id, number, title, description, runtime, subtitle_url, dub_audio_url, published FROM series_episodes WHERE anime_id = ? ORDER BY number",
      id,
    ),
    all<{ id: string; episode_id: string; kind: "upload" | "url"; upload_id: string | null; url: string; quality: string }>(
      "SELECT id, episode_id, kind, upload_id, url, quality FROM episode_sources WHERE episode_id IN (SELECT id FROM series_episodes WHERE anime_id = ?) ORDER BY created_at",
      id,
    ),
  ]);
  const sourcesByEpisode = new Map<string, AdminEpisodeSource[]>();
  for (const source of sourceRows) {
    const list = sourcesByEpisode.get(source.episode_id) ?? [];
    list.push({
      id: source.id,
      kind: source.kind,
      uploadId: source.upload_id,
      url: source.url,
      quality: source.quality,
    });
    sourcesByEpisode.set(source.episode_id, list);
  }
  const seasonNumber = new Map(seasonRows.map((season) => [season.id, season.number]));
  const seasons = seasonRows.map((season) => ({ ...season, episodes: [] as AdminEpisode[] }));
  const byId = new Map(seasons.map((season) => [season.id, season]));
  for (const episode of episodeRows) {
    byId.get(episode.season_id)?.episodes.push({
      id: episode.id,
      seasonId: episode.season_id,
      seasonNumber: seasonNumber.get(episode.season_id) ?? 1,
      number: Number(episode.number),
      title: episode.title,
      description: episode.description,
      runtime: Number(episode.runtime),
      subtitleUrl: episode.subtitle_url ?? null,
      dubAudioUrl: episode.dub_audio_url ?? null,
      published: Number(episode.published) === 1,
      sources: sourcesByEpisode.get(episode.id) ?? [],
    });
  }
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? "",
    cover: row.cover,
    genres: parseGenres(row.genres),
    status: row.status ?? "RELEASING",
    published: Number(row.published) === 1,
    seasons,
  };
}

export async function getAdminManga(ownerId: string, id: number): Promise<AdminManga | null> {
  const row = await mangaRow(ownerId, id);
  if (!row) return null;
  const chapters = await all<{
    id: string;
    number: number;
    title: string;
    archive_url: string;
    page_count: number;
    published: number;
  }>(
    "SELECT id, number, title, archive_url, page_count, published FROM manga_chapters WHERE manga_id = ? ORDER BY number",
    id,
  );
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? "",
    cover: row.cover,
    genres: parseGenres(row.genres),
    status: row.status ?? "RELEASING",
    published: Number(row.published) === 1,
    chapters: chapters.map((chapter) => ({
      id: chapter.id,
      number: Number(chapter.number),
      title: chapter.title,
      archiveUrl: chapter.archive_url,
      pageCount: Number(chapter.page_count),
      published: Number(chapter.published) === 1,
    })),
  };
}

function parseGenres(value: string | null): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export async function createSeries(
  ownerId: string,
  input: { title: unknown; cover: unknown; description: unknown; genre: unknown; status: unknown },
): Promise<number> {
  const title = clean(input.title, 160);
  if (!title) throw new AdminError("Add a title.");
  const description = clean(input.description, 5000);
  const cover = httpsOrUpload(input.cover, "poster image");
  const genre = genres(input.genre);
  const status = SERIES_STATUSES.includes(input.status as SeriesStatus)
    ? (input.status as SeriesStatus)
    : "RELEASING";
  const id = await nextId("anime");
  await run(
    `INSERT INTO anime
      (id, title, title_english, description, cover, banner, colour, genres, score, popularity, season, year, status, format, episodes, duration, studio, site_url, streaming, origin, owner_id, published)
     VALUES (?, ?, NULL, ?, ?, NULL, NULL, ?, NULL, 0, NULL, ?, ?, 'TV', 0, NULL, NULL, NULL, NULL, ?, ?, 0)`,
    id,
    title,
    description,
    cover,
    JSON.stringify(genre),
    new Date().getFullYear(),
    status,
    ADMIN_ORIGIN,
    ownerId,
  );
  return id;
}

export async function createSeason(
  ownerId: string,
  seriesId: number,
  input: { number: unknown; title: unknown },
): Promise<string> {
  if (!(await seriesRow(ownerId, seriesId))) throw new AdminError("Series not found.", 404);
  const number = integer(input.number, 1, 200, "Season number");
  const title = clean(input.title, 120) || null;
  const id = uid("ss_");
  try {
    await run(
      "INSERT INTO series_seasons (id, anime_id, number, title, created_at) VALUES (?, ?, ?, ?, ?)",
      id,
      seriesId,
      number,
      title,
      new Date().toISOString(),
    );
  } catch {
    throw new AdminError("That season number already exists.", 409);
  }
  return id;
}

export type EpisodeSourceInput = { kind: "upload" | "url"; uploadId?: unknown; url?: unknown; quality?: unknown };

async function resolveSources(
  ownerId: string,
  sources: EpisodeSourceInput[],
): Promise<{ kind: "upload" | "url"; uploadId: string | null; url: string; quality: string }[]> {
  if (!Array.isArray(sources)) throw new AdminError("Add a video source or save a planned episode.");
  if (sources.length > 4) throw new AdminError("An episode can have up to four source versions.");
  if (sources.length === 0) return [];
  const resolved: { kind: "upload" | "url"; uploadId: string | null; url: string; quality: string }[] = [];
  for (const source of sources) {
    const kind = source.kind === "url" ? "url" : source.kind === "upload" ? "upload" : null;
    if (!kind) throw new AdminError("Choose an upload or an external URL.");
    const quality = clean(source.quality, 30) || (kind === "url" ? "External" : "Original");
    if (kind === "url") {
      const url = clean(source.url, 600);
      if (!/^https?:\/\//i.test(url)) throw new AdminError("The external URL must start with http:// or https://.");
      resolved.push({ kind, uploadId: null, url, quality });
      continue;
    }
    const uploadId = clean(source.uploadId, 60);
    if (!/^up_[a-zA-Z0-9]+$/.test(uploadId)) throw new AdminError("Choose a video file to upload.");
    const upload = await get<{ id: string; owner_id: string; kind: string; mime_type: string }>(
      "SELECT id, owner_id, kind, mime_type FROM uploads WHERE id = ?",
      uploadId,
    );
    if (!upload || upload.owner_id !== ownerId || upload.kind !== "video") {
      throw new AdminError("That video upload does not belong to the owner.", 403);
    }
    const ext = upload.mime_type === "video/webm" ? "webm" : upload.mime_type === "video/quicktime" ? "mov" : "mp4";
    resolved.push({
      kind,
      uploadId,
      url: `/api/uploads/${upload.id}?kind=video&ext=${ext}`,
      quality,
    });
  }
  return resolved;
}

export async function createEpisode(
  ownerId: string,
  seriesId: number,
  input: {
    seasonId: unknown;
    number: unknown;
    title: unknown;
    description: unknown;
    runtime: unknown;
    subtitleUrl?: unknown;
    dubAudioUrl?: unknown;
    sources: EpisodeSourceInput[];
  },
): Promise<AdminEpisode> {
  if (!(await seriesRow(ownerId, seriesId))) throw new AdminError("Series not found.", 404);
  const seasonId = clean(input.seasonId, 60);
  const season = await get<{ id: string }>(
    "SELECT id FROM series_seasons WHERE id = ? AND anime_id = ?",
    seasonId,
    seriesId,
  );
  if (!season) throw new AdminError("Season not found.", 404);
  const number = integer(input.number, 1, 10_000, "Episode number");
  const title = clean(input.title, 160);
  if (!title) throw new AdminError("Add an episode title.");
  const description = clean(input.description, 3000);
  const runtime = integer(input.runtime, 0, 600, "Runtime");
  const subtitleUrl = clean(input.subtitleUrl, 600);
  const dubAudioUrl = clean(input.dubAudioUrl, 600);
  for (const [value, label] of [[subtitleUrl, "Subtitle"], [dubAudioUrl, "Dub audio"]] as const) {
    if (value && !/^https:\/\//i.test(value) && !/^\/api\/uploads\/up_[a-zA-Z0-9]+\?/i.test(value)) {
      throw new AdminError(`${label} must be an HTTPS URL or an uploaded file.`);
    }
  }
  const sources = await resolveSources(ownerId, input.sources);
  const id = uid("ep_");
  const createdAt = new Date().toISOString();
  try {
    await run(
      `INSERT INTO series_episodes
        (id, anime_id, season_id, number, title, description, runtime, subtitle_url, dub_audio_url, published, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      id,
      seriesId,
      seasonId,
      number,
      title,
      description,
      runtime,
      subtitleUrl || null,
      dubAudioUrl || null,
      createdAt,
    );
  } catch {
    throw new AdminError("That episode number already exists in this season.", 409);
  }
  for (const source of sources) {
    await run(
      "INSERT INTO episode_sources (id, episode_id, kind, upload_id, url, quality, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      uid("es_"),
      id,
      source.kind,
      source.uploadId,
      source.url,
      source.quality,
      createdAt,
    );
  }
  await run("UPDATE anime SET episodes = (SELECT COUNT(*) FROM series_episodes WHERE anime_id = ?) WHERE id = ?", seriesId, seriesId);
  return {
    id,
    seasonId,
    seasonNumber: Number((await get<{ number: number }>("SELECT number FROM series_seasons WHERE id = ?", seasonId))?.number ?? 1),
    number,
    title,
    description,
    runtime,
    subtitleUrl: subtitleUrl || null,
    dubAudioUrl: dubAudioUrl || null,
    published: false,
    sources: sources.map((source, index) => ({
      id: `pending-${index}`,
      kind: source.kind,
      uploadId: source.uploadId,
      url: source.url,
      quality: source.quality,
    })),
  };
}

export async function publishSeries(ownerId: string, seriesId: number): Promise<void> {
  const series = await seriesRow(ownerId, seriesId);
  if (!series) throw new AdminError("Series not found.", 404);
  await run("UPDATE anime SET published = 1 WHERE id = ?", seriesId);
  await markUploadsShared(ownerId, [series.cover]);
}

async function markEpisodeUploadsShared(episodeId: string): Promise<void> {
  const rows = await all<{ upload_id: string | null }>(
    "SELECT upload_id FROM episode_sources WHERE episode_id = ?",
    episodeId,
  );
  const tracks = await get<{ subtitle_url: string | null; dub_audio_url: string | null }>(
    "SELECT subtitle_url, dub_audio_url FROM series_episodes WHERE id = ?",
    episodeId,
  );
  const ids = rows.map((row) => row.upload_id).filter((id): id is string => Boolean(id));
  for (const url of [tracks?.subtitle_url, tracks?.dub_audio_url]) {
    const match = url?.match(/\/api\/uploads\/(up_[a-zA-Z0-9]+)/);
    if (match) ids.push(match[1]);
  }
  for (const id of ids) await run("UPDATE uploads SET visibility = 'shared' WHERE id = ?", id);
}

export async function updateEpisodeSources(
  ownerId: string,
  episodeId: string,
  sources: EpisodeSourceInput[],
): Promise<{ duplicate: boolean; notified: number; pushSent: number }> {
  const episode = await get<{
    id: string;
    anime_id: number;
    number: number;
    title: string;
    published: number;
    series_title: string;
    series_title_english: string | null;
    series_published: number;
  }>(
    `SELECT e.id, e.anime_id, e.number, e.title, e.published,
            a.title AS series_title, a.title_english AS series_title_english, a.published AS series_published
     FROM series_episodes e JOIN anime a ON a.id = e.anime_id
     WHERE e.id = ? AND a.origin = ? AND a.owner_id = ?`,
    episodeId,
    ADMIN_ORIGIN,
    ownerId,
  );
  if (!episode) throw new AdminError("Episode not found.", 404);
  const resolved = await resolveSources(ownerId, sources);
  const existing = await get<{ c: number }>(
    "SELECT COUNT(*) AS c FROM episode_sources WHERE episode_id = ?",
    episodeId,
  );
  const hadSources = Number(existing?.c ?? 0) > 0;
  await run("DELETE FROM episode_sources WHERE episode_id = ?", episodeId);
  const createdAt = new Date().toISOString();
  for (const source of resolved) {
    await run(
      "INSERT INTO episode_sources (id, episode_id, kind, upload_id, url, quality, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      uid("es_"),
      episodeId,
      source.kind,
      source.uploadId,
      source.url,
      source.quality,
      createdAt,
    );
  }
  if (Number(episode.published) === 1) await markEpisodeUploadsShared(episodeId);
  if (Number(episode.published) === 1 && !hadSources && resolved.length > 0) {
    return notifyNewEpisode({
      animeId: episode.anime_id,
      animeTitle: episode.series_title_english || episode.series_title,
      label: `Episode ${episode.number} · ${episode.title}`,
      excludeUserId: ownerId,
    });
  }
  return { duplicate: false, notified: 0, pushSent: 0 };
}

export async function publishEpisode(
  ownerId: string,
  episodeId: string,
): Promise<{ duplicate: boolean; notified: number; pushSent: number; planned?: boolean }> {
  const episode = await get<{
    id: string;
    anime_id: number;
    number: number;
    title: string;
    published: number;
  }>(
    `SELECT e.id, e.anime_id, e.number, e.title, e.published
     FROM series_episodes e JOIN anime a ON a.id = e.anime_id
     WHERE e.id = ? AND a.origin = ? AND a.owner_id = ?`,
    episodeId,
    ADMIN_ORIGIN,
    ownerId,
  );
  if (!episode) throw new AdminError("Episode not found.", 404);
  const series = await get<{ title: string; title_english: string | null; published: number }>(
    "SELECT title, title_english, published FROM anime WHERE id = ?",
    episode.anime_id,
  );
  if (!series || Number(series.published) !== 1) {
    throw new AdminError("Publish the series before you publish an episode.");
  }
  if (Number(episode.published) === 1) {
    return { duplicate: true, notified: 0, pushSent: 0 };
  }
  await run("UPDATE series_episodes SET published = 1 WHERE id = ?", episodeId);
  await markEpisodeUploadsShared(episodeId);
  const sourceCount = await get<{ c: number }>(
    "SELECT COUNT(*) AS c FROM episode_sources WHERE episode_id = ?",
    episodeId,
  );
  if (Number(sourceCount?.c ?? 0) === 0) {
    return { duplicate: false, notified: 0, pushSent: 0, planned: true };
  }
  return notifyNewEpisode({
    animeId: episode.anime_id,
    animeTitle: series.title_english || series.title,
    label: `Episode ${episode.number} · ${episode.title}`,
    excludeUserId: ownerId,
  });
}

export async function createManga(
  ownerId: string,
  input: { title: unknown; cover: unknown; description: unknown; genre: unknown },
): Promise<number> {
  const title = clean(input.title, 160);
  if (!title) throw new AdminError("Add a title.");
  const description = clean(input.description, 5000);
  const cover = httpsOrUpload(input.cover, "cover image");
  const genre = genres(input.genre);
  const id = await nextId("manga");
  await run(
    `INSERT INTO manga
      (id, title, title_english, description, cover, banner, colour, genres, score, popularity, chapters, volumes, status, format, year, site_url, origin, owner_id, published)
     VALUES (?, ?, NULL, ?, ?, NULL, NULL, ?, NULL, 0, 0, NULL, 'RELEASING', 'MANGA', ?, NULL, ?, ?, 0)`,
    id,
    title,
    description,
    cover,
    JSON.stringify(genre),
    new Date().getFullYear(),
    ADMIN_ORIGIN,
    ownerId,
  );
  return id;
}

function countArchivePages(buffer: Buffer): number {
  try {
    const entries = unzipSync(new Uint8Array(buffer));
    return Object.keys(entries).filter(
      (name) =>
        /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(name) &&
        !name.startsWith("__MACOSX/") &&
        !name.split("/").some((part) => part.startsWith(".")),
    ).length;
  } catch {
    throw new AdminError("That CBZ or ZIP could not be read. It may be corrupt or encrypted.");
  }
}

export async function createChapter(
  ownerId: string,
  mangaId: number,
  input: { number: unknown; title: unknown; uploadId: unknown },
): Promise<string> {
  if (!(await mangaRow(ownerId, mangaId))) throw new AdminError("Manga not found.", 404);
  const number = integer(input.number, 1, 10_000, "Chapter number");
  const title = clean(input.title, 160) || `Chapter ${number}`;
  const uploadId = clean(input.uploadId, 60);
  if (!/^up_[a-zA-Z0-9]+$/.test(uploadId)) throw new AdminError("Choose a CBZ or ZIP file.");
  const upload = await get<{
    id: string;
    owner_id: string;
    kind: string;
    mime_type: string;
    file_bytes: Buffer | Uint8Array;
    storage_key: string | null;
  }>(
    "SELECT id, owner_id, kind, mime_type, file_bytes, storage_key FROM uploads WHERE id = ?",
    uploadId,
  );
  if (!upload || upload.owner_id !== ownerId || upload.kind !== "archive") {
    throw new AdminError("That archive upload does not belong to the owner.", 403);
  }
  const archiveBytes = upload.storage_key
    ? await readLocalUpload(upload.storage_key)
    : Buffer.from(upload.file_bytes);
  if (!archiveBytes) throw new AdminError("That archive file is missing from storage.", 404);
  const pageCount = countArchivePages(archiveBytes);
  if (pageCount === 0) throw new AdminError("That archive has no readable image pages.");
  const id = uid("mc_");
  const ext = upload.mime_type === "application/x-cbz" || upload.mime_type === "application/vnd.comicbook+zip" || /\.cbz$/i.test(uploadId) ? "cbz" : "zip";
  const archiveUrl = `/api/uploads/${upload.id}?kind=archive&ext=${ext}`;
  try {
    await run(
      `INSERT INTO manga_chapters
        (id, manga_id, number, title, upload_id, archive_url, page_count, published, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      id,
      mangaId,
      number,
      title,
      upload.id,
      archiveUrl,
      pageCount,
      new Date().toISOString(),
    );
  } catch {
    throw new AdminError("That chapter number already exists.", 409);
  }
  await run("UPDATE manga SET chapters = (SELECT COUNT(*) FROM manga_chapters WHERE manga_id = ?) WHERE id = ?", mangaId, mangaId);
  return id;
}

export async function publishManga(ownerId: string, mangaId: number): Promise<void> {
  const manga = await mangaRow(ownerId, mangaId);
  if (!manga) throw new AdminError("Manga not found.", 404);
  await run("UPDATE manga SET published = 1 WHERE id = ?", mangaId);
  await markUploadsShared(ownerId, [manga.cover]);
}

export async function publishChapter(
  ownerId: string,
  chapterId: string,
): Promise<{ duplicate: boolean; notified: number; pushSent: number }> {
  const chapter = await get<{
    id: string;
    manga_id: number;
    number: number;
    title: string;
    upload_id: string | null;
    published: number;
  }>(
    `SELECT c.id, c.manga_id, c.number, c.title, c.upload_id, c.published
     FROM manga_chapters c JOIN manga m ON m.id = c.manga_id
     WHERE c.id = ? AND m.origin = ? AND m.owner_id = ?`,
    chapterId,
    ADMIN_ORIGIN,
    ownerId,
  );
  if (!chapter) throw new AdminError("Chapter not found.", 404);
  const manga = await get<{ title: string; title_english: string | null; published: number }>(
    "SELECT title, title_english, published FROM manga WHERE id = ?",
    chapter.manga_id,
  );
  if (!manga || Number(manga.published) !== 1) {
    throw new AdminError("Publish the manga before you publish a chapter.");
  }
  if (Number(chapter.published) === 1) {
    return { duplicate: true, notified: 0, pushSent: 0 };
  }
  await run("UPDATE manga_chapters SET published = 1 WHERE id = ?", chapterId);
  if (chapter.upload_id) {
    await markUploadsShared(ownerId, [`/api/uploads/${chapter.upload_id}`]);
  }
  return notifyNewChapter({
    mangaId: chapter.manga_id,
    mangaTitle: manga.title_english || manga.title,
    label: `Chapter ${chapter.number} · ${chapter.title}`,
    excludeUserId: ownerId,
  });
}

export async function deleteAdminSeries(ownerId: string, seriesId: number): Promise<void> {
  if (!(await seriesRow(ownerId, seriesId))) throw new AdminError("Series not found.", 404);
  const uploads = await all<{ upload_id: string | null }>(
    "SELECT upload_id FROM episode_sources WHERE episode_id IN (SELECT id FROM series_episodes WHERE anime_id = ?)",
    seriesId,
  );
  for (const row of uploads) {
    if (row.upload_id) await run("DELETE FROM uploads WHERE id = ? AND owner_id = ?", row.upload_id, ownerId);
  }
  await run("DELETE FROM content_updates WHERE kind = 'episode' AND content_id = ?", seriesId);
  await run("DELETE FROM anime WHERE id = ? AND owner_id = ?", seriesId, ownerId);
}

export async function deleteAdminManga(ownerId: string, mangaId: number): Promise<void> {
  if (!(await mangaRow(ownerId, mangaId))) throw new AdminError("Manga not found.", 404);
  const uploads = await all<{ upload_id: string | null }>(
    "SELECT upload_id FROM manga_chapters WHERE manga_id = ?",
    mangaId,
  );
  for (const row of uploads) {
    if (row.upload_id) await run("DELETE FROM uploads WHERE id = ? AND owner_id = ?", row.upload_id, ownerId);
  }
  await run("DELETE FROM content_updates WHERE kind = 'chapter' AND content_id = ?", mangaId);
  await run("DELETE FROM manga WHERE id = ? AND owner_id = ?", mangaId, ownerId);
}
