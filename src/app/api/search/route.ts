import { NextResponse } from "next/server";
import { all } from "@/lib/db";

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

  const anime = all<{ id: number; title: string; title_english: string | null; cover: string; format: string; year: number }>(
    `SELECT id, title, title_english, cover, format, year FROM anime
     WHERE title LIKE ? OR title_english LIKE ? OR title_native LIKE ?
     ORDER BY popularity DESC LIMIT 5`,
    term,
    term,
    term,
  ).map((row) => ({
    title: row.title_english || row.title,
    subtitle: [row.format, row.year].filter(Boolean).join(" · "),
    href: `/anime/${row.id}`,
    image: row.cover,
    kind: "anime",
  }));

  const manga = all<{ id: number; title: string; title_english: string | null; cover: string; chapters: number }>(
    `SELECT id, title, title_english, cover, chapters FROM manga
     WHERE title LIKE ? OR title_english LIKE ? ORDER BY popularity DESC LIMIT 4`,
    term,
    term,
  ).map((row) => ({
    title: row.title_english || row.title,
    subtitle: row.chapters ? `${row.chapters} chapters` : "Manga",
    href: `/manga/${row.id}`,
    image: row.cover,
    kind: "manga",
  }));

  const wallpapers = all<{ id: string; title: string; thumb_url: string; kind: string }>(
    `SELECT id, title, thumb_url, kind FROM wallpapers
     WHERE title LIKE ? OR category LIKE ? OR tags LIKE ? ORDER BY likes DESC LIMIT 5`,
    term,
    term,
    term,
  ).map((row) => ({
    title: row.title,
    subtitle: row.kind === "live" ? "Live wallpaper" : "Wallpaper",
    href: `/wallpapers?q=${encodeURIComponent(raw)}`,
    image: row.thumb_url,
    kind: "wallpaper",
  }));

  const creators = all<{ handle: string; display_name: string; avatar_url: string | null }>(
    `SELECT handle, display_name, avatar_url FROM users
     WHERE handle LIKE ? OR display_name LIKE ? ORDER BY created_at DESC LIMIT 4`,
    term,
    term,
  ).map((row) => ({
    title: row.display_name,
    subtitle: `@${row.handle}`,
    href: `/u/${row.handle}`,
    image: row.avatar_url,
    kind: "creator",
  }));

  const posts = all<{ id: string; body: string; title: string | null }>(
    `SELECT id, body, title FROM posts WHERE body LIKE ? OR title LIKE ? ORDER BY created_at DESC LIMIT 4`,
    term,
    term,
  ).map((row) => ({
    title: row.title || row.body.slice(0, 70),
    subtitle: "Community post",
    href: `/community?post=${row.id}`,
    image: null,
    kind: "post",
  }));

  return NextResponse.json({ anime, manga, wallpapers, creators, posts });
}
