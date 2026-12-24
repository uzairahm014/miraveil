"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Search, X, Loader2 } from "lucide-react";

type Hit = { title: string; subtitle?: string; href: string; image?: string | null; kind: string };
type Results = { anime: Hit[]; manga: Hit[]; wallpapers: Hit[]; creators: Hit[]; posts: Hit[] };
const EMPTY: Results = { anime: [], manga: [], wallpapers: [], creators: [], posts: [] };

const LABELS: Record<keyof Results, string> = {
  anime: "Anime",
  manga: "Manga",
  wallpapers: "Wallpapers",
  creators: "Creators",
  posts: "Community",
};

export default function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Results>(EMPTY);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
      try {
        setRecent(JSON.parse(localStorage.getItem("miraveil.searches") ?? "[]").slice(0, 5));
      } catch {
        setRecent([]);
      }
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      setResults(EMPTY);
      return;
    }
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        if (res.ok) setResults((await res.json()) as Results);
      } catch {
        setResults(EMPTY);
      } finally {
        setLoading(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query, open]);

  function remember(term: string) {
    const next = [term, ...recent.filter((r) => r !== term)].slice(0, 5);
    setRecent(next);
    try {
      localStorage.setItem("miraveil.searches", JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }

  const total = Object.values(results).reduce((n, list) => n + list.length, 0);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center px-4 pt-[8vh]">
      <button className="absolute inset-0 bg-black/75 backdrop-blur-md" aria-label="Close search" onClick={onClose} />
      <div className="glass relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl">
        <div className="flex items-center gap-3 border-b border-white/[0.07] px-4 py-3.5">
          <Search size={18} className="text-[#8b8b9e]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && query.trim()) remember(query.trim());
            }}
            placeholder="Search everything on Miraveil…"
            className="min-w-0 flex-1 bg-transparent text-[0.95rem] outline-none placeholder:text-[#61627a]"
            aria-label="Search"
          />
          {loading && <Loader2 size={16} className="animate-spin text-[#8b8b9e]" />}
          <button className="icon-btn h-8 w-8" onClick={onClose} aria-label="Close search">
            <X size={15} />
          </button>
        </div>

        <div className="max-h-[62vh] overflow-y-auto p-3">
          {query.trim().length < 2 && (
            <div className="p-2">
              {recent.length > 0 ? (
                <>
                  <p className="eyebrow mb-2">Recent searches</p>
                  <div className="flex flex-wrap gap-2">
                    {recent.map((term) => (
                      <button key={term} className="chip" onClick={() => setQuery(term)}>
                        {term}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-[0.8rem] text-[#8b8b9e]">Start typing. Search anime, manga, creators, wallpapers and posts.</p>
              )}
              <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  { label: "Trending anime", href: "/anime?sort=popular" },
                  { label: "Live wallpapers", href: "/wallpapers/live" },
                  { label: "Open the editor", href: "/editor" },
                  { label: "Kisetsu Ward (Worlds)", href: "/worlds/kisetsu-ward" },
                  { label: "AI Studio", href: "/ai" },
                  { label: "Community feed", href: "/community" },
                ].map((shortcut) => (
                  <Link key={shortcut.href} href={shortcut.href} onClick={onClose} className="rounded-lg border border-white/[0.07] p-2.5 text-[0.76rem] text-[#b9b9c9] hover:border-white/20 hover:text-white">
                    {shortcut.label}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {query.trim().length >= 2 && total === 0 && !loading && (
            <p className="p-4 text-center text-[0.82rem] text-[#8b8b9e]">No results for “{query.trim()}”.</p>
          )}

          {(Object.keys(LABELS) as (keyof Results)[]).map((kind) => {
            const list = results[kind];
            if (!list?.length) return null;
            return (
              <div key={kind} className="mb-2">
                <p className="eyebrow px-2 py-1.5">{LABELS[kind]}</p>
                {list.map((hit) => (
                  <Link
                    key={`${kind}-${hit.href}`}
                    href={hit.href}
                    onClick={() => {
                      remember(query.trim());
                      onClose();
                    }}
                    className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-white/[0.06]"
                  >
                    {hit.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={hit.image} alt="" className="h-10 w-10 rounded-lg object-cover" loading="lazy" />
                    ) : (
                      <span className="grid h-10 w-10 place-items-center rounded-lg bg-white/[0.06] text-xs">MV</span>
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-[0.84rem]">{hit.title}</span>
                      {hit.subtitle && <span className="block truncate text-[0.7rem] text-[#8b8b9e]">{hit.subtitle}</span>}
                    </span>
                  </Link>
                ))}
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-between border-t border-white/[0.07] px-4 py-2 text-[0.65rem] text-[#61627a]">
          <span>{loading ? "Searching…" : total > 0 ? `${total} results` : "Type at least 2 characters"}</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
}
