"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart, Play, ExternalLink, Loader2, Info, ArrowRight } from "lucide-react";
import type { WallpaperCardData, WallpaperListResponse } from "./types";
import WallpaperPreview from "./WallpaperPreview";

const RATIOS = ["16 / 10", "4 / 3", "1 / 1", "16 / 9"];

function ratioFor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) % 997;
  return RATIOS[hash % RATIOS.length];
}

function HoverVideo({ src, poster }: { src: string; poster: string | null }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      ref.current?.play().catch(() => undefined);
    }, 550);
    return () => clearTimeout(timer);
  }, []);
  return (
    <video
      ref={ref}
      src={src}
      poster={poster ?? undefined}
      muted
      loop
      playsInline
      preload="none"
      className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-500 [.group:hover_&]:opacity-100"
      aria-hidden
    />
  );
}

function Card({
  item,
  signedIn,
  onOpen,
  onLike,
}: {
  item: WallpaperCardData;
  signedIn: boolean;
  onOpen: (item: WallpaperCardData) => void;
  onLike: (id: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const source = item.source || item.external;

  return (
    <div
      className="group relative mb-4 break-inside-avoid overflow-hidden rounded-2xl border border-white/[0.07] bg-[#101119]"
      style={{ aspectRatio: ratioFor(item.id) }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        onClick={() => onOpen(item)}
        className="absolute inset-0 z-10 w-full text-left"
        aria-label={`Preview ${item.title}`}
      >
        <span className="sr-only">Preview {item.title}</span>
      </button>

      {item.thumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={item.thumb}
          alt={item.title}
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
          onError={(e) => {
            e.currentTarget.style.opacity = "0";
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,#2a1b4d,#0b0c12_70%)]" />
      )}

      {item.kind === "live" && item.video && hovered && <HoverVideo src={item.video} poster={item.thumb} />}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-black/30" />

      <div className="absolute left-2.5 top-2.5 z-20 flex items-center gap-1.5">
        <span className="chip bg-black/55 text-[0.6rem] backdrop-blur-md">
          {item.kind === "live" ? (
            <>
              <Play size={9} fill="currentColor" /> Live
            </>
          ) : (
            "Still"
          )}
        </span>
        {item.style && <span className="chip bg-black/55 text-[0.6rem] backdrop-blur-md">{item.style}</span>}
      </div>

      <button
        onClick={(event) => {
          event.stopPropagation();
          onLike(item.id);
        }}
        className="absolute right-2.5 top-2.5 z-20 grid h-8 w-8 place-items-center rounded-full border border-white/15 bg-black/50 backdrop-blur-md transition-colors hover:bg-black/75"
        aria-label={item.liked ? "Remove from favourites" : signedIn ? "Add to favourites" : "Sign in to favourite"}
        title={signedIn ? "Favourite" : "Sign in to favourite"}
      >
        <Heart size={13} fill={item.liked ? "currentColor" : "none"} className={item.liked ? "text-[#f472b6]" : "text-white"} />
      </button>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 p-3">
        <p className="line-clamp-2 text-[0.78rem] font-medium leading-snug text-white">{item.title}</p>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span className="truncate text-[0.63rem] text-[#b4b4c6]">{item.anime || item.category || "Miraveil"}</span>
          <span className="flex shrink-0 items-center gap-2 text-[0.63rem] text-[#b4b4c6]">
            <span className="flex items-center gap-1">
              <Heart size={10} /> {item.likes}
            </span>
            {source && <ExternalLink size={11} />}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function WallpaperGrid({
  initial,
  baseQuery,
  isPremium,
  signedIn,
  emptyTitle = "Nothing matches these filters yet.",
  emptyBody = "Try a different collection, orientation or search.",
}: {
  initial: WallpaperListResponse;
  baseQuery: string;
  isPremium: boolean;
  signedIn: boolean;
  emptyTitle?: string;
  emptyBody?: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState<WallpaperCardData[]>(initial.items);
  const [page, setPage] = useState(initial.page);
  const [total, setTotal] = useState(initial.total);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<WallpaperCardData | null>(null);

  useEffect(() => {
    setItems(initial.items);
    setPage(initial.page);
    setTotal(initial.total);
  }, [initial]);

  const ids = useMemo(() => new Set(items.map((item) => item.id)), [items]);

  const loadMore = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = page + 1;
      const res = await fetch(`/api/wallpapers/list?${baseQuery}${baseQuery ? "&" : ""}page=${next}`);
      if (!res.ok) throw new Error(`The library answered ${res.status}.`);
      const data = (await res.json()) as WallpaperListResponse;
      setItems((current) => {
        const additions = data.items.filter((item) => !ids.has(item.id));
        return [...current, ...additions];
      });
      setPage(data.page);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load more wallpapers.");
    } finally {
      setLoading(false);
    }
  }, [baseQuery, ids, page]);

  const like = useCallback(
    async (id: string) => {
      if (!signedIn) {
        router.push(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        return;
      }
      let previous: WallpaperCardData | null = null;
      setItems((current) =>
        current.map((item) => {
          if (item.id !== id) return item;
          previous = item;
          return { ...item, liked: !item.liked, likes: Math.max(0, item.likes + (item.liked ? -1 : 1)) };
        }),
      );
      setActive((current) =>
        current && current.id === id
          ? { ...current, liked: !current.liked, likes: Math.max(0, current.likes + (current.liked ? -1 : 1)) }
          : current,
      );
      try {
        const res = await fetch("/api/wallpapers/like", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id }),
        });
        if (!res.ok) throw new Error("like failed");
        const data = (await res.json()) as { liked: boolean; likes: number };
        setItems((current) => current.map((item) => (item.id === id ? { ...item, liked: data.liked, likes: data.likes } : item)));
        setActive((current) => (current && current.id === id ? { ...current, liked: data.liked, likes: data.likes } : current));
      } catch {
        if (previous) {
          const fallback = previous;
          setItems((current) => current.map((item) => (item.id === id ? fallback : item)));
          setActive((current) => (current && current.id === id ? fallback : current));
        }
      }
    },
    [router, signedIn],
  );

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[0.7rem] text-[#7c7d90]">
        <span>
          {items.length.toLocaleString()} shown of {total.toLocaleString()} from the database
        </span>
        <span className="hidden sm:inline">Hover a live card to preview. Click for the full file.</span>
      </div>

      {items.length === 0 ? (
        <div className="panel flex flex-col items-center gap-3 px-6 py-16 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-full border border-white/10 bg-white/[0.03]">
            <Info size={18} className="text-[#8b8b9e]" />
          </span>
          <p className="display text-lg">{emptyTitle}</p>
          <p className="max-w-md text-[0.8rem] leading-relaxed text-[#8b8b9e]">{emptyBody}</p>
          <Link href="/wallpapers/live" className="btn btn-sm mt-1">
            Browse live wallpapers <ArrowRight size={13} />
          </Link>
        </div>
      ) : (
        <div className="columns-2 gap-4 md:columns-3 xl:columns-4 2xl:columns-5">
          {items.map((item) => (
            <Card key={item.id} item={item} signedIn={signedIn} onOpen={setActive} onLike={like} />
          ))}
        </div>
      )}

      {error && <p className="mt-3 text-center text-[0.75rem] text-[#fca5a5]">{error}</p>}

      {items.length < total && (
        <div className="mt-6 flex justify-center">
          <button className="btn" onClick={loadMore} disabled={loading}>
            {loading ? <Loader2 size={14} className="animate-spin" /> : null}
            {loading ? "Loading…" : `Load more (${(total - items.length).toLocaleString()} left)`}
          </button>
        </div>
      )}

      <WallpaperPreview item={active} isPremium={isPremium} signedIn={signedIn} onClose={() => setActive(null)} onLike={like} />
    </div>
  );
}
