import Link from "next/link";
import { ArrowRight, ExternalLink, Play } from "lucide-react";
import type { WallpaperCardData } from "./types";

export default function LiveHero({ item }: { item: WallpaperCardData; isPremium?: boolean }) {
  return (
    <section className="relative mt-2 overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0a0b11]">
      <div className="relative aspect-[16/10] w-full sm:aspect-[21/9]">
        {item.video ? (
          <video
            src={item.video}
            poster={item.thumb ?? undefined}
            autoPlay
            muted
            loop
            playsInline
            className="h-full w-full object-cover"
          />
        ) : item.thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.thumb} alt={item.title} className="h-full w-full object-cover" />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-r from-[#05050a]/95 via-[#05050a]/45 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#05050a] via-transparent to-transparent" />

        <div className="absolute inset-0 flex flex-col justify-end p-5 sm:p-9">
          <div className="flex flex-wrap items-center gap-2">
            <span className="chip chip-accent">
              <Play size={10} fill="currentColor" /> Live wallpaper
            </span>
            <span className="chip">{item.style || "4K"} · {item.orientation || "Landscape"}</span>
            <span className="chip">Source dataset</span>
          </div>

          <h1 className="display mt-3 max-w-2xl text-[clamp(1.7rem,4.4vw,3.7rem)] leading-[0.98]">
            {item.title}
            <span className="serif block text-[0.48em] text-[color:var(--t-accent-2)]">moves while you are away.</span>
          </h1>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link href="#library" className="btn btn-primary">
              Browse the live library <ArrowRight size={14} />
            </Link>
            <span className="chip chip-accent">Free · previews and exports unlocked</span>
            {item.source && (
              <a href={item.source} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
                View source <ExternalLink size={13} />
              </a>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
