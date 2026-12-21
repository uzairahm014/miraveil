import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Star, BookOpen, ExternalLink } from "lucide-react";
import MangaFilters from "./MangaFilters";
import {
  communityManga,
  featuredManga,
  getGenres,
  listManga,
  normaliseFilters,
  SORT_OPTIONS,
} from "./queries";
import { formatCount, mangaTitle, statusLabel, type MangaSummary } from "@/lib/manga";
import { getSessionUser } from "@/lib/auth";
import { all } from "@/lib/db";
import MangaReaderHost from "@/components/animevault/MangaReaderHost";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Manga",
  description: "Search manga metadata from AniList, read your own CBZ and ZIP files, and publish creator-owned chapters.",
  alternates: { canonical: "/manga" },
  openGraph: {
    title: "Manga · Miraveil",
    description: "Search manga metadata from AniList, read your own CBZ and ZIP files, and publish creator-owned chapters.",
    type: "website",
    siteName: "Miraveil",
    url: "/manga",
    images: [{ url: "/manga/opengraph-image", width: 1200, height: 630, alt: "Miraveil manga catalogue" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Manga · Miraveil",
    description: "Search manga metadata from AniList, read your own CBZ and ZIP files, and publish creator-owned chapters.",
    images: ["/manga/opengraph-image"],
  },
};

const STATUSES = [
  { value: "NOT_YET_RELEASED", label: "Upcoming" },
  { value: "RELEASING", label: "Releasing" },
  { value: "FINISHED", label: "Finished" },
  { value: "HIATUS", label: "On hiatus" },
  { value: "CANCELLED", label: "Cancelled" },
];

function pageHref(filters: ReturnType<typeof normaliseFilters>, page: number) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.genre) params.set("genre", filters.genre);
  if (filters.status) params.set("status", filters.status);
  if (filters.sort !== "popular") params.set("sort", filters.sort);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/manga${query ? `?${query}` : ""}`;
}

function MangaCard({ manga, index }: { manga: MangaSummary; index: number }) {
  return (
    <Link href={`/manga/${manga.id}`} className="media-card group reveal" style={{ animationDelay: `${Math.min(index, 12) * 35}ms` }}>
      <div className="poster glow-ring">
        {manga.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={manga.cover} alt={`Cover of ${mangaTitle(manga)}`} loading="lazy" />
        ) : (
          <div className="grid h-full place-items-center text-xs text-[#61627a]">No cover</div>
        )}
        <div className="absolute right-2 top-2 z-[2] flex items-center gap-1 rounded-full border border-white/15 bg-black/60 px-2 py-0.5 text-[0.63rem] backdrop-blur">
          <Star size={10} className="text-[#fbbf24]" fill="currentColor" />
          {manga.score ? (manga.score / 10).toFixed(1) : "—"}
        </div>
        {manga.origin === "community" && (
          <span className="absolute left-2 top-2 z-[2] rounded-full border border-cyan-300/35 bg-cyan-300/15 px-2 py-0.5 text-[0.56rem] uppercase tracking-[0.12em] text-cyan-100 backdrop-blur">
            Community
          </span>
        )}
        <div className="poster-meta">
          <div className="flex items-center gap-1.5 text-[0.62rem] text-[#c9c9d8]">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: manga.status === "RELEASING" ? "#34d399" : "#8b8b9e" }} />
            {statusLabel(manga.status)}
            {manga.year ? <span className="text-[#8b8b9e]">· {manga.year}</span> : null}
          </div>
          <p className="mt-1 line-clamp-2 text-[0.82rem] font-medium leading-snug">{mangaTitle(manga)}</p>
          <p className="mt-0.5 text-[0.66rem] text-[#8b8b9e]">
            {manga.chapters ? `${manga.chapters} ch` : "Ongoing"}
            {manga.volumes ? ` · ${manga.volumes} vol` : ""}
          </p>
        </div>
      </div>
      <p className="mt-2 line-clamp-1 text-[0.68rem] text-[#61627a]">{manga.genres.slice(0, 2).join(" · ") || "Manga"}</p>
    </Link>
  );
}

export default async function MangaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters = normaliseFilters(params);
  const rawMode = Array.isArray(params.mode) ? params.mode[0] : params.mode;
  const hasCatalogueFilters = Boolean(filters.q || filters.genre || filters.status || params.sort || params.page);
  const viewMode = rawMode === "catalogue" || hasCatalogueFilters ? "catalogue" : "reader";
  const user = await getSessionUser();
  const publicOnly = !user;
  const [{ items, total, pages }, genres, featured, community] = await Promise.all([
    listManga({ ...filters, publicOnly }),
    getGenres(publicOnly),
    featuredManga(publicOnly),
    communityManga(8, publicOnly),
  ]);
  const currentPage = Math.min(filters.page, pages);
  const continueReading = user
    ? await all<{
        manga_id: number;
        chapter: string | null;
        chapter_id: string | null;
        page: number;
        updated_at: string;
        title: string;
        cover: string | null;
      }>(
        `SELECT p.manga_id, p.chapter, COALESCE(p.chapter_id, legacy.id) AS chapter_id,
                p.page, p.updated_at,
                COALESCE(m.title_english, m.title) AS title, m.cover
         FROM manga_progress p JOIN manga m ON m.id = p.manga_id
         LEFT JOIN LATERAL (
           SELECT c.id FROM manga_chapters c
           WHERE c.manga_id = p.manga_id AND c.published = 1 AND (
             p.chapter_id = c.id OR (
               p.chapter_id IS NULL AND (
                 p.chapter = 'Ch. ' || c.number::text || ' · ' || c.title OR
                 p.chapter = c.title OR
                 p.chapter = 'Ch. ' || c.number::text
               )
             )
           )
           ORDER BY c.number LIMIT 1
         ) legacy ON TRUE
         WHERE p.user_id = ? AND m.published = 1
         ORDER BY p.updated_at DESC LIMIT 10`,
        user.id,
      )
    : [];

  return (
    <div className="pt-4">
      <section className="relative mb-8 overflow-hidden rounded-[26px] border border-white/10">
        {featured?.banner ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={featured.banner} alt="" className="absolute inset-0 h-full w-full object-cover opacity-45" />
        ) : (
          <div className="absolute inset-0" style={{ background: "linear-gradient(120deg, rgba(139,92,246,.35), rgba(34,211,238,.16), transparent)" }} />
        )}
        <div className="absolute inset-0" style={{ background: "linear-gradient(to top, #08090f 8%, rgba(8,9,15,.55) 55%, rgba(8,9,15,.2))" }} />
        <div className="relative px-5 py-10 sm:px-9 sm:py-14">
        <p className="eyebrow">The manga library · metadata by AniList</p>
          <h1 className="display mt-3 max-w-2xl text-[clamp(2.1rem,5.4vw,4.1rem)]">
            Stories that keep <span className="serif text-gradient">the night</span> awake.
          </h1>
          <p className="mt-3 max-w-xl text-[0.88rem] leading-relaxed text-[#b9b9c9]">
            Search AniList’s manga catalogue, follow your progress, read CBZ and ZIP files you own, and publish
            creator-made chapters from Manga Studio.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {featured && (
              <Link href={`/manga/${featured.id}`} className="btn btn-primary btn-sm">
                <BookOpen size={14} /> Featured: {mangaTitle(featured)}
              </Link>
            )}
            <Link href="/manga/read" className="btn btn-sm">
              Open my reader
            </Link>
            <Link href="/studio/manga" className="btn btn-sm">
              Make your own manga
            </Link>
            <a
              href="https://anilist.co"
              target="_blank"
              rel="noreferrer noopener"
              className="btn btn-ghost btn-sm text-[#8b8b9e]"
            >
              Metadata by AniList <ExternalLink size={12} />
            </a>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/manga" className={`btn btn-sm ${viewMode === "reader" ? "btn-primary" : ""}`}>
              <BookOpen size={13} /> Read Manga (Live)
            </Link>
            <Link href="/manga?mode=catalogue" className={`btn btn-sm ${viewMode === "catalogue" ? "btn-primary" : ""}`}>
              Catalogue &amp; Local Reader
            </Link>
          </div>
        </div>
      </section>

      {viewMode === "reader" ? (
        <section className="mb-8">
          <MangaReaderHost initialQuery={filters.q || ""} />
        </section>
      ) : (
        <>

      {continueReading.length > 0 && (
        <section className="mb-6" data-testid="continue-reading">
          <div className="section-head">
            <h2>Continue reading</h2>
            <span className="inline-flex items-center gap-1 text-[0.68rem] text-[#61627a]">
              <BookOpen size={11} /> Pick up where you stopped
            </span>
          </div>
          <div className="scroll-row" style={{ gridAutoColumns: "150px" }}>
            {continueReading.map((item) => {
              const href = `/manga/read?mangaId=${item.manga_id}${
                item.chapter_id ? `&chapterId=${encodeURIComponent(item.chapter_id)}` : ""
              }&title=${encodeURIComponent(item.title)}`;
              return (
                <Link key={item.manga_id} href={href} className="media-card" data-testid="continue-reading-item">
                  <div className="poster glow-ring">
                    {item.cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.cover} alt={item.title} loading="eager" />
                    ) : (
                      <div className="grid h-full place-items-center text-xs text-[#61627a]">No cover</div>
                    )}
                  </div>
                  <div className="title line-clamp-1">{item.title}</div>
                  <div className="sub line-clamp-1">
                    {item.chapter || `Page ${item.page + 1}`} · page {item.page + 1}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {community.length > 0 && (
        <section className="mb-6" data-testid="community-manga">
          <div className="section-head">
            <h2>From the community</h2>
            <span className="text-[0.68rem] text-[#61627a]">Published by Miraveil members</span>
          </div>
          <div className="scroll-row">
            {community.map((item) => (
              <Link key={item.id} href={`/manga/${item.id}`} className="media-card">
                <div className="poster glow-ring">
                  {item.cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.cover} alt={`Cover of ${mangaTitle(item)}`} loading="lazy" />
                  ) : (
                    <div className="grid h-full place-items-center bg-[#12131b] text-[0.66rem] text-[#61627a]">Community</div>
                  )}
                  <span className="absolute left-2 top-2 z-[2] rounded-full border border-cyan-300/35 bg-cyan-300/15 px-2 py-0.5 text-[0.55rem] uppercase tracking-[0.12em] text-cyan-100 backdrop-blur">Community</span>
                  <div className="poster-meta">
                    <p className="line-clamp-2 text-[0.8rem] font-medium">{mangaTitle(item)}</p>
                    <p className="mt-0.5 text-[0.62rem] text-[#8b8b9e]">{item.chapters ?? 0} chapters</p>
                  </div>
                </div>
                <p className="mt-2 line-clamp-1 text-[0.66rem] text-[#61627a]">{item.genres.slice(0, 2).join(" · ") || "Community manga"}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <MangaFilters
        genres={genres}
        statuses={STATUSES}
        initial={{ q: filters.q, genre: filters.genre, status: filters.status, sort: filters.sort }}
        sortOptions={SORT_OPTIONS}
        total={total}
      />

      {items.length === 0 ? (
        <div className="panel flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
          <BookOpen size={26} className="text-[#61627a]" />
          <h2 className="display text-xl">No manga match that search.</h2>
          <p className="max-w-sm text-sm text-[#8b8b9e]">Try a shorter title, another genre, or reset the filters.</p>
          <Link href="/manga" className="btn btn-sm">
            Reset filters
          </Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
            {items.map((manga, index) => (
              <MangaCard key={manga.id} manga={manga} index={index} />
            ))}
          </div>

          {pages > 1 && (
            <nav className="mt-10 flex items-center justify-center gap-2" aria-label="Pagination">
              {currentPage > 1 ? (
                <Link href={pageHref(filters, currentPage - 1)} className="icon-btn" aria-label="Previous page">
                  <ChevronLeft size={16} />
                </Link>
              ) : (
                <span className="icon-btn opacity-30">
                  <ChevronLeft size={16} />
                </span>
              )}
              <span className="px-2 text-[0.72rem] text-[#8b8b9e]">
                Page {currentPage} of {pages}
                <span className="hidden sm:inline"> · {formatCount(total)} titles</span>
              </span>
              {currentPage < pages ? (
                <Link href={pageHref(filters, currentPage + 1)} className="icon-btn" aria-label="Next page">
                  <ChevronRight size={16} />
                </Link>
              ) : (
                <span className="icon-btn opacity-30">
                  <ChevronRight size={16} />
                </span>
              )}
            </nav>
          )}
        </>
      )}

      <footer className="mt-12 border-t border-white/[0.07] pt-5 text-[0.7rem] leading-relaxed text-[#61627a]">
        Catalogue metadata from AniList. Covers and titles stay the property of their publishers. Miraveil does not host
        or scrape manga pages; the reader opens files you own.
      </footer>
        </>
      )}
    </div>
  );
}
