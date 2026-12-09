import Link from "next/link";
import type { CategoryRail as Rail } from "@/lib/wallpapers";

export default function CategoryRail({ rails }: { rails: Rail[] }) {
  if (!rails.length) return null;
  return (
    <div className="scroll-row" role="list">
      {rails.map((rail) => (
        <Link
          key={rail.category}
          href={`/wallpapers/live?category=${encodeURIComponent(rail.category)}`}
          role="listitem"
          className="group relative overflow-hidden rounded-xl border border-white/[0.07] bg-[#101119]"
        >
          <div className="relative aspect-[16/11] w-full">
            {rail.thumb ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={rail.thumb}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
            ) : (
              <div className="h-full w-full bg-[radial-gradient(circle_at_40%_30%,#2d1f52,#0b0c12)]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-2.5">
              <p className="truncate text-[0.76rem] font-medium">{rail.category}</p>
              <p className="text-[0.62rem] text-[#a6a6b8]">{rail.count} live</p>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
