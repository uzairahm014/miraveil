import { NextResponse } from "next/server";
import { all } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { searchAniListAnime } from "@/lib/anilist";
import { listManga, normaliseFilters } from "@/app/manga/queries";

export const dynamic = "force-dynamic";

function safe(q: string) {
  return q.replace(/[%_]/g, "");
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const raw = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const q = safe(raw);
  if (q.length < 2) {
    return NextResponse.json({ anime: [], manga: [], wallpapers: [], creators: [], posts: [] });
  }
  const term = `%${q}%`;
  const user = await getSessionUser();
  const scope = user ? "" : " AND origin = 'anilist'";

  const animeRows = await all<{ id: number; title: string; title_english: string | null; cover: string; format: string; year: number }>(
    `SELECT id, title, title_english, cover, format, year FROM anime
     WHERE published = 1${scope} AND (title ILIKE ? OR title_english ILIKE ? OR title_native ILIKE ?)
     ORDER BY popularity DESC LIMIT 5`,
    term,
    term,
    term,
  );
  let anime: { title: string; subtitle: string; href: string; image: string | null; kind: string }[] = animeRows.map((row) => ({
    title: row.title_english || row.title,
    subtitle: [row.format, row.year].filter(Boolean).join(" · "),
    href: `/anime/${row.id}`,
    image: row.cover,
    kind: "anime",
  }));
  if (anime.length === 0) {
    const remote = await searchAniListAnime({ q: raw, perPage: 5, sort: "popular" });
    anime = (remote?.items ?? []).map((item) => ({
      title: item.title_english || item.title,
      subtitle: [item.format, item.year].filter(Boolean).join(" · "),
      href: `/anime/${item.id}`,
      image: item.cover,
      kind: "anime",
    }));
  }

  const mangaRows = await all<{ id: number; title: string; title_english: string | null; cover: string; chapters: number }>(
    `SELECT id, title, title_english, cover, chapters FROM manga
     WHERE published = 1${scope} AND (title ILIKE ? OR title_english ILIKE ?) ORDER BY popularity DESC LIMIT 4`,
    term,
    term,
  );
  let manga: { title: string; subtitle: string; href: string; image: string | null; kind: string }[] = mangaRows.map((row) => ({
    title: row.title_english || row.title,
    subtitle: row.chapters ? `${row.chapters} chapters` : "Manga",
    href: `/manga/${row.id}`,
    image: row.cover,
    kind: "manga",
  }));
  if (manga.length === 0) {
    const remote = await listManga({ ...normaliseFilters({ q: raw, page: "1" }), publicOnly: !user });
    manga = remote.items.slice(0, 4).map((item) => ({
      title: item.title_english || item.title,
      subtitle: item.chapters ? `${item.chapters} chapters` : "Manga",
      href: `/manga/${item.id}`,
      image: item.cover,
      kind: "manga",
    }));
  }

  const wallpaperRows = await all<{ id: string; title: string; thumb_url: string; kind: string }>(
    `SELECT id, title, thumb_url, kind FROM wallpapers
     WHERE title ILIKE ? OR category ILIKE ? OR tags ILIKE ? ORDER BY likes DESC LIMIT 5`,
    term,
    term,
    term,
  );
  const wallpapers = wallpaperRows.map((row) => ({
    title: row.title,
    subtitle: row.kind === "live" ? "Live wallpaper" : "Wallpaper",
    href: `/wallpapers?q=${encodeURIComponent(raw)}`,
    image: row.thumb_url,
    kind: "wallpaper",
  }));

  const creatorRows = await all<{ handle: string; display_name: string; avatar_url: string | null }>(
    `SELECT handle, display_name, avatar_url FROM users
     WHERE handle ILIKE ? OR display_name ILIKE ? ORDER BY created_at DESC LIMIT 4`,
    term,
    term,
  );
  const creators = creatorRows.map((row) => ({
    title: row.display_name,
    subtitle: `@${row.handle}`,
    href: `/u/${row.handle}`,
    image: row.avatar_url,
    kind: "creator",
  }));

  const postRows = await all<{ id: string; body: string; title: string | null }>(
    `SELECT id, body, title FROM posts WHERE body ILIKE ? OR title ILIKE ? ORDER BY created_at DESC LIMIT 4`,
    term,
    term,
  );
  const posts = postRows.map((row) => ({
    title: row.title || row.body.slice(0, 70),
    subtitle: "Community post",
    href: `/community?post=${row.id}`,
    image: null,
    kind: "post",
  }));

  return NextResponse.json({ anime, manga, wallpapers, creators, posts });
}
