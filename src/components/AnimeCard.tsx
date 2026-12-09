import Link from "next/link";
import { Star, Play } from "lucide-react";
import type { Anime } from "@/lib/types";

export default function AnimeCard({ anime, priority = false }: { anime: Anime; priority?: boolean }) {
  const title = anime.title_english || anime.title;
  return (
    <Link href={`/anime/${anime.id}`} className="media-card group block">
      <div className="poster">
        {anime.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={anime.cover} alt={title} loading={priority ? "eager" : "lazy"} decoding="async" />
        ) : (
          <div className="grid h-full place-items-center bg-[#161724] text-xs text-[#6b6c82]">No cover</div>
        )}
        <div className="poster-meta">
          <div className="flex items-center gap-1.5">
            {anime.score ? (
              <span className="chip bg-black/55">
                <Star size={10} fill="currentColor" /> {anime.score}%
              </span>
            ) : null}
            {anime.episodes ? <span className="chip bg-black/55">{anime.episodes} ep</span> : null}
          </div>
        </div>
        <span className="absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full bg-black/55 opacity-0 backdrop-blur transition-opacity group-hover:opacity-100">
          <Play size={13} fill="white" />
        </span>
      </div>
      <div className="title">{title}</div>
      <div className="sub">
        {[anime.year, anime.format?.replaceAll("_", " "), anime.season?.toLowerCase()].filter(Boolean).join(" · ")}
      </div>
    </Link>
  );
}
