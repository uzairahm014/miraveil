import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, LockKeyhole } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { get } from "@/lib/db";
import MangaReader from "./MangaReader";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reader",
  description: "Read published manga chapters and your own CBZ and ZIP files in the Miraveil reader.",
};

type ChapterRow = {
  id: string;
  manga_id: number;
  number: number;
  title: string;
  archive_url: string;
  page_count: number;
  published: number;
  manga_title: string;
  manga_published: number;
  manga_owner_id: string | null;
};

export default async function ReadPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
  const user = await getSessionUser();
  const chapterId = one(params.chapterId).slice(0, 60);
  const mangaIdRaw = Number.parseInt(one(params.mangaId), 10);
  let mangaId = Number.isFinite(mangaIdRaw) && mangaIdRaw > 0 ? mangaIdRaw : null;
  let title = one(params.title).slice(0, 160);
  let archiveUrl = "";
  let chapterNumber = 0;
  let chapterTitle = "";
  let pageCount = 0;

  if (chapterId) {
    const chapter = await get<ChapterRow>(
      `SELECT c.id, c.manga_id, c.number, c.title, c.archive_url, c.page_count, c.published,
              m.title AS manga_title, m.published AS manga_published, m.owner_id AS manga_owner_id
       FROM manga_chapters c JOIN manga m ON m.id = c.manga_id WHERE c.id = ?`,
      chapterId,
    );
    if (!chapter) notFound();
    const isOwner = Boolean(user && user.role === "owner" && chapter.manga_owner_id === user.id);
    if (!isOwner && (Number(chapter.manga_published) !== 1 || Number(chapter.published) !== 1)) notFound();
    if (!user) {
      return (
        <main className="panel mx-auto my-12 max-w-lg p-8 text-center" data-testid="reader-sign-in">
          <LockKeyhole className="mx-auto h-7 w-7 text-[#fbbf24]" />
          <h1 className="display mt-3 text-2xl">Sign in to read this chapter.</h1>
          <p className="mt-2 text-[0.8rem] text-[#8b8b9e]">Published chapters are readable by signed-in users.</p>
          <Link href={`/login?next=/manga/read?chapterId=${encodeURIComponent(chapter.id)}`} className="btn btn-primary btn-sm mt-4">Sign in</Link>
        </main>
      );
    }
    mangaId = Number(chapter.manga_id);
    title = title || chapter.manga_title;
    archiveUrl = chapter.archive_url;
    chapterNumber = Number(chapter.number);
    chapterTitle = chapter.title;
    pageCount = Number(chapter.page_count);
  }

  return (
    <MangaReader
      initialMangaId={mangaId}
      initialTitle={title}
      signedIn={Boolean(user)}
      initialArchiveUrl={archiveUrl}
      initialChapterId={chapterId}
      initialChapterNumber={chapterNumber}
      initialChapterTitle={chapterTitle}
      initialPageCount={pageCount}
    />
  );
}
