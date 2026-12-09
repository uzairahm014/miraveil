"use client";

import { useState, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, X } from "lucide-react";

export type Option = { value: string; count: number };

export default function WallpaperFilters({
  categories,
  animeOptions = [],
  orientations,
  styles,
  basePath,
}: {
  categories: Option[];
  animeOptions?: Option[];
  orientations: Option[];
  styles: Option[];
  basePath: string;
}) {
  const router = useRouter();
  const pathname = usePathname() || basePath;
  const search = useSearchParams();
  const [query, setQuery] = useState(search.get("q") ?? "");
  const [open, setOpen] = useState(false);

  function push(next: URLSearchParams) {
    next.delete("page");
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  function update(key: string, value: string) {
    const next = new URLSearchParams(search.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    push(next);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const next = new URLSearchParams(search.toString());
    if (query.trim()) next.set("q", query.trim());
    else next.delete("q");
    push(next);
  }

  const activeCount = ["q", "category", "anime", "orientation", "style", "sort"].filter((key) => {
    if (key === "sort") return (search.get("sort") ?? "featured") !== "featured";
    return Boolean(search.get(key));
  }).length;

  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={submit} className="relative min-w-[210px] flex-1 sm:max-w-md">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6f7083]" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search wallpapers, characters, collections…"
            className="input h-10 pl-9 pr-9"
            aria-label="Search wallpapers"
          />
          {search.get("q") && (
            <button
              type="button"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8b8b9e] hover:text-white"
              aria-label="Clear search"
              onClick={() => {
                setQuery("");
                const next = new URLSearchParams(search.toString());
                next.delete("q");
                push(next);
              }}
            >
              <X size={14} />
            </button>
          )}
        </form>

        <button className="btn btn-sm h-10 lg:hidden" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
          <SlidersHorizontal size={14} /> Filters{activeCount ? ` · ${activeCount}` : ""}
        </button>

        <div className={`${open ? "flex" : "hidden"} flex-wrap items-center gap-2 lg:flex`}>
          <select
            className="select h-10"
            value={search.get("category") ?? ""}
            onChange={(event) => update("category", event.target.value)}
            aria-label="Collection"
          >
            <option value="">All collections</option>
            {categories.map((option) => (
              <option key={option.value} value={option.value}>
                {option.value} ({option.count})
              </option>
            ))}
          </select>

          <select
            className="select h-10"
            value={search.get("anime") ?? ""}
            onChange={(event) => update("anime", event.target.value)}
            aria-label="Anime series"
          >
            <option value="">Any series</option>
            {animeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.value} ({option.count})
              </option>
            ))}
          </select>

          <select
            className="select h-10"
            value={search.get("orientation") ?? ""}
            onChange={(event) => update("orientation", event.target.value)}
            aria-label="Orientation"
          >
            <option value="">Any orientation</option>
            {orientations.map((option) => (
              <option key={option.value} value={option.value}>
                {option.value} ({option.count})
              </option>
            ))}
          </select>

          <select
            className="select h-10"
            value={search.get("style") ?? ""}
            onChange={(event) => update("style", event.target.value)}
            aria-label="Resolution"
          >
            <option value="">Any resolution</option>
            {styles.map((option) => (
              <option key={option.value} value={option.value}>
                {option.value} ({option.count})
              </option>
            ))}
          </select>

          <select
            className="select h-10"
            value={search.get("sort") ?? "featured"}
            onChange={(event) => update("sort", event.target.value === "featured" ? "" : event.target.value)}
            aria-label="Sort"
          >
            <option value="featured">Featured first</option>
            <option value="popular">Most liked</option>
            <option value="newest">Newest</option>
            <option value="title">A–Z</option>
          </select>

          {activeCount > 0 && (
            <button className="btn btn-ghost btn-sm h-10" onClick={() => router.push(basePath)}>
              Clear
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
