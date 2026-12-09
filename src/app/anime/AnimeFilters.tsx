"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, X } from "lucide-react";

export default function AnimeFilters({
  genres,
  years,
  initial,
}: {
  genres: string[];
  years: number[];
  initial: { q: string; genre: string; year: string; season: string; status: string; format: string; sort: string };
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(initial.q);

  useEffect(() => {
    setQ(initial.q);
  }, [initial.q]);

  function push(patch: Record<string, string>) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    next.delete("page");
    router.push(`/anime${next.toString() ? `?${next.toString()}` : ""}`);
  }

  const active =
    Boolean(initial.genre || initial.year || initial.season || initial.status || initial.format) || initial.sort !== "popular";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <form
          className="relative min-w-[220px] flex-1 sm:max-w-xs"
          onSubmit={(event) => {
            event.preventDefault();
            push({ q: q.trim() });
          }}
        >
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6f7083]" />
          <input
            className="input rounded-full pl-9 pr-9"
            placeholder="Search anime…"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            aria-label="Search anime"
          />
          {q && (
            <button
              type="button"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6f7083] hover:text-white"
              onClick={() => {
                setQ("");
                push({ q: "" });
              }}
              aria-label="Clear search"
            >
              <X size={13} />
            </button>
          )}
        </form>

        <select className="select" value={initial.genre} onChange={(e) => push({ genre: e.target.value })} aria-label="Genre">
          <option value="">All genres</option>
          {genres.map((genre) => (
            <option key={genre} value={genre}>{genre}</option>
          ))}
        </select>

        <select className="select" value={initial.year} onChange={(e) => push({ year: e.target.value })} aria-label="Year">
          <option value="">Any year</option>
          {years.map((year) => (
            <option key={year} value={String(year)}>{year}</option>
          ))}
        </select>

        <select className="select" value={initial.season} onChange={(e) => push({ season: e.target.value })} aria-label="Season">
          <option value="">Any season</option>
          {["WINTER", "SPRING", "SUMMER", "FALL"].map((season) => (
            <option key={season} value={season}>{season.charAt(0) + season.slice(1).toLowerCase()}</option>
          ))}
        </select>

        <select className="select" value={initial.status} onChange={(e) => push({ status: e.target.value })} aria-label="Status">
          <option value="">Any status</option>
          <option value="RELEASING">Airing</option>
          <option value="FINISHED">Completed</option>
          <option value="NOT_YET_RELEASED">Upcoming</option>
          <option value="CANCELLED">Cancelled</option>
        </select>

        <select className="select" value={initial.format} onChange={(e) => push({ format: e.target.value })} aria-label="Format">
          <option value="">All formats</option>
          <option value="TV">TV</option>
          <option value="MOVIE">Movie</option>
          <option value="OVA">OVA</option>
          <option value="ONA">ONA</option>
          <option value="SPECIAL">Special</option>
          <option value="TV_SHORT">TV short</option>
        </select>

        <select className="select" value={initial.sort} onChange={(e) => push({ sort: e.target.value })} aria-label="Sort">
          <option value="popular">Most popular</option>
          <option value="score">Top rated</option>
          <option value="newest">Newest</option>
          <option value="title">A–Z</option>
        </select>

        {active && (
          <button className="btn btn-ghost btn-sm" onClick={() => router.push("/anime")}>
            <SlidersHorizontal size={12} /> Reset
          </button>
        )}
      </div>
      <p className="text-[0.66rem] text-[#61627a]">
        Audio: official providers decide SUB and DUB. Miraveil never labels a subtitled stream as a dub.
      </p>
    </div>
  );
}
