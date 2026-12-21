import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight, Clapperboard, Play, Sparkles } from "lucide-react";
import { all, get, json } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { rowToAnime } from "@/lib/media";
import { searchAniListAnime } from "@/lib/anilist";
import type { Anime } from "@/lib/types";
import AnimeCard from "@/components/AnimeCard";
import AnimeFilters from "./AnimeFilters";
import { SuspenseFallback } from "@/components/SuspenseFallback";
import WatchAnimeHost from "@/components/animevault/WatchAnimeHost";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Anime",
  description: "Browse anime titles from AniList. Filter by genre, year, season, status, format and score.",
  alternates: { canonical: "/anime" },
  openGraph: {
    title: "Anime · Miraveil",
    description: "Browse anime titles from AniList. Filter by genre, year, season, status, format and score.",
    type: "website",
    siteName: "Miraveil",
    url: "/anime",
    images: [{ url: "/anime/opengraph-image", width: 1200, height: 630, alt: "Miraveil anime catalogue" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Anime · Miraveil",
    description: "Browse anime titles from AniList. Filter by genre, year, season, status, format and score.",
    images: ["/anime/opengraph-image"],
  },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const PAGE_SIZE = 30;

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function AnimePage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const genre = one(sp.genre);
  const year = one(sp.year);
  const season = one(sp.season);
  const status = one(sp.status);
  const format = one(sp.format);
  const sort = one(sp.sort) || "popular";
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const hasCatalogueFilters = Boolean(q || genre || year || season || status || format || sp.sort || sp.page);
  const viewMode = one(sp.mode) === "catalogue" || hasCatalogueFilters ? "catalogue" : "stream";
  const user = await getSessionUser();

  const where: string[] = ["published = 1"];
  if (!user) where.push("origin = 'anilist'");
  const params: unknown[] = [];
  const clean = q.replace(/[%_]/g, "");
  if (clean) {
    where.push("(title ILIKE ? OR title_english ILIKE ? OR title_native ILIKE ?)");
    params.push(`%${clean}%`, `%${clean}%`, `%${clean}%`);
  }
  if (genre) {
    where.push("genres ILIKE ?");
    params.push(`%"${genre}"%`);
  }
  if (year) {
    where.push("year = ?");
    params.push(Number(year));
  }
  if (season) {
    where.push("season = ?");
    params.push(season);
  }
  if (status) {
    where.push("status = ?");
    params.push(status);
  }
  if (format) {
    where.push("format = ?");
    params.push(format);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const order =
    sort === "score"
      ? "score DESC NULLS LAST"
      : sort === "newest"
        ? "year DESC NULLS LAST, popularity DESC"
        : sort === "title"
          ? "lower(COALESCE(title_english, title)) ASC"
          : "popularity DESC";

  const [totalRow, itemRows, genreRows, yearRows] = await Promise.all([
    get<{ c: number }>(`SELECT COUNT(*) AS c FROM anime ${clause}`, ...params),
    all(`SELECT * FROM anime ${clause} ORDER BY ${order} LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    all<{ genres: string }>(`SELECT genres FROM anime WHERE published = 1${user ? "" : " AND origin = 'anilist'"}`),
    all<{ year: number }>(`SELECT DISTINCT year FROM anime WHERE year IS NOT NULL AND published = 1${user ? "" : " AND origin = 'anilist'"} ORDER BY year DESC`),
  ]);
  let total = Number(totalRow?.c ?? 0);
  let items: Anime[] = itemRows.map(rowToAnime);

  const genreSet = new Set<string>();
  for (const row of genreRows) {
    for (const item of json<string[]>(row.genres, [])) genreSet.add(item);
  }
  let genres = [...genreSet].sort();
  let years = yearRows.map((row) => row.year);

  // On a fresh install the local database may not have a seeded AniList cache.
  // Fall back to AniList for catalogue metadata while keeping owner-uploaded
  // titles and all actual playback sources in the local database.
  if (items.length === 0) {
    const remote = await searchAniListAnime({
      q: clean,
      genre,
      year: year ? Number(year) : undefined,
      season,
      status,
      format,
      sort,
      page,
      perPage: PAGE_SIZE,
    });
    if (remote) {
      items = remote.items;
      total = remote.total;
      if (genres.length === 0) genres = [...new Set(items.flatMap((anime) => anime.genres))].sort();
      if (years.length === 0) years = [...new Set(items.map((anime) => anime.year).filter((value): value is number => value !== null))].sort((a, b) => b - a);
    }
  }

  const continueWatching = user
    ? await all<{
        anime_id: number;
        title: string;
        cover: string | null;
        ref: string;
        label: string | null;
        position: number;
        duration: number;
        ep: number;
        updated_at: string;
      }>(
        `SELECT a.id AS anime_id, COALESCE(a.title_english, a.title) AS title, a.cover,
                p.ref, p.label, p.position, p.duration, p.updated_at,
                CAST(split_part(p.ref, ':', 2) AS INTEGER) AS ep
         FROM progress p JOIN anime a ON a.id = CAST(split_part(p.ref, ':', 1) AS INTEGER)
         WHERE p.user_id = ? AND p.kind = 'episode' AND p.position > 0 AND p.duration > 0
           AND p.position < p.duration * 0.9 AND a.published = 1
           AND p.ref ~ '^[0-9]+:[0-9]+$'
         ORDER BY p.updated_at DESC LIMIT 10`,
        user.id,
      )
    : [];

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const nextParams = new URLSearchParams();
  for (const [key, value] of Object.entries({ q, genre, year, season, status, format, sort })) {
    if (value && value !== "popular") nextParams.set(key, value);
  }
  const pageHref = (n: number) => {
    const p = new URLSearchParams(nextParams.toString());
    if (n > 1) p.set("page", String(n));
    return `/anime${p.toString() ? `?${p.toString()}` : ""}`;
  };

  return (
    <div className="pb-10">
      <header className="pt-6 sm:pt-9">
        <p className="eyebrow flex items-center gap-2">
          <Clapperboard size={12} /> Catalogue / Anime
        </p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-5">
          <h1 className="display text-[clamp(2.4rem,6vw,4.6rem)]">
            Pick a world.
            <span className="serif text-gradient"> Lose the night.</span>
          </h1>
          <p className="max-w-sm text-[0.78rem] leading-relaxed text-[#8b8b9e]">
            Watch anime with multi-server playback, SUB &amp; DUB, and complete season chains — or browse the full
            {` ${total.toLocaleString("en-GB")} `}title AniList catalogue.
          </p>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            href="/anime"
            className={`btn btn-sm ${viewMode === "stream" ? "btn-primary" : ""}`}
          >
            <Play size={13} /> Watch Anime (Stream)
          </Link>
          <Link
            href="/anime?mode=catalogue"
            className={`btn btn-sm ${viewMode === "catalogue" ? "btn-primary" : ""}`}
          >
            <Clapperboard size={13} /> Catalogue &amp; Filters
          </Link>
        </div>
      </header>

      {viewMode === "stream" ? (
        <section className="mt-6">
          <WatchAnimeHost />
        </section>
      ) : (
        <>

      {continueWatching.length > 0 && (
        <section className="mt-6" data-testid="continue-watching">
          <div className="section-head">
            <h2>Continue watching</h2>
            <span className="inline-flex items-center gap-1 text-[0.68rem] text-[#61627a]">
              <Play size={11} /> Your unfinished episodes
            </span>
          </div>
          <div className="scroll-row" style={{ gridAutoColumns: "150px" }}>
            {continueWatching.map((item, index) => {
              const percent = Math.max(2, Math.min(100, Math.round((item.position / item.duration) * 100)));
              return (
                <Link
                  key={item.ref}
                  href={`/anime/${item.anime_id}/watch?ep=${item.ep}`}
                  className="media-card"
                  data-testid="continue-watching-item"
                >
                  <div className="poster glow-ring">
                    {item.cover ? (
                      <Image
                        src={item.cover}
                        alt={item.title}
                        width={300}
                        height={450}
                        sizes="150px"
                        priority={index === 0}
                      />
                    ) : (
                      <div className="grid h-full place-items-center text-xs text-[#61627a]">No poster</div>
                    )}
                    <div className="absolute inset-x-2 bottom-2 z-[2] h-1 overflow-hidden rounded-full bg-black/60">
                      <span className="block h-full rounded-full bg-[color:var(--t-accent-2)]" style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                  <div className="title line-clamp-1">{item.title}</div>
                  <div className="sub line-clamp-1">{item.label || `Episode ${item.ep}`} · {percent}% watched</div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <div className="mt-6">
        <Suspense fallback={<SuspenseFallback />}>
          <AnimeFilters
            genres={genres}
            years={years}
            initial={{ q, genre, year, season, status, format, sort }}
          />
        </Suspense>
      </div>

      {items.length === 0 ? (
        <div className="panel mt-8 p-10 text-center">
          <Sparkles size={20} className="mx-auto text-[#6f7083]" />
          <h2 className="display mt-3 text-2xl">Nothing matches that night.</h2>
          <p className="mt-2 text-[0.8rem] text-[#8b8b9e]">Clear a filter or search a different title.</p>
          <Link href="/anime" className="btn btn-primary btn-sm mt-4">Reset the catalogue</Link>
        </div>
      ) : (
        <div className="mt-7 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
          {items.map((anime, index) => (
            <AnimeCard key={anime.id} anime={anime} priority={index < 6} />
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav className="mt-9 flex items-center justify-center gap-2" aria-label="Pagination">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="btn btn-sm"><ChevronLeft size={14} /> Previous</Link>
          ) : (
            <span className="btn btn-sm opacity-30"><ChevronLeft size={14} /> Previous</span>
          )}
          <span className="px-3 text-[0.72rem] text-[#8b8b9e]">Page {page} of {pages}</span>
          {page < pages ? (
            <Link href={pageHref(page + 1)} className="btn btn-sm">Next <ChevronRight size={14} /></Link>
          ) : (
            <span className="btn btn-sm opacity-30">Next <ChevronRight size={14} /></span>
          )}
        </nav>
      )}

      <p className="mt-8 text-center text-[0.64rem] text-[#4f5064]">
        Anime metadata and artwork © their owners, supplied by AniList. Miraveil does not host or stream episodes.
      </p>
        </>
      )}
    </div>
  );
}
