import { all, get, run, uid } from "./db";
import { markUploadsShared } from "./uploads";

export type StudioPage = { url: string; description: string; dialogue: string };

export type StudioChapter = {
  id: string;
  number: number;
  title: string;
  summary: string;
  pages: StudioPage[];
  published: boolean;
  pageCount: number;
};

export type StudioSeries = {
  id: number;
  title: string;
  description: string;
  cover: string;
  genres: string[];
  published: boolean;
  chapters: StudioChapter[];
};

export class StudioError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const clean = (value: unknown, max: number) => String(value ?? "").trim().slice(0, max);
const GENRES = (value: unknown) =>
  clean(value, 120)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 8);
// Reserve a distinct range so live AniList metadata IDs can never collide with
// IDs used for creator-owned manga that is not part of the AniList catalogue.
const COMMUNITY_ID_BASE = 2_000_000_000;

// Studio pages normally come from /api/uploads. Project art under /wallpapers
// and /brand is already public, so a creator can use it without a private
// upload that would hide the published series from signed-out readers.
const UPLOAD_IMAGE = /^\/api\/uploads\/up_[a-zA-Z0-9]+\?kind=image&ext=(jpg|jpeg|png|webp|gif)$/;
const PUBLIC_ART = /^\/(?:wallpapers|brand)\/[a-zA-Z0-9/_-]+\.(?:jpg|jpeg|png|webp|gif)$/;

function isStudioImageUrl(value: string): boolean {
  return UPLOAD_IMAGE.test(value) || PUBLIC_ART.test(value);
}

function parsePages(value: string | null): StudioPage[] {
  try {
    const parsed = JSON.parse(value ?? "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
      .map((item) => ({
        url: clean(item.url, 500),
        description: clean(item.description, 1200),
        dialogue: clean(item.dialogue, 1200),
      }))
      .filter((page) => isStudioImageUrl(page.url))
      .slice(0, 200);
  } catch {
    return [];
  }
}

function parseGenres(value: string | null): string[] {
  try {
    const parsed = JSON.parse(value ?? "[]") as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

type MangaRow = {
  id: number;
  title: string;
  description: string | null;
  cover: string | null;
  genres: string | null;
  published: number;
};

type ChapterRow = {
  id: string;
  number: number;
  title: string;
  summary: string | null;
  pages: string | null;
  page_count: number;
  published: number;
};

async function rowFor(userId: string, id: number): Promise<MangaRow | null> {
  return (
    (await get<MangaRow>(
      "SELECT id, title, description, cover, genres, published FROM manga WHERE id = ? AND origin = 'community' AND owner_id = ?",
      id,
      userId,
    )) ?? null
  );
}

export async function listStudioManga(userId: string): Promise<StudioSeries[]> {
  const rows = await all<MangaRow>(
    "SELECT id, title, description, cover, genres, published FROM manga WHERE origin = 'community' AND owner_id = ? ORDER BY id DESC",
    userId,
  );
  if (!rows.length) return [];
  const chapters = await all<ChapterRow & { manga_id: number }>(
    "SELECT id, manga_id, number, title, summary, pages, page_count, published FROM manga_chapters WHERE manga_id IN (SELECT id FROM manga WHERE origin = 'community' AND owner_id = ?) ORDER BY number",
    userId,
  );
  const byManga = new Map<number, StudioChapter[]>();
  for (const chapter of chapters) {
    const list = byManga.get(chapter.manga_id) ?? [];
    list.push({
      id: chapter.id,
      number: Number(chapter.number),
      title: chapter.title,
      summary: chapter.summary ?? "",
      pages: parsePages(chapter.pages),
      published: Number(chapter.published) === 1,
      pageCount: Number(chapter.page_count),
    });
    byManga.set(chapter.manga_id, list);
  }
  return rows.map((row) => ({
    id: Number(row.id),
    title: row.title,
    description: row.description ?? "",
    cover: row.cover ?? "",
    genres: parseGenres(row.genres),
    published: Number(row.published) === 1,
    chapters: byManga.get(Number(row.id)) ?? [],
  }));
}

export async function createStudioManga(
  userId: string,
  input: { title?: unknown; description?: unknown; genre?: unknown; cover?: unknown },
): Promise<number> {
  const title = clean(input.title, 140);
  if (!title) throw new StudioError("Add a title.");
  const description = clean(input.description, 5000);
  const genres = GENRES(input.genre);
  if (!genres.length) throw new StudioError("Add at least one genre.");
  const cover = clean(input.cover, 500);
  if (cover && !isStudioImageUrl(cover)) {
    throw new StudioError("Upload a cover image first.");
  }
  const next = await get<{ id: number }>(
    "SELECT COALESCE(MAX(id), ?) + 1 AS id FROM manga WHERE origin = 'community'",
    COMMUNITY_ID_BASE - 1,
  );
  const id = Number(next?.id ?? COMMUNITY_ID_BASE);
  await run(
    `INSERT INTO manga
      (id, title, title_english, description, cover, banner, colour, genres, score, popularity, chapters, volumes, status, format, year, site_url, origin, owner_id, published)
     VALUES (?, ?, NULL, ?, ?, NULL, NULL, ?, NULL, 0, 0, NULL, 'RELEASING', 'Community', ?, NULL, 'community', ?, 0)`,
    id,
    title,
    description,
    cover || null,
    JSON.stringify(genres),
    new Date().getFullYear(),
    userId,
  );
  return id;
}

export async function updateStudioManga(
  userId: string,
  id: number,
  input: { title?: unknown; description?: unknown; genre?: unknown; cover?: unknown; publish?: unknown },
): Promise<void> {
  const row = await rowFor(userId, id);
  if (!row) throw new StudioError("Manga not found.", 404);
  if (input.publish === true) {
    const chapters = await all<{ c: number }>(
      "SELECT COUNT(*) AS c FROM manga_chapters WHERE manga_id = ? AND published = 1 AND page_count > 0",
      id,
    );
    if (Number(chapters[0]?.c ?? 0) === 0) {
      throw new StudioError("Publish at least one chapter with a page before you publish the series.");
    }
    await run("UPDATE manga SET published = 1, chapters = (SELECT COUNT(*) FROM manga_chapters WHERE manga_id = ?) WHERE id = ?", id, id);
    await markUploadsShared(userId, [row.cover ?? ""].filter(Boolean));
    return;
  }
  const title = input.title === undefined ? row.title : clean(input.title, 140);
  if (!title) throw new StudioError("Add a title.");
  const description = input.description === undefined ? (row.description ?? "") : clean(input.description, 5000);
  const genres = input.genre === undefined ? parseGenres(row.genres) : GENRES(input.genre);
  if (!genres.length) throw new StudioError("Add at least one genre.");
  const cover = input.cover === undefined ? (row.cover ?? "") : clean(input.cover, 500);
  if (cover && !isStudioImageUrl(cover)) {
    throw new StudioError("Upload a cover image first.");
  }
  await run(
    "UPDATE manga SET title = ?, description = ?, genres = ?, cover = ? WHERE id = ? AND origin = 'community' AND owner_id = ?",
    title,
    description,
    JSON.stringify(genres),
    cover || null,
    id,
    userId,
  );
}

export async function deleteStudioManga(userId: string, id: number): Promise<void> {
  if (!(await rowFor(userId, id))) throw new StudioError("Manga not found.", 404);
  await run("DELETE FROM manga WHERE id = ? AND origin = 'community' AND owner_id = ?", id, userId);
}

export async function createStudioChapter(
  userId: string,
  mangaId: number,
  input: { number?: unknown; title?: unknown },
): Promise<string> {
  if (!(await rowFor(userId, mangaId))) throw new StudioError("Manga not found.", 404);
  const requested = Number(input.number);
  const next = await get<{ n: number }>("SELECT COALESCE(MAX(number), 0) + 1 AS n FROM manga_chapters WHERE manga_id = ?", mangaId);
  const number = Number.isInteger(requested) && requested > 0 ? requested : Number(next?.n ?? 1);
  const title = clean(input.title, 160) || `Chapter ${number}`;
  const id = uid("mc_");
  try {
    await run(
      "INSERT INTO manga_chapters (id, manga_id, number, title, archive_url, page_count, pages, summary, published, created_at) VALUES (?, ?, ?, ?, '', 0, '[]', NULL, 0, ?)",
      id,
      mangaId,
      number,
      title,
      new Date().toISOString(),
    );
  } catch {
    throw new StudioError("That chapter number already exists.", 409);
  }
  await run("UPDATE manga SET chapters = (SELECT COUNT(*) FROM manga_chapters WHERE manga_id = ?) WHERE id = ?", mangaId, mangaId);
  return id;
}

async function chapterFor(userId: string, mangaId: number, chapterId: string): Promise<ChapterRow | null> {
  return (
    (await get<ChapterRow>(
      `SELECT c.id, c.number, c.title, c.summary, c.pages, c.page_count, c.published
       FROM manga_chapters c JOIN manga m ON m.id = c.manga_id
       WHERE c.id = ? AND c.manga_id = ? AND m.origin = 'community' AND m.owner_id = ?`,
      chapterId,
      mangaId,
      userId,
    )) ?? null
  );
}

export async function updateStudioChapter(
  userId: string,
  mangaId: number,
  chapterId: string,
  input: { title?: unknown; summary?: unknown; pages?: unknown; publish?: unknown },
): Promise<void> {
  const chapter = await chapterFor(userId, mangaId, chapterId);
  if (!chapter) throw new StudioError("Chapter not found.", 404);
  const title = input.title === undefined ? chapter.title : clean(input.title, 160) || `Chapter ${chapter.number}`;
  const summary = input.summary === undefined ? (chapter.summary ?? "") : clean(input.summary, 4000);
  const pages =
    input.pages === undefined
      ? parsePages(chapter.pages)
      : Array.isArray(input.pages)
        ? input.pages
            .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
            .map((item) => ({
              url: clean(item.url, 500),
              description: clean(item.description, 1200),
              dialogue: clean(item.dialogue, 1200),
            }))
            .filter((page) => isStudioImageUrl(page.url))
            .slice(0, 200)
        : parsePages(chapter.pages);
  if (input.publish === true && pages.length === 0) {
    throw new StudioError("Add at least one page before you publish the chapter.");
  }
  await run(
    "UPDATE manga_chapters SET title = ?, summary = ?, pages = ?, page_count = ?, published = ? WHERE id = ? AND manga_id = ?",
    title,
    summary,
    JSON.stringify(pages),
    pages.length,
    input.publish === true ? 1 : Number(chapter.published) === 1 ? 1 : 0,
    chapterId,
    mangaId,
  );
  if (input.publish === true) {
    await run("UPDATE manga SET chapters = (SELECT COUNT(*) FROM manga_chapters WHERE manga_id = ?) WHERE id = ?", mangaId, mangaId);
    await markUploadsShared(userId, pages.map((page) => page.url));
  }
}

export async function deleteStudioChapter(userId: string, mangaId: number, chapterId: string): Promise<void> {
  if (!(await chapterFor(userId, mangaId, chapterId))) throw new StudioError("Chapter not found.", 404);
  await run("DELETE FROM manga_chapters WHERE id = ? AND manga_id = ?", chapterId, mangaId);
  await run("UPDATE manga SET chapters = (SELECT COUNT(*) FROM manga_chapters WHERE manga_id = ?) WHERE id = ?", mangaId, mangaId);
}
