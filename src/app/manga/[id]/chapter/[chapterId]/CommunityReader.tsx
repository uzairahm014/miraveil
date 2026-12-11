"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Bookmark, ChevronLeft, ChevronRight } from "lucide-react";
import { recordActivity } from "@/lib/activity-client";

export type CommunityPage = { url: string; description: string; dialogue: string };

export default function CommunityReader({
  mangaId,
  mangaTitle,
  chapterId,
  chapterNumber,
  chapterTitle,
  summary,
  pages,
}: {
  mangaId: number;
  mangaTitle: string;
  chapterId: string;
  chapterNumber: number;
  chapterTitle: string;
  summary: string;
  pages: CommunityPage[];
}) {
  const [page, setPage] = useState(0);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const seen = useRef(new Set<number>());
  const [zoomed, setZoomed] = useState(false);
  const [bookmarks, setBookmarks] = useState<{ chapter: string; page: number }[]>([]);
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const chapterLabel = `Ch. ${chapterNumber} · ${chapterTitle}`;
  const bookmarked = bookmarks.some((item) => item.chapter === chapterLabel && item.page === page);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!visible) return;
        const index = Number((visible.target as HTMLElement).dataset.page);
        if (!Number.isFinite(index)) return;
        setPage(index);
        if (!seen.current.has(index)) {
          seen.current.add(index);
          recordActivity("page_read", `manga:${mangaId}:chapter:${chapterId}:page:${index + 1}`);
        }
      },
      { threshold: [0.3, 0.6], rootMargin: "-10% 0px -40% 0px" },
    );
    pageRefs.current.forEach((node) => node && observer.observe(node));
    return () => observer.disconnect();
  }, [chapterId, mangaId, pages.length]);

  useEffect(() => {
    fetch(`/api/manga/bookmarks?mangaId=${mangaId}`)
      .then((response) => (response.ok ? response.json() : { bookmarks: [] }))
      .then((data: { bookmarks?: { chapter: string; page: number }[] }) => setBookmarks(data.bookmarks ?? []))
      .catch(() => setBookmarks([]));
  }, [mangaId]);

  async function toggleBookmark() {
    if (bookmarkBusy) return;
    setBookmarkBusy(true);
    try {
      const response = await fetch("/api/manga/bookmarks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mangaId, chapter: chapterLabel, page }),
      });
      const data = (await response.json().catch(() => ({}))) as { saved?: boolean };
      if (!response.ok) throw new Error("Could not save the bookmark.");
      setBookmarks((items) =>
        data.saved
          ? [{ chapter: chapterLabel, page }, ...items]
          : items.filter((item) => !(item.chapter === chapterLabel && item.page === page)),
      );
    } catch {
      /* The reader keeps working if the bookmark request fails. */
    } finally {
      setBookmarkBusy(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetch("/api/manga/progress", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mangaId,
          chapter: `Ch. ${chapterNumber} · ${chapterTitle}`,
          chapterId,
          page,
          pages: pages.length,
        }),
        keepalive: true,
      }).catch(() => undefined);
    }, 800);
    return () => clearTimeout(timer);
  }, [chapterId, chapterNumber, chapterTitle, mangaId, page, pages.length]);

  return (
    <div className="mx-auto max-w-3xl pb-14">
      <div className="sticky top-0 z-20 -mx-2 flex items-center gap-2 border-b border-white/[0.07] bg-[#08090f]/95 px-2 py-2 backdrop-blur-md">
        <Link href={`/manga/${mangaId}`} className="icon-btn" aria-label="Back to the series">
          <ArrowLeft size={16} />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[0.76rem]">{mangaTitle}</p>
          <p className="truncate text-[0.62rem] text-[#8b8b9e]">Ch. {chapterNumber} · {chapterTitle}</p>
        </div>
        <span className="chip shrink-0">{page + 1} / {pages.length}</span>
        <button
          className="chip shrink-0"
          data-testid="community-bookmark"
          aria-pressed={bookmarked}
          disabled={bookmarkBusy}
          onClick={() => void toggleBookmark()}
        >
          <Bookmark size={12} fill={bookmarked ? "currentColor" : "none"} /> {bookmarked ? "Saved" : "Bookmark"}
        </button>
        <button className="chip shrink-0" onClick={() => setZoomed((value) => !value)}>
          {zoomed ? "Fit" : "Zoom"}
        </button>
      </div>

      {summary && (
        <p className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-[0.72rem] leading-relaxed text-[#b9b9c9]">
          {summary}
        </p>
      )}

      <div className="mt-3 space-y-1">
        {pages.map((item, index) => (
          <div
            key={`${item.url}-${index}`}
            ref={(node) => { pageRefs.current[index] = node; }}
            data-page={index}
            className="overflow-hidden rounded-lg border border-white/[0.06] bg-[#0d0e15]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.url}
              alt={`${mangaTitle} chapter ${chapterNumber} page ${index + 1}`}
              className={zoomed ? "w-[150%] max-w-none" : "w-full"}
              loading={index < 3 ? "eager" : "lazy"}
            />
            {(item.description || item.dialogue) && (
              <div className="space-y-1 border-t border-white/[0.05] p-2.5 text-[0.68rem] leading-relaxed text-[#a6a6b8]">
                {item.description && <p>{item.description}</p>}
                {item.dialogue && <p className="whitespace-pre-line text-white">{item.dialogue}</p>}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-5 flex items-center justify-between gap-2">
        <button
          className="btn btn-sm"
          disabled={page === 0}
          onClick={() => pageRefs.current[Math.max(0, page - 1)]?.scrollIntoView({ behavior: "smooth", block: "start" })}
        >
          <ChevronLeft size={13} /> Previous
        </button>
        <Link href={`/manga/${mangaId}`} className="btn btn-ghost btn-sm">Series</Link>
        <button
          className="btn btn-sm"
          disabled={page >= pages.length - 1}
          onClick={() => pageRefs.current[Math.min(pages.length - 1, page + 1)]?.scrollIntoView({ behavior: "smooth", block: "start" })}
        >
          Next <ChevronRight size={13} />
        </button>
      </div>
    </div>
  );
}
