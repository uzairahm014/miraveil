"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  Columns2,
  FolderOpen,
  Maximize2,
  Minimize2,
  MoveHorizontal,
  Rows3,
  Square,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { recordActivity } from "@/lib/activity-client";
import {
  deleteLocalBook,
  imagesToPages,
  isArchiveName,
  listLocalBooks,
  naturalSort,
  pageLabel,
  parseArchiveFile,
  readLocalProgress,
  saveLocalBook,
  unsupportedReason,
  writeLocalProgress,
  type LocalBook,
} from "@/lib/manga";

type Mode = "vertical" | "single" | "double";
type PageBlob = { name: string; blob: Blob };

const MAX_FILE = 220 * 1024 * 1024;

function baseName(name: string) {
  return name.replace(/\.[^.]+$/, "");
}

export default function MangaReader({
  initialMangaId,
  initialTitle,
  signedIn,
  initialArchiveUrl,
  initialChapterId,
  initialChapterNumber,
  initialChapterTitle,
  initialPageCount,
}: {
  initialMangaId: number | null;
  initialTitle: string;
  signedIn: boolean;
  initialArchiveUrl: string;
  initialChapterId: string;
  initialChapterNumber: number;
  initialChapterTitle: string;
  initialPageCount: number;
}) {
  const [books, setBooks] = useState<LocalBook[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pages, setPages] = useState<PageBlob[]>([]);
  const [urls, setUrls] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [mode, setMode] = useState<Mode>("vertical");
  const [rtl, setRtl] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [brightness, setBrightness] = useState(1);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "local">("idle");
  const [bookmarks, setBookmarks] = useState<{ chapter: string; page: number; createdAt?: string }[]>([]);
  const [bookmarkBusy, setBookmarkBusy] = useState(false);

  const shellRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pageRefs = useRef<(HTMLImageElement | null)[]>([]);
  const didAutoOpen = useRef(false);
  const didOpenRemote = useRef(false);
  const suppressScroll = useRef(false);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countedPages = useRef(new Set<string>());

  const activeBook = useMemo(() => books.find((book) => book.id === activeId) ?? null, [books, activeId]);

  const relevantBooks = useMemo(() => {
    const sorted = naturalSort(books, (book) => book.chapter || book.fileName);
    if (initialMangaId) return sorted.filter((book) => book.mangaId === initialMangaId);
    if (initialTitle) {
      const wanted = initialTitle.toLowerCase();
      return sorted.filter((book) => book.title.toLowerCase() === wanted);
    }
    return sorted;
  }, [books, initialMangaId, initialTitle]);

  const openBook = useCallback(async (book: LocalBook) => {
    setLoading(true);
    setMessage(null);
    setActiveId(book.id);
    setPages([]);
    setPage(0);
    suppressScroll.current = true;
    if (scrollTimer.current) clearTimeout(scrollTimer.current);
    try {
      let parsed: PageBlob[] = [];
      if (book.kind === "archive" && book.blob) {
        const file = new File([book.blob], book.fileName, { type: "application/zip" });
        parsed = (await parseArchiveFile(file)).pages;
      } else if (book.images?.length) {
        parsed = book.images.map((blob, index) => ({
          name: blob instanceof File ? blob.name : `page-${index + 1}`,
          blob,
        }));
      }
      if (!parsed.length) {
        setMessage({ kind: "error", text: "That file holds no readable images." });
        setPages([]);
        return;
      }
      const saved = readLocalProgress(book.id);
      let savedPage = saved?.page ?? 0;
      if (signedIn && book.mangaId) {
        try {
          const response = await fetch("/api/manga/progress");
          if (response.ok) {
            const data = (await response.json()) as {
              progress?: { manga_id: number; chapter_id: string | null; page: number }[];
            };
            const remote = data.progress?.find(
              (row) =>
                row.manga_id === book.mangaId &&
                (!book.chapterId || !row.chapter_id || row.chapter_id === book.chapterId),
            );
            // The account is the source of truth, so moving backward on another
            // device also restores here. Local progress is only a fallback.
            if (remote && Number.isFinite(remote.page)) savedPage = remote.page;
          }
        } catch {
          /* Local progress still opens the book. */
        }
      }
      const targetPage = Math.min(savedPage, parsed.length - 1);
      setPages(parsed);
      setPage(targetPage);
      // The scroll observer would read the top of a freshly opened book as page
      // 0 and overwrite synced progress. Hold it until the restored page is shown.
      scrollTimer.current = setTimeout(() => {
        pageRefs.current[targetPage]?.scrollIntoView({ block: "start" });
        suppressScroll.current = false;
      }, 350);
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "That file could not be read." });
    } finally {
      setLoading(false);
    }
  }, [signedIn]);

  useEffect(() => {
    if (!activeBook) {
      setBookmarks([]);
      return;
    }
    if (signedIn && activeBook.mangaId) {
      fetch(`/api/manga/bookmarks?mangaId=${activeBook.mangaId}`)
        .then((response) => (response.ok ? response.json() : { bookmarks: [] }))
        .then((data: { bookmarks?: { chapter: string; page: number; createdAt?: string }[] }) => setBookmarks(data.bookmarks ?? []))
        .catch(() => setBookmarks([]));
      return;
    }
    try {
      const raw = localStorage.getItem(`miraveil.manga.bookmarks.${activeBook.id}`);
      setBookmarks(raw ? (JSON.parse(raw) as { chapter: string; page: number; createdAt?: string }[]) : []);
    } catch {
      setBookmarks([]);
    }
  }, [activeBook, signedIn]);

  async function toggleBookmark() {
    if (!activeBook || bookmarkBusy) return;
    setBookmarkBusy(true);
    const current = bookmarks.find((bookmark) => bookmark.chapter === activeBook.chapter && bookmark.page === page);
    try {
      if (signedIn && activeBook.mangaId) {
        const response = await fetch("/api/manga/bookmarks", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ mangaId: activeBook.mangaId, chapter: activeBook.chapter, page }),
        });
        const data = (await response.json().catch(() => ({}))) as { saved?: boolean; error?: string };
        if (!response.ok) throw new Error(data.error ?? "Could not save the bookmark.");
        setBookmarks((items) =>
          data.saved
            ? [{ chapter: activeBook.chapter, page, createdAt: new Date().toISOString() }, ...items]
            : items.filter((item) => !(item.chapter === activeBook.chapter && item.page === page)),
        );
        setMessage({ kind: "info", text: data.saved ? "Page bookmarked and synced." : "Bookmark removed." });
      } else {
        const next = current
          ? bookmarks.filter((item) => !(item.chapter === activeBook.chapter && item.page === page))
          : [{ chapter: activeBook.chapter, page, createdAt: new Date().toISOString() }, ...bookmarks];
        setBookmarks(next);
        localStorage.setItem(`miraveil.manga.bookmarks.${activeBook.id}`, JSON.stringify(next));
        setMessage({ kind: "info", text: current ? "Bookmark removed." : "Bookmark saved on this device. Sign in to sync it." });
      }
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Could not save the bookmark." });
    } finally {
      setBookmarkBusy(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    listLocalBooks()
      .then((stored) => {
        if (!cancelled) setBooks(stored);
      })
      .catch(() => {
        if (!cancelled) setMessage({ kind: "error", text: "This browser blocked local storage. Importing will not persist after a reload." });
      });
    return () => {
      cancelled = true;
      if (scrollTimer.current) clearTimeout(scrollTimer.current);
    };
  }, []);

  useEffect(() => {
    if (initialChapterId || didAutoOpen.current || !relevantBooks.length || activeId) return;
    didAutoOpen.current = true;
    void openBook(relevantBooks[0]);
  }, [initialChapterId, relevantBooks, activeId, openBook]);

  useEffect(() => {
    if (!initialChapterId || !initialArchiveUrl || didOpenRemote.current) return;
    didOpenRemote.current = true;
    let cancelled = false;
    async function loadPublishedChapter() {
      setLoading(true);
      setMessage(null);
      try {
        const response = await fetch(initialArchiveUrl);
        if (!response.ok) {
          throw new Error(response.status === 404 ? "This chapter is private or no longer available." : "The chapter archive could not be downloaded.");
        }
        const blob = await response.blob();
        const file = new File([blob], `chapter-${initialChapterNumber || initialChapterId}.cbz`, { type: "application/zip" });
        const parsed = await parseArchiveFile(file);
        if (!parsed.pages.length) throw new Error("That chapter archive holds no readable images.");
        const book: LocalBook = {
          id: `remote:${initialChapterId}`,
          title: initialTitle || "Published manga",
          mangaId: initialMangaId,
          chapter: initialChapterNumber ? `Ch. ${initialChapterNumber}${initialChapterTitle ? ` · ${initialChapterTitle}` : ""}` : initialChapterTitle,
          chapterId: initialChapterId,
          fileName: initialChapterTitle || `Chapter ${initialChapterNumber}`,
          kind: "archive",
          blob,
          pageCount: parsed.pageCount || initialPageCount,
          updatedAt: new Date().toISOString(),
        };
        if (cancelled) return;
        setBooks((current) => [book, ...current.filter((item) => item.id !== book.id)]);
        await openBook(book);
      } catch (error) {
        if (!cancelled) {
          setLoading(false);
          setMessage({ kind: "error", text: error instanceof Error ? error.message : "The chapter could not be opened." });
        }
      }
    }
    void loadPublishedChapter();
    return () => {
      cancelled = true;
    };
  }, [initialArchiveUrl, initialChapterId, initialChapterNumber, initialChapterTitle, initialMangaId, initialPageCount, initialTitle, openBook]);

  useEffect(() => {
    const created = pages.map((item) => URL.createObjectURL(item.blob));
    setUrls(created);
    return () => created.forEach((url) => URL.revokeObjectURL(url));
  }, [pages]);

  useEffect(() => {
    if (!activeBook || !urls.length) return;
    const bookId = activeBook.id;
    const chapter = activeBook.chapter;
    const chapterId = activeBook.chapterId;
    const mangaId = activeBook.mangaId;
    const timer = setTimeout(() => {
      writeLocalProgress(bookId, page, chapter);
      setSaveState("local");
      if (signedIn && mangaId) {
        setSaveState("saving");
        fetch("/api/manga/progress", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ mangaId, chapter, chapterId, page, pages: pages.length }),
        })
          .then((response) => setSaveState(response.ok ? "saved" : "local"))
          .catch(() => setSaveState("local"));
      }
    }, 700);
    return () => clearTimeout(timer);
  }, [page, urls.length, activeBook, signedIn]);

  useEffect(() => {
    if (!activeBook || !urls.length) return;
    const key = `${activeBook.id}:${page}`;
    if (countedPages.current.has(key)) return;
    countedPages.current.add(key);
    recordActivity("page_read", `manga:${activeBook.mangaId ?? "local"}:${activeBook.chapterId ?? activeBook.id}:${page + 1}`);
  }, [activeBook, page, urls.length]);

  useEffect(() => {
    if (mode !== "vertical" || urls.length < 2) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (suppressScroll.current) return;
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) {
          const index = Number((visible.target as HTMLElement).dataset.page);
          if (Number.isFinite(index)) setPage(index);
        }
      },
      { threshold: [0.2, 0.55], rootMargin: "-8% 0px -35% 0px" },
    );
    pageRefs.current.forEach((node) => node && observer.observe(node));
    return () => observer.disconnect();
  }, [mode, urls]);

  useEffect(() => {
    const onFullscreen = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => document.removeEventListener("fullscreenchange", onFullscreen);
  }, []);

  const step = mode === "double" ? 2 : 1;

  const jump = useCallback(
    (index: number) => {
      if (!urls.length) return;
      const target = Math.max(0, Math.min(urls.length - 1, index));
      setPage(target);
      if (mode === "vertical") {
        pageRefs.current[target]?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [urls.length, mode],
  );

  const goNext = useCallback(() => jump(page + step), [jump, page, step]);
  const goPrev = useCallback(() => jump(page - step), [jump, page, step]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void shellRef.current?.requestFullscreen().catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (event.key === "f") {
        toggleFullscreen();
        return;
      }
      if (event.key === "m") {
        setMode((current) => (current === "vertical" ? "single" : current === "single" ? "double" : "vertical"));
        return;
      }
      if (mode === "vertical") return;
      if (event.key === " ") {
        event.preventDefault();
        goNext();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        if (rtl) goPrev();
        else goNext();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        if (rtl) goNext();
        else goPrev();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, rtl, goNext, goPrev, toggleFullscreen]);

  async function handleFiles(fileList: FileList | null) {
    const files = Array.from(fileList ?? []);
    if (!files.length) return;
    setMessage(null);
    const errors: string[] = [];
    const created: LocalBook[] = [];
    const now = new Date().toISOString();

    for (const file of files) {
      if (file.size > MAX_FILE) {
        errors.push(`${file.name}: larger than 220 MB.`);
        continue;
      }
      const unsupported = unsupportedReason(file.name);
      if (unsupported) {
        errors.push(`${file.name}: ${unsupported}`);
        continue;
      }
      if (!isArchiveName(file.name)) continue;
      try {
        const parsed = await parseArchiveFile(file);
        if (!parsed.pages.length) {
          errors.push(`${file.name}: no images found inside the archive.`);
          continue;
        }
        const book: LocalBook = {
          id: crypto.randomUUID(),
          title: initialTitle || baseName(file.name),
          mangaId: initialMangaId,
          chapter: baseName(file.name),
          fileName: file.name,
          kind: "archive",
          blob: file,
          pageCount: parsed.pageCount,
          updatedAt: now,
        };
        await saveLocalBook(book);
        created.push(book);
      } catch (error) {
        errors.push(`${file.name}: ${error instanceof Error ? error.message : "could not be read."}`);
      }
    }

    const images = files.filter((file) => file.type.startsWith("image/"));
    if (images.length) {
      const book: LocalBook = {
        id: crypto.randomUUID(),
        title: initialTitle || "Loose images",
        mangaId: initialMangaId,
        chapter: "Loose images",
        fileName: `${images.length} images`,
        kind: "images",
        images,
        pageCount: imagesToPages(images).length,
        updatedAt: now,
      };
      try {
        await saveLocalBook(book);
        created.push(book);
      } catch {
        errors.push("The images were read but could not be saved to local storage.");
      }
    }

    if (!created.length && !errors.length) {
      errors.push("Choose a CBZ, ZIP or image file.");
    }

    if (created.length) {
      setBooks((current) => [...created, ...current]);
      await openBook(created[0]);
      setMessage({
        kind: "info",
        text: `Imported ${created.length} chapter${created.length > 1 ? "s" : ""}. Stored only in this browser.`,
      });
    }
    if (errors.length) {
      setMessage({ kind: "error", text: errors.join(" ") });
    }
    if (inputRef.current) inputRef.current.value = "";
  }

  function onInput(event: ChangeEvent<HTMLInputElement>) {
    void handleFiles(event.target.files);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    void handleFiles(event.dataTransfer.files);
  }

  async function removeBook(book: LocalBook) {
    if (!confirm(`Delete "${book.chapter}" from this browser? This cannot be undone.`)) return;
    await deleteLocalBook(book.id).catch(() => undefined);
    setBooks((current) => current.filter((item) => item.id !== book.id));
    if (activeId === book.id) {
      setActiveId(null);
      setPages([]);
      setPage(0);
    }
  }

  const spread = useMemo(() => {
    if (!urls.length) return [] as string[];
    if (mode === "single" || mode === "vertical") return [urls[Math.min(page, urls.length - 1)]];
    const first = urls[page];
    const second = urls[page + 1];
    return second ? [first, second] : [first];
  }, [urls, page, mode]);

  const shellClass = fullscreen
    ? "fixed inset-0 z-[90] overflow-auto bg-[#05050a] p-3 sm:p-5"
    : "relative";
  const chapterBookmarks = activeBook
    ? bookmarks.filter((bookmark) => bookmark.chapter === activeBook.chapter).sort((a, b) => a.page - b.page)
    : [];
  const bookmarked = chapterBookmarks.some((bookmark) => bookmark.page === page);

  return (
    <div className="pt-2">
      <div className={shellClass} ref={shellRef}>
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <Link href={initialMangaId ? `/manga/${initialMangaId}` : "/manga"} className="btn btn-ghost btn-sm -ml-3 text-[#8b8b9e]">
              <ArrowLeft size={14} /> {initialMangaId ? "Back to manga" : "Manga library"}
            </Link>
            <h1 className="display mt-1 text-[clamp(1.6rem,3.6vw,2.6rem)]">{initialTitle || "Your reader"}</h1>
            <p className="mt-1 text-[0.76rem] text-[#8b8b9e]">
              {initialChapterId ? "Published chapter · uploaded archive" : "Local files only · CBZ, ZIP and image folders"} ·{" "}
              {saveState === "saved" ? "progress synced" : saveState === "saving" ? "saving…" : saveState === "local" ? "saved on this device" : "private by default"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn btn-sm" onClick={() => inputRef.current?.click()}>
              <Upload size={14} /> Import
            </button>
            <button className="btn btn-sm" onClick={() => setDrawer(true)}>
              <FolderOpen size={14} /> Library ({books.length})
            </button>
            {activeBook && (
              <button className="icon-btn" onClick={toggleFullscreen} aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}>
                {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              </button>
            )}
          </div>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".cbz,.zip,.cbr,.rar,.pdf,image/*"
            onChange={onInput}
            className="hidden"
            aria-label="Import manga files"
          />
        </header>

        {message && (
          <div
            className="mb-4 flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-[0.78rem]"
            style={{
              borderColor: message.kind === "error" ? "rgba(251,113,133,.4)" : "rgba(34,211,238,.3)",
              background: message.kind === "error" ? "rgba(251,113,133,.08)" : "rgba(34,211,238,.06)",
            }}
            role="status"
          >
            <span className="text-[#d5d5e2]">{message.text}</span>
            <button onClick={() => setMessage(null)} aria-label="Dismiss message" className="text-[#8b8b9e] hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}

        {(!activeBook || (!loading && urls.length === 0)) && (
          <div
            onDragOver={(event) => event.preventDefault()}
            onDrop={onDrop}
            className="panel flex flex-col items-center justify-center gap-4 px-6 py-16 text-center"
          >
            <div className="grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-white/[0.04]">
              <BookOpen size={26} className="text-[#8b8b9e]" />
            </div>
            <h2 className="display text-2xl">Drop a chapter here.</h2>
            <p className="max-w-md text-[0.84rem] leading-relaxed text-[#8b8b9e]">
              {initialChapterId
                ? "The chapter did not open. Go back to the manga page and try again, or sign in if the session expired."
                : "Import a CBZ or ZIP, or pick a folder of images. Files are unzipped in your browser and stay on this device. Miraveil never uploads them and never downloads manga from the web."}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <button className="btn btn-primary" onClick={() => inputRef.current?.click()}>
                <Upload size={14} /> Choose files
              </button>
              {books.length > 0 && (
                <button className="btn" onClick={() => setDrawer(true)}>
                  <FolderOpen size={14} /> Open a saved book
                </button>
              )}
            </div>
            <p className="text-[0.68rem] text-[#61627a]">
              CBR (RAR) and PDF are not supported yet. The importer says so instead of failing silently.
            </p>
          </div>
        )}

        {loading && (
          <div className="panel grid min-h-[45vh] place-items-center">
            <div className="flex flex-col items-center gap-3">
              <div className="eclipse-loader" />
              <p className="eyebrow">Unpacking pages</p>
            </div>
          </div>
        )}

        {activeBook && !loading && urls.length > 0 && (
          <>
            <div className="panel mb-3 flex flex-wrap items-center gap-3 p-2.5">
              <div className="flex items-center gap-1 rounded-full border border-white/10 p-1">
                {(
                  [
                    { value: "vertical", label: "Scroll", icon: Rows3 },
                    { value: "single", label: "Single", icon: Square },
                    { value: "double", label: "Double", icon: Columns2 },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = mode === item.value;
                  return (
                    <button
                      key={item.value}
                      onClick={() => setMode(item.value)}
                      className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[0.7rem]"
                      style={{
                        background: active ? "color-mix(in srgb, var(--t-accent) 20%, transparent)" : "transparent",
                        color: active ? "white" : "#8b8b9e",
                      }}
                      aria-pressed={active}
                    >
                      <Icon size={13} /> <span className="hidden sm:inline">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                className="btn btn-sm"
                onClick={() => void toggleBookmark()}
                disabled={bookmarkBusy}
                aria-pressed={bookmarked}
                title={signedIn ? "Bookmark this page and sync it" : "Bookmark this page on this device"}
              >
                <Bookmark size={13} fill={bookmarked ? "currentColor" : "none"} /> {bookmarked ? "Bookmarked" : "Bookmark page"}
              </button>

              {mode !== "vertical" && (
                <button
                  className="btn btn-sm"
                  onClick={() => setRtl((current) => !current)}
                  title="Reading direction"
                >
                  <MoveHorizontal size={13} /> {rtl ? "Right to left" : "Left to right"}
                </button>
              )}

              <label className="flex items-center gap-2 text-[0.68rem] text-[#8b8b9e]">
                Zoom
                <input
                  type="range"
                  min={0.5}
                  max={2}
                  step={0.1}
                  value={zoom}
                  onChange={(event) => setZoom(Number(event.target.value))}
                  className="w-24"
                  aria-label="Zoom"
                />
                <span className="w-9 text-right tabular-nums">{Math.round(zoom * 100)}%</span>
              </label>

              <label className="flex items-center gap-2 text-[0.68rem] text-[#8b8b9e]">
                Light
                <input
                  type="range"
                  min={0.4}
                  max={1.25}
                  step={0.05}
                  value={brightness}
                  onChange={(event) => setBrightness(Number(event.target.value))}
                  className="w-20"
                  aria-label="Brightness"
                />
              </label>

              {relevantBooks.length > 1 && (
                <select
                  className="select ml-auto"
                  value={activeBook.id}
                  onChange={(event) => {
                    const next = books.find((book) => book.id === event.target.value);
                    if (next) void openBook(next);
                  }}
                  aria-label="Chapter"
                >
                  {relevantBooks.map((book) => (
                    <option key={book.id} value={book.id}>
                      {book.chapter}
                    </option>
                  ))}
                </select>
              )}
              {relevantBooks.length === 1 && (
                <span className="ml-auto chip">{activeBook.chapter}</span>
              )}
            </div>

            {chapterBookmarks.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-white/[0.07] px-3 py-2 text-[0.66rem] text-[#8b8b9e]">
                <span className="mr-1 uppercase tracking-wider text-[#61627a]">Bookmarks</span>
                {chapterBookmarks.map((bookmark) => (
                  <button
                    key={`${bookmark.chapter}-${bookmark.page}`}
                    className="chip !px-2 !py-0.5"
                    onClick={() => jump(bookmark.page)}
                    title={`Go to page ${bookmark.page + 1}`}
                  >
                    p.{bookmark.page + 1}
                  </button>
                ))}
              </div>
            )}

            <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-black/50">
              <div
                className={`overflow-auto ${fullscreen ? "max-h-[calc(100vh-190px)]" : "max-h-[78vh]"}`}
                style={{ filter: `brightness(${brightness})` }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={onDrop}
              >
                {mode === "vertical" ? (
                  <div className="mx-auto flex w-full max-w-[940px] flex-col gap-1.5 px-1 py-2">
                    {urls.map((url, index) => (
                      <div key={`${url}-${index}`} className="flex justify-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          ref={(node) => {
                            pageRefs.current[index] = node;
                          }}
                          data-page={index}
                          src={url}
                          alt={`Page ${index + 1}`}
                          loading={index < 4 ? "eager" : "lazy"}
                          className="h-auto rounded-sm bg-[#101018]"
                          style={{ width: `${zoom * 100}%` }}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex min-h-[40vh] items-center justify-center gap-1 px-1 py-2">
                    <div
                      className="flex w-full max-w-[1200px] items-center justify-center gap-1"
                      style={{ flexDirection: rtl ? "row-reverse" : "row" }}
                    >
                      {spread.map((url) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={url}
                          src={url}
                          alt="Manga page"
                          className="h-auto max-h-[76vh] rounded-sm bg-[#101018]"
                          style={{ width: `${(mode === "double" ? 50 : 100) * zoom}%` }}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {mode !== "vertical" && urls.length > 1 && (
                <>
                  <button
                    className="group absolute inset-y-0 left-0 flex w-1/4 items-center justify-start pl-3"
                    onClick={rtl ? goNext : goPrev}
                    aria-label={rtl ? "Next page" : "Previous page"}
                  >
                    <span className="rounded-full bg-black/50 p-2 opacity-0 transition-opacity group-hover:opacity-100">
                      <ArrowLeft size={18} />
                    </span>
                  </button>
                  <button
                    className="group absolute inset-y-0 right-0 flex w-1/4 items-center justify-end pr-3"
                    onClick={rtl ? goPrev : goNext}
                    aria-label={rtl ? "Previous page" : "Next page"}
                  >
                    <span className="rounded-full bg-black/50 p-2 opacity-0 transition-opacity group-hover:opacity-100">
                      <ArrowRight size={18} />
                    </span>
                  </button>
                </>
              )}

              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center p-2">
                <div className="glass pointer-events-auto flex items-center gap-2 rounded-full px-2 py-1.5">
                  <button className="icon-btn h-8 w-8 border-0" onClick={goPrev} aria-label="Previous page" disabled={page === 0}>
                    <ArrowLeft size={14} />
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, urls.length - 1)}
                    value={Math.min(page, urls.length - 1)}
                    onChange={(event) => jump(Number(event.target.value))}
                    className="w-24 sm:w-44"
                    aria-label="Page"
                  />
                  <span className="min-w-[52px] text-center text-[0.68rem] tabular-nums text-[#c9c9d8]">
                    {pageLabel(page, urls.length)}
                  </span>
                  <button
                    className="icon-btn h-8 w-8 border-0"
                    onClick={goNext}
                    aria-label="Next page"
                    disabled={page >= urls.length - 1}
                  >
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[0.67rem] text-[#61627a]">
              <span>
                {mode === "vertical" ? "Scroll to read" : rtl ? "Right to left" : "Left to right"} ·{" "}
                <span className="text-[#8b8b9e]">Keys:</span> arrows, space, F fullscreen, M mode
              </span>
              <span>{activeBook.fileName}</span>
            </div>
          </>
        )}
      </div>

      {drawer && (
        <div className="fixed inset-0 z-[85] flex justify-end">
          <button className="absolute inset-0 bg-black/70 backdrop-blur-sm" aria-label="Close library" onClick={() => setDrawer(false)} />
          <aside className="relative flex h-full w-full max-w-sm flex-col border-l border-white/10 bg-[#08090f]">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
              <div>
                <p className="eyebrow">On this device</p>
                <h2 className="display text-lg">Local manga</h2>
              </div>
              <button className="icon-btn" onClick={() => setDrawer(false)} aria-label="Close library">
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {books.length === 0 && (
                <p className="p-4 text-center text-[0.8rem] text-[#8b8b9e]">No local chapters yet. Import a CBZ or ZIP.</p>
              )}
              {naturalSort(books, (book) => book.chapter).map((book) => (
                <div
                  key={book.id}
                  className="rounded-xl border p-3"
                  style={{ borderColor: book.id === activeId ? "color-mix(in srgb, var(--t-accent) 50%, transparent)" : "rgba(255,255,255,.07)" }}
                >
                  <button
                    className="w-full text-left"
                    onClick={() => {
                      void openBook(book);
                      setDrawer(false);
                    }}
                  >
                    <span className="block truncate text-[0.82rem]">{book.chapter}</span>
                    <span className="mt-0.5 block text-[0.65rem] text-[#61627a]">
                      {book.pageCount} pages · {book.kind === "archive" ? "CBZ/ZIP" : "images"} · {new Date(book.updatedAt).toLocaleDateString()}
                    </span>
                    {book.mangaId && <span className="mt-1 block text-[0.62rem] text-[#22d3ee]">Linked to catalogue #{book.mangaId}</span>}
                  </button>
                  <div className="mt-2 flex items-center justify-between">
                    <button className="btn btn-sm" onClick={() => { void openBook(book); setDrawer(false); }}>
                      {book.id === activeId ? <Check size={12} /> : <BookOpen size={12} />} Open
                    </button>
                    <button className="btn btn-ghost btn-sm text-[#fb7185]" onClick={() => void removeBook(book)}>
                      <Trash2 size={12} /> Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="border-t border-white/[0.07] p-3">
              <button className="btn btn-primary w-full" onClick={() => { setDrawer(false); inputRef.current?.click(); }}>
                <Upload size={14} /> Import files
              </button>
              <p className="mt-2 text-[0.64rem] leading-relaxed text-[#61627a]">
                Deleting a book removes it from this browser only. Miraveil does not keep a copy.
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
