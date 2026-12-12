"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ExternalLink, Play, Search } from "lucide-react";

export type EpisodeItem = {
  index: number;
  title: string;
  thumbnail: string | null;
  url: string;
  site: string;
  watched?: number;
};

function progressPct(position: number, duration: number) {
  if (!duration) return 0;
  return Math.min(100, (position / duration) * 100);
}

export default function EpisodeList({
  animeId,
  episodes,
  progress,
  compact = false,
}: {
  animeId: number;
  episodes: EpisodeItem[];
  progress: Record<string, { position: number; duration: number }>;
  compact?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(compact ? 30 : 24);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? episodes.filter((item) => item.title.toLowerCase().includes(q)) : episodes;
  }, [episodes, query]);

  if (!episodes.length) {
    return (
      <div className="rounded-xl border border-white/[0.07] p-5 text-[0.78rem] leading-relaxed text-[#8b8b9e]">
        No licensed episode list was found for this title. Miraveil does not invent episodes or streams. Use the official
        links above, or play a file you own in the player.
      </div>
    );
  }

  return (
    <div>
      {!compact && episodes.length > 12 && (
        <div className="relative mb-3">
          <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6f7083]" />
          <input
            className="input rounded-full pl-9"
            placeholder="Find an episode…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      )}

      <div className="space-y-1.5">
        {filtered.slice(0, limit).map((episode) => {
          const saved = progress[`${animeId}:${episode.index}`];
          return (
            <div key={`${episode.index}-${episode.url}`} className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] p-2 transition-colors hover:border-white/15">
              <Link href={`/anime/${animeId}/watch?ep=${episode.index}`} aria-label={`Play episode ${episode.index} of this anime`} className="group relative block h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-black">
                {episode.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={episode.thumbnail} alt="" loading="lazy" className="h-full w-full object-cover opacity-80" />
                ) : (
                  <div className="grid h-full w-full place-items-center text-[0.6rem] text-[#6f7083]">EP {episode.index}</div>
                )}
                <span className="absolute inset-0 grid place-items-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100">
                  <Play size={14} fill="white" />
                </span>
                {saved && saved.duration > 0 && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-white/25">
                    <span className="block h-full" style={{ width: `${progressPct(saved.position, saved.duration)}%`, background: "var(--t-accent-2)" }} />
                  </span>
                )}
              </Link>

              <Link href={`/anime/${animeId}/watch?ep=${episode.index}`} className="min-w-0 flex-1">
                <p className="truncate text-[0.8rem]">{episode.index}. {episode.title}</p>
                <p className="mt-0.5 text-[0.62rem] text-[#71728a]">
                  {episode.site || "Official provider"}
                  {saved ? " · in progress" : ""}
                </p>
              </Link>

              <a
                href={episode.url}
                target="_blank"
                rel="noopener noreferrer"
                className="icon-btn h-8 w-8 shrink-0"
                title={`Open on ${episode.site}`}
                aria-label={`Open episode on ${episode.site}`}
              >
                <ExternalLink size={13} />
              </a>
            </div>
          );
        })}
      </div>

      {filtered.length > limit && (
        <button className="btn btn-sm mt-3 w-full" onClick={() => setLimit((n) => n + 40)}>
          Show more episodes ({filtered.length - limit} left)
        </button>
      )}
      <p className="mt-3 text-[0.62rem] leading-relaxed text-[#61627a]">
        Episode buttons open the licensed provider. Miraveil does not host, proxy or download those streams.
      </p>
    </div>
  );
}
