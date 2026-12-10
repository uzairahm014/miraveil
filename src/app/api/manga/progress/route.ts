import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { all, get, run } from "@/lib/db";
import { awardPoints } from "@/lib/community";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to sync manga progress." }, { status: 401 });
  const rows = await all<{ manga_id: number; chapter: string | null; chapter_id: string | null; page: number; updated_at: string }>(
    "SELECT manga_id, chapter, chapter_id, page, updated_at FROM manga_progress WHERE user_id = ? ORDER BY updated_at DESC",
    user.id,
  );
  return NextResponse.json({ progress: rows });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to sync manga progress." }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid body." }, { status: 400 });
  }
  const mangaId = Number(body.mangaId);
  const page = Number(body.page);
  const pages = Number(body.pages);
  const chapter = typeof body.chapter === "string" ? body.chapter.slice(0, 140) : null;
  const chapterIdInput = typeof body.chapterId === "string" ? body.chapterId.slice(0, 60) : "";
  if (!Number.isInteger(mangaId) || mangaId <= 0) {
    return NextResponse.json({ error: "mangaId must be a positive integer." }, { status: 400 });
  }
  const chapterId = chapterIdInput
    ? (
        await get<{ id: string }>(
          "SELECT id FROM manga_chapters WHERE id = ? AND manga_id = ?",
          chapterIdInput,
          mangaId,
        )
      )?.id ?? null
    : null;
  if (!Number.isFinite(page) || page < 0 || page > 100_000) {
    return NextResponse.json({ error: "page must be a number between 0 and 100000." }, { status: 400 });
  }
  const exists = await get<{ id: number }>("SELECT id FROM manga WHERE id = ? AND published = 1", mangaId);
  if (!exists) return NextResponse.json({ error: "That manga is not in the catalogue." }, { status: 404 });
  const chapterFinished = Number.isInteger(pages) && pages > 0 && page >= pages - 1;
  const awarded =
    chapterFinished && chapter
      ? await awardPoints(user.id, "chapter_complete", 10, `Finished ${chapter}`, `${mangaId}:${chapter}`)
      : false;

  await run(
    `INSERT INTO manga_progress (user_id, manga_id, chapter, chapter_id, page, updated_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, manga_id) DO UPDATE SET
       chapter = excluded.chapter,
       chapter_id = COALESCE(excluded.chapter_id, manga_progress.chapter_id),
       page = excluded.page,
       updated_at = excluded.updated_at`,
    user.id,
    mangaId,
    chapter,
    chapterId,
    Math.floor(page),
    new Date().toISOString(),
  );

  return NextResponse.json({ ok: true, awarded });
}
