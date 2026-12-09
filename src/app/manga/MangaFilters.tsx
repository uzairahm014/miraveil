"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";

type Props = {
  genres: { name: string; count: number }[];
  statuses: { value: string; label: string }[];
  initial: { q: string; genre: string; status: string; sort: string };
  sortOptions: { value: string; label: string }[];
  total: number;
};

export default function MangaFilters({ genres, statuses, initial, sortOptions, total }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState(initial.q);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setQuery(initial.q);
  }, [initial.q]);

  function push(next: Partial<Props["initial"]>) {
    const params = new URLSearchParams();
    const values = { ...initial, q: query, ...next };
    if (values.q.trim()) params.set("q", values.q.trim());
    if (values.genre) params.set("genre", values.genre);
    if (values.status) params.set("status", values.status);
    if (values.sort && values.sort !== "popular") params.set("sort", values.sort);
    startTransition(() => router.replace(`${pathname}?${params.toString()}`, { scroll: false }));
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      if (query.trim() !== initial.q) push({ q: query });
    }, 420);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const hasFilters = Boolean(initial.q || initial.genre || initial.status || initial.sort !== "popular");

  return (
    <div className="panel mb-6 p-3 sm:p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <label className="flex min-w-0 flex-1 items-center gap-2.5 rounded-full border border-white/10 bg-black/30 px-3.5 py-2">
          <Search size={15} className="shrink-0 text-[#8b8b9e]" />
          <span className="sr-only">Search manga</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search manga by title…"
            className="min-w-0 flex-1 bg-transparent text-[0.82rem] outline-none placeholder:text-[#61627a]"
          />
          {query && (
            <button onClick={() => setQuery("")} aria-label="Clear search" className="text-[#8b8b9e] hover:text-white">
              <X size={14} />
            </button>
          )}
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden items-center gap-1.5 text-[0.7rem] text-[#61627a] sm:flex">
            <SlidersHorizontal size={13} /> Filters
          </span>
          <label>
            <span className="sr-only">Genre</span>
            <select
              className="select"
              value={initial.genre}
              onChange={(event) => push({ genre: event.target.value })}
            >
              <option value="">All genres</option>
              {genres.map((genre) => (
                <option key={genre.name} value={genre.name}>
                  {genre.name} ({genre.count})
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Status</span>
            <select
              className="select"
              value={initial.status}
              onChange={(event) => push({ status: event.target.value })}
            >
              <option value="">Any status</option>
              {statuses.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Sort</span>
            <select
              className="select"
              value={initial.sort}
              onChange={(event) => push({ sort: event.target.value })}
            >
              {sortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          {hasFilters && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setQuery("");
                startTransition(() => router.replace(pathname, { scroll: false }));
              }}
            >
              Reset
            </button>
          )}
        </div>
      </div>
      <div className="mt-2.5 flex items-center gap-2 px-1 text-[0.67rem] text-[#61627a]">
        <span>{pending ? "Filtering…" : `${total} titles`}</span>
        {initial.q && <span>· “{initial.q}”</span>}
        {initial.genre && <span>· {initial.genre}</span>}
      </div>
    </div>
  );
}
