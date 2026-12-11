import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, LockKeyhole } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { get } from "@/lib/db";
import CommunityReader, { type CommunityPage } from "./CommunityReader";

export const dynamic = "force-dynamic";

type Row = {
  id: string;
  manga_id: number;
  number: number;
  title: string;
  summary: string | null;
  pages: string | null;
  published: number;
  manga_title: string;
  manga_published: number;
  origin: string;
  owner_id: string | null;
};

function parsePages(value: string | null): CommunityPage[] {
  try {
    const parsed = JSON.parse(value ?? "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
      .map((item) => ({
        url: typeof item.url === "string" ? item.url : "",
        description: typeof item.description === "string" ? item.description : "",
        dialogue: typeof item.dialogue === "string" ? item.dialogue : "",
      }))
      .filter((page) => page.url.startsWith("/api/uploads/up_") || /^\/(wallpapers|brand)\//.test(page.url));
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string; chapterId: string }> }): Promise<Metadata> {
  const { chapterId } = await params;
  const row = await get<Row>(
    `SELECT c.id, c.manga_id, c.number, c.title, c.summary, c.pages, c.published,
            m.title AS manga_title, m.published AS manga_published, m.origin, m.owner_id
     FROM manga_chapters c JOIN manga m ON m.id = c.manga_id WHERE c.id = ?`,
    chapterId,
  );
  if (!row) return { title: "Chapter not found" };
  return { title: `${row.manga_title} · Chapter ${row.number}`, description: row.summary ?? `Read ${row.manga_title}.` };
}

export default async function CommunityChapterPage({ params }: { params: Promise<{ id: string; chapterId: string }> }) {
  const { id, chapterId } = await params;
  const mangaId = Number(id);
  const user = await getSessionUser();
  const row = await get<Row>(
    `SELECT c.id, c.manga_id, c.number, c.title, c.summary, c.pages, c.published,
            m.title AS manga_title, m.published AS manga_published, m.origin, m.owner_id
     FROM manga_chapters c JOIN manga m ON m.id = c.manga_id
     WHERE c.id = ? AND c.manga_id = ?`,
    chapterId,
    mangaId,
  );
  if (!row || row.origin !== "community") notFound();
  const isOwner = Boolean(user && row.owner_id === user.id);
  if (!isOwner && (Number(row.published) !== 1 || Number(row.manga_published) !== 1)) notFound();
  if (!user) {
    return (
      <main className="panel mx-auto my-12 max-w-lg p-8 text-center" data-testid="community-reader-sign-in">
        <LockKeyhole className="mx-auto h-7 w-7 text-[#fbbf24]" />
        <h1 className="display mt-3 text-2xl">Sign in to read this chapter.</h1>
        <p className="mt-2 text-[0.8rem] text-[#8b8b9e]">Published community pages are readable by signed-in members.</p>
        <Link href={`/login?next=/manga/${mangaId}/chapter/${chapterId}`} className="btn btn-primary btn-sm mt-4">Sign in</Link>
      </main>
    );
  }
  const pages = parsePages(row.pages);
  if (!pages.length) {
    return (
      <main className="panel mx-auto my-12 max-w-lg p-8 text-center">
        <BookOpen className="mx-auto h-7 w-7 text-[#6f7083]" />
        <h1 className="display mt-3 text-2xl">{row.manga_title}</h1>
        <p className="mt-2 text-[0.8rem] text-[#8b8b9e]">This chapter has no pages yet.</p>
        <Link href={`/manga/${mangaId}`} className="btn btn-sm mt-4">Back to the series</Link>
      </main>
    );
  }
  return (
    <CommunityReader
      mangaId={mangaId}
      mangaTitle={row.manga_title}
      chapterId={row.id}
      chapterNumber={Number(row.number)}
      chapterTitle={row.title}
      summary={row.summary ?? ""}
      pages={pages}
    />
  );
}
