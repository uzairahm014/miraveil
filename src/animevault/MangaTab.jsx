import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  Filter,
  Heart,
  Library,
  List,
  Maximize,
  MessageCircle,
  Search,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { emitMediaActivity, emitPlatformTask } from "./platformState";
import {
  getDownloadOptions,
  getManga,
  getMangaDexChapters,
  getMangaDexPages,
  MANGA_GENRES,
  MANGA_LANGUAGES,
  resolveReadableManga,
  searchManga,
} from "./mangaProvider";

const LIBRARY_KEY = "animevault:manga-library:v1";
const HISTORY_KEY = "animevault:manga-history:v1";
const SETTINGS_KEY = "animevault:manga-reader-settings:v1";
const NOTES_KEY = "animevault:manga-notes:v1";
const DEFAULT_SETTINGS = {
  direction: "auto",
  mode: "continuous",
  theme: "black",
  quality: "data",
  preload: 2,
  pageGap: 12,
  rememberPosition: true,
  autoNext: false,
  showProgress: true,
  dataSaver: false,
};

function readJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return value ?? fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing is supported as a session-only fallback.
  }
}
function titleOf(item) {
  return item?.title || item?.titleEnglish || item?.titleRomaji || "Untitled manga";
}
function statusLabel(status) {
  return String(status || "UNKNOWN").replaceAll("_", " ");
}
function formatProgress(progress) {
  if (!progress) return "Not started";
  return progress.page ? `Page ${progress.page}` : `Chapter ${progress.chapter || "—"}`;
}

function MangaCard({ item, onOpen, library }) {
  const saved = library.includes(item.id);
  return (
    <article className="manga-card">
      <button type="button" className="manga-card-main" onClick={() => onOpen(item)}>
        {item.cover ? (
          <img src={item.cover} alt="" loading="lazy" />
        ) : (
          <div className="manga-cover-placeholder">MANGA</div>
        )}
        <span className="manga-card-copy">
          <strong>{titleOf(item)}</strong>
          <small>{item.genres?.slice(0, 2).join(" · ") || item.format || "Manga"}</small>
          <small>{item.rating ? `★ ${item.rating}%` : statusLabel(item.status)}</small>
        </span>
        {saved && <Bookmark size={14} className="manga-saved-mark" fill="currentColor" />}
      </button>
    </article>
  );
}

function MangaReader({
  manga,
  chapter,
  prevChapter,
  nextChapter,
  settings,
  progress,
  onClose,
  onProgress,
  onSelectChapter,
  onOpenChapter,
  onSettings,
}) {
  const [pages, setPages] = useState([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [controls, setControls] = useState(true);
  const [zoom, setZoom] = useState(1);
  const readerRef = useRef(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const isRtl =
    settings.direction === "rtl" ||
    (settings.direction === "auto" && manga.countryOfOrigin === "JP");
  const vertical = settings.mode === "continuous" || settings.mode === "webtoon";

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setPages([]);
    setPage(0);
    getMangaDexPages(chapter?.id, { dataSaver: settings.dataSaver || settings.quality === "data" })
      .then((result) => active && setPages(result.pages || []))
      .catch(
        (reason) =>
          active && setError(reason.message || "Pages are unavailable from the provider."),
      )
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [chapter?.id, settings.dataSaver, settings.quality]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement)
        return;
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") setPage((value) => Math.max(0, value + (isRtl ? -1 : 1)));
      if (event.key === "ArrowLeft") setPage((value) => Math.max(0, value + (isRtl ? 1 : -1)));
      if (event.key === " ") setControls((value) => !value);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isRtl, onClose]);

  useEffect(() => {
    if (!pages.length) return;
    const nextPage = Math.min(page + 1, pages.length - 1);
    const image = new Image();
    image.src = pages[nextPage];
  }, [page, pages]);

  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  useEffect(() => {
    if (!pages.length || !chapter || !settings.rememberPosition) return;
    const next = { chapter: chapter.chapter, page: page + 1, updatedAt: Date.now() };
    onProgressRef.current?.(next);
  }, [chapter, page, pages.length, settings.rememberPosition]);

  useEffect(() => {
    if (!pages.length || !chapter) return;
    const savedPage = Number(progress?.chapter === chapter.chapter ? progress.page || 0 : 0);
    if (savedPage > 0) setPage(Math.min(savedPage - 1, pages.length - 1));
  }, [chapter, pages.length]);

  function go(delta) {
    setPage((value) => Math.max(0, Math.min(pages.length - 1, value + delta)));
  }
  return (
    <div className={`manga-reader manga-reader-${settings.theme}`} ref={readerRef}>
      {controls && (
        <header className="manga-reader-toolbar">
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close reader">
            <X size={17} />
          </button>
          <div className="min-w-0">
            <strong>{titleOf(manga)}</strong>
            <small>
              Chapter {chapter.chapter || "—"}
              {chapter.title ? ` · ${chapter.title}` : ""}
            </small>
          </div>
          <span className="manga-reader-counter">
            {pages.length ? `${page + 1} / ${pages.length}` : "—"}
          </span>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setZoom((value) => Math.min(2, value + 0.1))}
            aria-label="Zoom in"
          >
            +
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setZoom((value) => Math.max(0.7, value - 0.1))}
            aria-label="Zoom out"
          >
            −
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSettingsOpen((value) => !value)}
            aria-label="Reader settings"
          >
            <Sparkles size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => readerRef.current?.requestFullscreen?.()}
            aria-label="Fullscreen"
          >
            <Maximize size={15} />
          </button>
        </header>
      )}
      {controls && settingsOpen && (
        <aside className="manga-reader-settings" aria-label="Reader settings">
          <div className="manga-reader-settings-head">
            <strong>Reader settings</strong>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setSettingsOpen(false)}
              aria-label="Close reader settings"
            >
              <X size={14} />
            </button>
          </div>
          <label>
            Direction
            <select
              value={settings.direction}
              onChange={(event) => onSettings("direction", event.target.value)}
            >
              <option value="auto">Auto</option>
              <option value="ltr">LTR</option>
              <option value="rtl">RTL</option>
            </select>
          </label>
          <label>
            Mode
            <select
              value={settings.mode}
              onChange={(event) => onSettings("mode", event.target.value)}
            >
              <option value="continuous">Continuous</option>
              <option value="page">Single page</option>
              <option value="webtoon">Webtoon</option>
            </select>
          </label>
          <label>
            Theme
            <select
              value={settings.theme}
              onChange={(event) => onSettings("theme", event.target.value)}
            >
              <option value="black">Black</option>
              <option value="dark">Dark grey</option>
              <option value="light">Light</option>
              <option value="sepia">Sepia</option>
            </select>
          </label>
          <label>
            Page gap
            <input
              type="range"
              min="0"
              max="32"
              value={settings.pageGap}
              onChange={(event) => onSettings("pageGap", Number(event.target.value))}
            />
          </label>
          <label className="manga-reader-check">
            <input
              type="checkbox"
              checked={settings.dataSaver}
              onChange={(event) => onSettings("dataSaver", event.target.checked)}
            />{" "}
            Data saver
          </label>
          <label className="manga-reader-check">
            <input
              type="checkbox"
              checked={settings.rememberPosition}
              onChange={(event) => onSettings("rememberPosition", event.target.checked)}
            />{" "}
            Remember position
          </label>
        </aside>
      )}
      {loading && <div className="manga-reader-state">Loading authorized pages…</div>}
      {error && (
        <div className="manga-reader-state">
          <strong>Reader unavailable</strong>
          <p>{error}</p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap", marginTop: 10 }}>
            {nextChapter && (
              <button type="button" className="btn-primary-sm" onClick={() => onSelectChapter?.(nextChapter)}>
                Try Chapter {nextChapter.chapter || "next"} <ChevronRight size={12} />
              </button>
            )}
            <a href={chapter.externalUrl} target="_blank" rel="noreferrer" className="btn-ghost">
              Open provider chapter <ExternalLink size={12} />
            </a>
          </div>
        </div>
      )}
      {!loading && !error && pages.length === 0 && (
        <div className="manga-reader-state">
          <strong>No readable pages</strong>
          <p>
            The provider reports this chapter exists but exposes no page files. Try another chapter
            or open the provider source below.
          </p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap", marginTop: 10 }}>
            {nextChapter && (
              <button type="button" className="btn-primary-sm" onClick={() => onSelectChapter?.(nextChapter)}>
                Try Chapter {nextChapter.chapter || "next"} <ChevronRight size={12} />
              </button>
            )}
            <a href={chapter.externalUrl} target="_blank" rel="noreferrer" className="btn-ghost">
              Open provider chapter <ExternalLink size={12} />
            </a>
          </div>
        </div>
      )}
      {!loading && !error && vertical && pages.length > 0 && (
        <div
          className="manga-reader-pages manga-reader-pages-vertical"
          onClick={() => setControls((value) => !value)}
        >
          {pages.map((url, index) => (
            <img
              key={url}
              src={url}
              alt={`Page ${index + 1} of ${pages.length}`}
              loading={index < 2 ? "eager" : "lazy"}
              referrerPolicy="no-referrer"
              style={{ maxWidth: `${100 * zoom}%`, marginBottom: settings.pageGap }}
              onLoad={() => index === page && setPage(index)}
            />
          ))}
        </div>
      )}
      {!loading && !error && !vertical && pages.length > 0 && (
        <div
          className="manga-reader-pages manga-reader-pages-single"
          onClick={() => setControls((value) => !value)}
        >
          <img
            src={pages[page]}
            alt={`Page ${page + 1} of ${pages.length}`}
            referrerPolicy="no-referrer"
            style={{ maxWidth: `${100 * zoom}%` }}
          />
        </div>
      )}
      {!loading && !error && controls && pages.length > 0 && !vertical && (
        <div className="manga-reader-nav">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => go(isRtl ? 1 : -1)}
            disabled={page === 0}
          >
            <ChevronLeft size={14} /> Previous
          </button>
          <input
            aria-label="Reader page"
            type="range"
            min="0"
            max={pages.length - 1}
            value={page}
            onChange={(event) => setPage(Number(event.target.value))}
          />
          <button
            type="button"
            className="btn-ghost"
            onClick={() => go(isRtl ? -1 : 1)}
            disabled={page >= pages.length - 1}
          >
            Next <ChevronRight size={14} />
          </button>
        </div>
      )}
      {!loading && !error && controls && pages.length > 0 && (
        <div className="manga-reader-footer">
          <span>
            {isRtl ? "RTL" : "LTR"} · {vertical ? "Continuous" : "Page"}
          </span>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {prevChapter && (
              <button type="button" className="btn-ghost" onClick={() => onSelectChapter?.(prevChapter)}>
                <ChevronLeft size={12} /> Ch {prevChapter.chapter || "prev"}
              </button>
            )}
            {nextChapter && (
              <button type="button" className="btn-ghost" onClick={() => onSelectChapter?.(nextChapter)}>
                Ch {nextChapter.chapter || "next"} <ChevronRight size={12} />
              </button>
            )}
            <button type="button" className="btn-ghost" onClick={() => onOpenChapter?.(chapter)}>
              Provider source <ExternalLink size={12} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MangaDetail({
  manga,
  library,
  onToggleLibrary,
  history,
  onRead,
  onOpenManga,
  onBack,
  language,
  onLanguage,
}) {
  const [chapters, setChapters] = useState({ items: [], total: 0, hasNextPage: false });
  const [source, setSource] = useState(null);
  const [activeSourceId, setActiveSourceId] = useState("");
  const [chapterOrder, setChapterOrder] = useState("asc");
  const [loadingChapters, setLoadingChapters] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [chapterQuery, setChapterQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [chapterError, setChapterError] = useState("");
  const saved = library.includes(manga.id);
  const progress = history[manga.id];
  const candidateTitles = useMemo(
    () =>
      Array.from(
        new Set(
          [
            manga.titleEnglish,
            manga.titleRomaji,
            titleOf(manga),
            ...(manga.alternateTitles || []),
          ].filter(Boolean),
        ),
      ),
    [manga],
  );
  useEffect(() => {
    let active = true;
    setLoadingChapters(true);
    setChapterError("");
    setSource(null);
    setActiveSourceId("");
    resolveReadableManga(candidateTitles, { language })
      .then((resolved) => {
        if (!active) return null;
        setSource(resolved);
        const sid = resolved?.source?.id || "";
        setActiveSourceId(sid);
        return resolved
          ? getMangaDexChapters(sid, {
              language: resolved.language,
              order: chapterOrder,
              hostedOnly: true,
            })
          : { items: [], total: 0, hasNextPage: false };
      })
      .then((result) => active && result && setChapters(result))
      .catch((reason) => {
        if (active) {
          setChapters({ items: [], total: 0, hasNextPage: false });
          setChapterError(reason?.message || "Failed to load chapters from MangaDex.");
        }
      })
      .finally(() => active && setLoadingChapters(false));
    return () => {
      active = false;
    };
  }, [language, candidateTitles, chapterOrder]);

  async function switchEdition(nextId, nextLang) {
    if (!nextId) return;
    setActiveSourceId(nextId);
    setLoadingChapters(true);
    setChapterError("");
    try {
      const result = await getMangaDexChapters(nextId, {
        language: nextLang || source?.language || language,
        order: chapterOrder,
        hostedOnly: true,
      });
      setChapters(result);
    } catch (reason) {
      setChapters({ items: [], total: 0, hasNextPage: false });
      setChapterError(reason?.message || "Failed to load chapters for this edition.");
    } finally {
      setLoadingChapters(false);
    }
  }

  async function loadMoreChapters() {
    if (!activeSourceId || loadingMore || !chapters.hasNextPage) return;
    setLoadingMore(true);
    try {
      const next = await getMangaDexChapters(activeSourceId, {
        language: source?.language || language,
        offset: chapters.items.length,
        order: chapterOrder,
        hostedOnly: true,
      });
      setChapters((prev) => ({
        items: [...prev.items, ...next.items],
        total: next.total || prev.total,
        hasNextPage: next.hasNextPage,
      }));
      setShowAll(true);
    } catch (reason) {
      setChapterError(reason?.message || "Failed to load more chapters.");
    } finally {
      setLoadingMore(false);
    }
  }

  const filteredChapters = chapters.items.filter((item) =>
    `${item.chapter} ${item.title}`.toLowerCase().includes(chapterQuery.toLowerCase()),
  );
  const visibleChapters = filteredChapters.slice(0, showAll ? filteredChapters.length : 30);
  return (
    <section className="manga-detail">
      <button type="button" className="btn-ghost manga-back" onClick={onBack}>
        <ChevronLeft size={14} /> Back to Manga
      </button>
      <div className="manga-detail-hero">
        {manga.cover ? (
          <img src={manga.cover} alt="" />
        ) : (
          <div className="manga-cover-placeholder">MANGA</div>
        )}
        <div>
          <p className="mono-label text-cyan-200">
            {manga.provider.toUpperCase()} · {statusLabel(manga.status)}
          </p>
          <h1>{titleOf(manga)}</h1>
          <p className="manga-alt-titles">{manga.alternateTitles?.slice(0, 4).join(" · ")}</p>
          <p className="manga-description">
            {manga.description || "No synopsis is available from the metadata provider."}
          </p>
          <div className="manga-chip-row">
            {(manga.genres || []).map((genre) => (
              <span key={genre}>{genre}</span>
            ))}
          </div>
          <div className="manga-stat-row">
            <span>★ {manga.rating || "—"}</span>
            <span>{manga.chapters || "—"} chapters</span>
            <span>{manga.volumes || "—"} volumes</span>
            <span>{manga.popularity || 0} popularity</span>
          </div>
          <div className="manga-actions">
            <button
              type="button"
              className="btn-primary-sm"
              onClick={() => {
                const target =
                  chapters.items.find((item) => item.chapter === progress?.chapter) ||
                  chapters.items[0] ||
                  null;
                onRead(target, chapters.items);
              }}
            >
              <BookOpenIcon /> {progress ? "Continue reading" : "Start reading"}
            </button>
            <button
              type="button"
              className={`btn-ghost ${saved ? "text-red" : ""}`}
              onClick={() => onToggleLibrary(manga)}
            >
              {saved ? <Heart size={14} fill="currentColor" /> : <Heart size={14} />}{" "}
              {saved ? "In library" : "Add to library"}
            </button>
            <a className="btn-ghost" href={manga.providerUrl} target="_blank" rel="noreferrer">
              <ExternalLink size={14} /> Source
            </a>
          </div>
        </div>
      </div>
      <div className="manga-detail-toolbar">
        <label>
          Language
          <select value={language} onChange={(event) => onLanguage(event.target.value)}>
            {MANGA_LANGUAGES.map(([id, label]) => (
              <option value={id} key={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Order
          <select value={chapterOrder} onChange={(event) => setChapterOrder(event.target.value)}>
            <option value="asc">Chapter 1 → Latest</option>
            <option value="desc">Latest → Chapter 1</option>
          </select>
        </label>
        {source?.alternates?.length > 1 && (
          <label>
            Edition
            <select
              value={activeSourceId}
              onChange={(event) => {
                const alt = source.alternates.find((a) => a.id === event.target.value);
                switchEdition(event.target.value, alt?.language);
              }}
            >
              {source.alternates.map((alt) => (
                <option value={alt.id} key={alt.id}>
                  {alt.title} ({alt.chapterCount} ch)
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="manga-chapter-search">
          <Search size={14} />
          <input
            value={chapterQuery}
            onChange={(event) => setChapterQuery(event.target.value)}
            placeholder="Search chapters…"
            aria-label="Search chapters"
          />
        </div>
      </div>
      <div className="manga-chapters">
        <div className="flex items-center justify-between gap-3">
          <h2>
            Chapters{" "}
            <small>{loadingChapters ? "Loading…" : `${chapters.total} from MangaDex`}</small>
          </h2>
          <span className="mono-label text-dim">Read pages are provider-hosted</span>
        </div>
        {/* MangaDex is a scanlation site: it publishes no Japanese chapters at
            all, and only partial coverage in many other languages. When the
            selected language has nothing, say which language is really being
            served instead of showing an empty list. */}
        {!loadingChapters && source?.fellBack ? (
          <p className="manga-empty" role="status">
            MangaDex has no{" "}
            <strong>{MANGA_LANGUAGES.find(([id]) => id === language)?.[1] || language}</strong>{" "}
            chapters for this title, so these are the{" "}
            <strong>{source.language.toUpperCase()}</strong> ones. Switch the language selector to
            see what each language actually has.
          </p>
        ) : null}
        {!loadingChapters && chapterError ? (
          <p className="manga-empty" role="alert">
            {chapterError}
          </p>
        ) : !loadingChapters && !visibleChapters.length ? (
          <p className="manga-empty">
            No chapters are available in this language from the current provider.
          </p>
        ) : (
          visibleChapters.map((item) => (
            <button
              type="button"
              className="manga-chapter-row"
              key={item.id}
              onClick={() => onRead(item, chapters.items)}
            >
              <span>
                <strong>Chapter {item.chapter || "—"}</strong>
                <small>
                  {item.title || "Untitled"} · {item.language.toUpperCase()} · {item.pages || "—"}{" "}
                  pages
                </small>
              </span>
              <span>
                <small>{item.group}</small>
                <ChevronRight size={14} />
              </span>
            </button>
          ))
        )}
        {filteredChapters.length > 30 && (
          <button
            type="button"
            className="btn-ghost manga-show-more"
            onClick={() => setShowAll((value) => !value)}
          >
            {showAll ? "Show less" : `Show all ${filteredChapters.length} loaded`}
          </button>
        )}
        {chapters.hasNextPage && (
          <button
            type="button"
            className="btn-primary-sm manga-show-more"
            style={{ marginLeft: 8 }}
            disabled={loadingMore}
            onClick={loadMoreChapters}
          >
            {loadingMore
              ? "Loading more…"
              : `Load more chapters (${chapters.items.length} / ${chapters.total})`}
          </button>
        )}
      </div>
      <div className="manga-detail-grid">
        <div>
          <h2>Characters & staff</h2>
          <div className="manga-people">
            {[...(manga.characters || []), ...(manga.staff || [])].slice(0, 12).map((person) => (
              <span key={`${person.id}-${person.role}`}>
                <strong>{person.name?.full}</strong>
                <small>{person.role}</small>
              </span>
            ))}
          </div>
        </div>
        <div>
          <h2>Related manga</h2>
          <div className="manga-related">
            {(manga.relations || []).slice(0, 6).map((item) => (
              <button type="button" key={item.id} onClick={() => onOpenManga?.(item)}>
                {titleOf(item)} · {item.relation}
              </button>
            ))}
          </div>
          <h2 className="mt-5">Confirmed anime adaptations</h2>
          <div className="manga-related">
            {(manga.relatedAnime || []).slice(0, 6).map((item) => (
              <a key={item.id} href={item.providerUrl} target="_blank" rel="noreferrer">
                {item.title} · {item.relation}
              </a>
            ))}
            {!manga.relatedAnime?.length && (
              <small className="text-dim">No confirmed Anime relation in AniList metadata.</small>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
function BookOpenIcon() {
  return <span aria-hidden="true">▣</span>;
}

export default function MangaTab({ initialQuery = "" }) {
  const [subtab, setSubtab] = useState("Manga Home");
  const [query, setQuery] = useState(() => initialQuery.trim());
  const [searchInput, setSearchInput] = useState(() => initialQuery.trim());
  const [results, setResults] = useState([]);
  const [page, setPage] = useState(1);
  const [pageInfo, setPageInfo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [library, setLibrary] = useState(() => readJson(LIBRARY_KEY, []));
  const [libraryItems, setLibraryItems] = useState(() => readJson(`${LIBRARY_KEY}:items`, {}));
  const [history, setHistory] = useState(() => readJson(HISTORY_KEY, {}));
  const [settings, setSettings] = useState(() => ({
    ...DEFAULT_SETTINGS,
    ...readJson(SETTINGS_KEY, {}),
  }));
  const [notes, setNotes] = useState(() => readJson(NOTES_KEY, {}));
  const [language, setLanguage] = useState(() => readJson("animevault:manga-language:v1", "en"));
  const [genre, setGenre] = useState("");
  const [status, setStatus] = useState("");
  const [readerChapter, setReaderChapter] = useState(null);
  const [readerChapterList, setReaderChapterList] = useState([]);

  const subtabs = [
    "Manga Home",
    "Browse",
    "Discover",
    "Trending",
    "Popular",
    "New Releases",
    "Recently Updated",
    "Latest Chapters",
    "Complete Series",
    "Ongoing",
    "Finished",
    "Recommended",
    "For You",
    "Most Read",
    "Highest Rated",
    "Most Saved",
    "Hidden Gems",
    "Staff Picks",
    "Seasonal",
    "Genres",
    "Authors",
    "Characters",
    "Volumes",
    "Chapters",
    "Collections",
    "Bookmarks",
    "Reading History",
    "Continue Reading",
    "My Library",
    "Downloads",
    "Offline Reading",
    "Favorites",
    "Reading Lists",
    "Notes",
    "Reviews",
    "Community",
    "Related Anime",
    "Manhwa",
    "Manhua",
    "Webtoons",
    "Comics",
    "One-shots",
    "Official Releases",
    "Free-to-read",
    "Licensed",
    "Public Domain",
    "Creator Works",
  ];

  useEffect(() => {
    writeJson(LIBRARY_KEY, library);
  }, [library]);
  useEffect(() => {
    writeJson(`${LIBRARY_KEY}:items`, libraryItems);
  }, [libraryItems]);
  useEffect(() => {
    writeJson(HISTORY_KEY, history);
  }, [history]);
  useEffect(() => {
    writeJson(SETTINGS_KEY, settings);
  }, [settings]);
  useEffect(() => {
    writeJson(NOTES_KEY, notes);
  }, [notes]);
  useEffect(() => {
    writeJson("animevault:manga-language:v1", language);
  }, [language]);

  async function load(nextQuery = query, nextPage = page, nextSubtab = subtab) {
    setLoading(true);
    setError("");
    try {
      let sort = "POPULARITY_DESC";
      let nextCountry = "";
      let nextFormat = "";
      let nextStatus = status;
      if (nextSubtab === "Highest Rated") sort = "SCORE_DESC";
      else if (nextSubtab === "New Releases") sort = "START_DATE_DESC";
      else if (nextSubtab === "Recently Updated" || nextSubtab === "Latest Chapters")
        sort = "UPDATED_AT_DESC";
      else if (nextSubtab === "Trending" || nextSubtab === "Most Read") sort = "TRENDING_DESC";
      else if (nextSubtab === "Most Saved" || nextSubtab === "Staff Picks")
        sort = "FAVOURITES_DESC";
      if (nextSubtab === "Manhwa" || nextSubtab === "Webtoons") nextCountry = "KR";
      else if (nextSubtab === "Manhua") nextCountry = "CN";
      else if (nextSubtab === "One-shots") nextFormat = "ONE_SHOT";
      if (!nextStatus) {
        if (nextSubtab === "Ongoing") nextStatus = "RELEASING";
        else if (nextSubtab === "Finished" || nextSubtab === "Complete Series")
          nextStatus = "FINISHED";
      }
      const result = await searchManga({
        query: nextQuery,
        page: nextPage,
        sort,
        genre,
        status: nextStatus,
        countryOfOrigin: nextCountry,
        format: nextFormat,
      });
      setResults(result.items);
      setPageInfo(result.pageInfo);
    } catch (reason) {
      setError(reason.message || "Manga provider unavailable.");
      setResults([]);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    const nextQuery = initialQuery.trim();
    setQuery(nextQuery);
    setSearchInput(nextQuery);
    load(nextQuery, 1, "Manga Home");
  }, [initialQuery]);
  useEffect(() => {
    if (subtab !== "Manga Home") load(query, 1, subtab);
  }, [subtab, genre, status]);

  function submitSearch(event) {
    event.preventDefault();
    setQuery(searchInput.trim());
    setPage(1);
    load(searchInput.trim(), 1, subtab);
  }
  async function openItem(item) {
    setSelected(item);
    setDetail(null);
    try {
      setDetail(await getManga(item.id));
    } catch (reason) {
      setError(reason.message || "Manga details unavailable.");
    }
  }
  function openLibraryItem(item) {
    if (item) openItem(item);
  }
  function toggleLibrary(item) {
    setLibrary((items) =>
      items.includes(item.id) ? items.filter((id) => id !== item.id) : [item.id, ...items],
    );
    setLibraryItems((items) => {
      const next = { ...items };
      if (next[item.id]) delete next[item.id];
      else next[item.id] = item;
      return next;
    });
  }
  function saveProgress(manga, next) {
    setHistory((items) => ({
      ...items,
      [manga.id]: { ...next, title: titleOf(manga), cover: manga.cover, updatedAt: Date.now() },
    }));
  }
  function updateSettings(key, value) {
    setSettings((current) => ({ ...current, [key]: value }));
  }
  function startReading(chapter, list = []) {
    if (!detail) return;
    if (!chapter) {
      setError("No readable chapters found for this title in the selected language.");
      return;
    }
    if (Array.isArray(list) && list.length) setReaderChapterList(list);
    setReaderChapter(chapter);
    emitMediaActivity({
      id: `manga-read-${detail.id}`,
      label: "Manga reading",
      detail: `${titleOf(detail)} · Chapter ${chapter.chapter}`,
      status: "active",
      view: "manga",
      media: { id: detail.id, title: titleOf(detail) },
    });
  }
  function closeReader() {
    setReaderChapter(null);
  }

  if (readerChapter && detail) {
    const idx = readerChapterList.findIndex((item) => item.id === readerChapter.id);
    const prevChapter = idx > 0 ? readerChapterList[idx - 1] : null;
    const nextChapter =
      idx >= 0 && idx < readerChapterList.length - 1 ? readerChapterList[idx + 1] : null;
    return (
      <MangaReader
        manga={detail}
        chapter={readerChapter}
        prevChapter={prevChapter}
        nextChapter={nextChapter}
        settings={settings}
        progress={history[detail.id]}
        onClose={closeReader}
        onProgress={(next) => saveProgress(detail, next)}
        onSelectChapter={(ch) => setReaderChapter(ch)}
        onSettings={updateSettings}
        onOpenChapter={(chapter) =>
          window.open(chapter.externalUrl, "_blank", "noopener,noreferrer")
        }
      />
    );
  }
  if (detail)
    return (
      <main className="manga-shell">
        <MangaDetail
          manga={detail}
          library={library}
          onToggleLibrary={toggleLibrary}
          history={history}
          onRead={startReading}
          onOpenManga={openLibraryItem}
          onBack={() => {
            setDetail(null);
            setSelected(null);
          }}
          language={language}
          onLanguage={setLanguage}
        />
      </main>
    );

  const progressItems = Object.entries(history).map(([id, item]) => ({ ...item, id }));
  const displayed = [
    "My Library",
    "Bookmarks",
    "Favorites",
    "Continue Reading",
    "Reading History",
  ].includes(subtab)
    ? Object.values(libraryItems).filter((item) => library.includes(item.id) || history[item.id])
    : results;
  return (
    <main className="manga-shell">
      <section className="manga-hero">
        <div>
          <p className="mono-label text-cyan-200">VOL.42 // MANGA · MANHWA · MANHUA</p>
          <h1>
            Read beyond the <span>frame.</span>
          </h1>
          <p>
            Real manga metadata from AniList, with chapter availability resolved from the public
            MangaDex API. AnimeVault never invents series, chapters, translations, or offline files.
          </p>
          <form onSubmit={submitSearch} className="manga-search">
            <Search size={16} />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search manga, manhwa, authors, genres…"
              aria-label="Search manga"
            />
            <button type="submit" className="btn-primary-sm">
              Search
            </button>
          </form>
        </div>
        <div className="manga-hero-mark">
          MANGA
          <br />
          <span>VAULT</span>
        </div>
      </section>
      <div className="manga-subtabs">
        {subtabs.map((item) => (
          <button
            type="button"
            key={item}
            className={subtab === item ? "active" : ""}
            onClick={() => setSubtab(item)}
          >
            {item}
          </button>
        ))}
      </div>
      <section className="manga-controls">
        <div className="manga-control-label">
          <Filter size={14} /> Real provider filters
        </div>
        <select
          value={genre}
          onChange={(event) => setGenre(event.target.value)}
          aria-label="Filter manga by genre"
        >
          <option value="">All genres</option>
          {MANGA_GENRES.map((item) => (
            <option value={item} key={item}>
              {item}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          aria-label="Filter manga by status"
        >
          <option value="">Any status</option>
          <option value="FINISHED">Finished</option>
          <option value="RELEASING">Ongoing</option>
          <option value="NOT_YET_RELEASED">Upcoming</option>
        </select>
        <select
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
          aria-label="Manga language"
        >
          <option value="">All available languages</option>
          {MANGA_LANGUAGES.map(([id, label]) => (
            <option value={id} key={id}>
              {label}
            </option>
          ))}
        </select>
      </section>
      {error && (
        <div className="manga-notice" role="status">
          {error}
        </div>
      )}
      {(subtab === "Manga Home" || subtab === "Discover") && (
        <section className="manga-feature-row">
          <div>
            <p className="mono-label text-red">MANGA OF THE DAY</p>
            <h2>Actual provider data, no filler</h2>
            <p>
              Use Search, Browse, and provider metadata to discover titles. Reading pages only
              appear after a real chapter source responds.
            </p>
            <button type="button" className="btn-ghost" onClick={() => setSubtab("Trending")}>
              Explore trending <ChevronRight size={14} />
            </button>
          </div>
          <div className="manga-feature-stat">
            <Star size={20} />
            <strong>{pageInfo?.total || "—"}</strong>
            <small>available provider results</small>
          </div>
        </section>
      )}
      {subtab === "Notes" && (
        <section className="manga-notes-panel">
          <h2>Private manga notes</h2>
          <p>Notes are kept in this browser and never sent to a provider.</p>
          {progressItems.map((item) => (
            <textarea
              key={item.id}
              value={notes[item.id] || ""}
              onChange={(event) =>
                setNotes((current) => ({ ...current, [item.id]: event.target.value }))
              }
              placeholder={`Note for ${item.title || "manga"}…`}
            />
          ))}
        </section>
      )}
      {loading ? (
        <div className="manga-empty">Querying AniList…</div>
      ) : !displayed.length ? (
        <div className="manga-empty">
          <BookOpenIcon />
          {subtab === "Downloads" || subtab === "Offline Reading"
            ? "Offline manga is unavailable unless an authorized file provider is configured."
            : "No provider results match this view."}
        </div>
      ) : (
        <section className="manga-grid">
          {displayed.map((item) => (
            <MangaCard item={item} key={item.id} onOpen={openItem} library={library} />
          ))}
        </section>
      )}
      {pageInfo && (
        <nav className="manga-pagination" aria-label="Manga pages">
          <button
            type="button"
            className="btn-ghost"
            disabled={page <= 1}
            onClick={() => {
              const next = page - 1;
              setPage(next);
              load(query, next, subtab);
            }}
          >
            <ChevronLeft size={14} /> Previous
          </button>
          <span>
            Page {page} of {pageInfo.lastPage || page}
          </span>
          <button
            type="button"
            className="btn-ghost"
            disabled={!pageInfo.hasNextPage}
            onClick={() => {
              const next = page + 1;
              setPage(next);
              load(query, next, subtab);
            }}
          >
            Next <ChevronRight size={14} />
          </button>
        </nav>
      )}
    </main>
  );
}

export { getDownloadOptions };
