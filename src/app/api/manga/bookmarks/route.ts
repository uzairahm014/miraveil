import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { all, get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

const KIND = "manga-bookmark";

function parse(ref: string): { mangaId: number; chapter: string; page: number } | null {
  const [rawId, rawPage, ...chapterParts] = ref.split("|");
  const mangaId = Number(rawId);
  const page = Number(rawPage);
  if (!Number.isInteger(mangaId) || !Number.isFinite(page) || page < 0) return null;
  return { mangaId, page, chapter: chapterParts.join("|").slice(0, 60) };
}

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ bookmarks: [] });
  const mangaId = Number(new URL(request.url).searchParams.get("mangaId") ?? 0);
  if (!Number.isInteger(mangaId) || mangaId <= 0) {
    return NextResponse.json({ error: "mangaId must be a positive integer." }, { status: 400 });
  }
  const rows = await all<{ ref: string; created_at: string }>(
    "SELECT ref, created_at FROM favourites WHERE user_id = ? AND kind = ? AND ref LIKE ? ORDER BY created_at DESC",
    user.id,
    KIND,
    `${mangaId}|%`,
  );
  const bookmarks = rows
    .map((row) => {
      const parsed = parse(row.ref);
      return parsed ? { ...parsed, createdAt: row.created_at } : null;
    })
    .filter((row): row is { mangaId: number; chapter: string; page: number; createdAt: string } => Boolean(row));
  return NextResponse.json({ bookmarks });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to bookmark pages." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const mangaId = Number(body?.mangaId);
  const page = Number(body?.page);
  const chapter = typeof body?.chapter === "string" ? body.chapter.slice(0, 60) : "";
  if (!Number.isInteger(mangaId) || mangaId <= 0 || !Number.isFinite(page) || page < 0) {
    return NextResponse.json({ error: "Invalid bookmark." }, { status: 400 });
  }
  const exists = await get<{ id: number }>("SELECT id FROM manga WHERE id = ? AND published = 1", mangaId);
  if (!exists) return NextResponse.json({ error: "That manga is not in the catalogue." }, { status: 404 });
  const ref = `${mangaId}|${Math.floor(page)}|${chapter}`;
  const saved = await get("SELECT 1 AS x FROM favourites WHERE user_id = ? AND kind = ? AND ref = ?", user.id, KIND, ref);
  if (saved) {
    await run("DELETE FROM favourites WHERE user_id = ? AND kind = ? AND ref = ?", user.id, KIND, ref);
    return NextResponse.json({ ok: true, saved: false });
  }
  await run("INSERT INTO favourites (user_id, kind, ref, created_at) VALUES (?, ?, ?, ?)", user.id, KIND, ref, new Date().toISOString());
  return NextResponse.json({ ok: true, saved: true });
}
