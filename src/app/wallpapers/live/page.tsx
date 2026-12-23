import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Download, ExternalLink, Heart, Monitor, Play, ShieldCheck, Upload, Waves } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import {
  getCategoryRails,
  getFacets,
  getFeaturedLive,
  kindCounts,
  listWallpapers,
  PAGE_SIZE,
} from "@/lib/wallpapers";
import WallpaperGrid from "@/components/wallpapers/WallpaperGrid";
import WallpaperFilters from "@/components/wallpapers/WallpaperFilters";
import LiveHero from "@/components/wallpapers/LiveHero";
import CategoryRail from "@/components/wallpapers/CategoryRail";
import LivelyExport from "@/components/wallpapers/LivelyExport";
import UploadPanel from "@/components/wallpapers/UploadPanel";
import PcThemeCta from "@/components/wallpapers/PcThemeCta";
import type { WallpaperCardData } from "@/components/wallpapers/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Live Wallpapers",
  description:
    "Preview 1,790 live anime and gaming wallpapers in the browser. Learn how to use them on Windows with the open-source Lively Wallpaper app.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function LiveWallpapersPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const category = one(sp.category);
  const anime = one(sp.anime);
  const orientation = one(sp.orientation);
  const style = one(sp.style);
  const sort = one(sp.sort) || "featured";
  const page = Math.max(1, Number(one(sp.page)) || 1);

  const user = await getSessionUser();
  const [counts, facets, featured, list] = await Promise.all([
    kindCounts(),
    getFacets("live"),
    getFeaturedLive(),
    listWallpapers({
      q,
      kind: "live",
      category,
      anime,
      orientation,
      style,
      sort,
      page,
      pageSize: 24,
      userId: user?.id ?? null,
    }),
  ]);

  const query = new URLSearchParams();
  if (q) query.set("q", q);
  if (category) query.set("category", category);
  if (anime) query.set("anime", anime);
  if (orientation) query.set("orientation", orientation);
  if (style) query.set("style", style);
  if (sort !== "featured") query.set("sort", sort);
  const baseQuery = query.toString();

  const heroItem: WallpaperCardData | null = featured;
  // The featured preview is already on screen in the hero. Do not show the same
  // wallpaper a second time as the first card of the library grid.
  const heroInList = Boolean(heroItem && list.items.some((item) => item.id === heroItem.id));
  const gridList = heroItem && heroInList
    ? { ...list, items: list.items.filter((item) => item.id !== heroItem.id), total: Math.max(0, list.total - 1) }
    : list;
  // Category rail art must not repeat the hero or anything in the first grid page.
  const mapShownElsewhere = [...gridList.items.map((item) => item.id), ...(heroItem ? [heroItem.id] : [])];
  const rails = await getCategoryRails(10, mapShownElsewhere);

  return (
    <div className="pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3 pt-5">
        <p className="eyebrow flex items-center gap-2">
          <Waves size={13} /> Library / Live Wallpapers
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          <Link href="/wallpapers?kind=static" className="chip">
            Static wallpapers
          </Link>
          <span className="chip chip-accent">{counts.live.toLocaleString()} live records</span>
        </div>
      </div>

      {heroItem ? <LiveHero item={heroItem} /> : null}

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <div className="panel flex items-center gap-3 p-4">
          <Play size={15} className="text-[color:var(--t-accent-2)]" />
          <div>
            <p className="text-[0.78rem] font-medium">Preview in motion</p>
            <p className="mt-0.5 text-[0.68rem] text-[#8b8b9e]">Real MP4/WebM playback, muted by default.</p>
          </div>
        </div>
        <div className="panel flex items-center gap-3 p-4">
          <ShieldCheck size={15} className="text-[#34d399]" />
          <div>
            <p className="text-[0.78rem] font-medium">Source stays with the creator</p>
            <p className="mt-0.5 text-[0.68rem] text-[#8b8b9e]">Third-party files are linked, never rehosted.</p>
          </div>
        </div>
        <div className="panel flex items-center gap-3 p-4">
          <Download size={15} className="text-[#f9a8d4]" />
          <div>
            <p className="text-[0.78rem] font-medium">Open to everyone</p>
            <p className="mt-0.5 text-[0.68rem] text-[#8b8b9e]">Live previews, uploads and exports are open to everyone.</p>
          </div>
        </div>
      </div>

      {rails.length > 0 && (
        <section className="mt-10">
          <div className="section-head">
            <h2>Collections that move</h2>
            <Link href="/wallpapers/live" className="text-[0.72rem] text-[#8b8b9e] hover:text-white">
              Reset filters
            </Link>
          </div>
          <CategoryRail rails={rails} />
        </section>
      )}

      <section id="library" className="mt-10">
        <div className="section-head">
          <div>
            <h2>The live library</h2>
            <p className="mt-1 text-[0.75rem] text-[#8b8b9e]">
              {counts.live.toLocaleString()} records in the hosted database · {list.total.toLocaleString()} match this view · preview open
            </p>
          </div>
        </div>

        <Suspense fallback={<div className="skeleton h-10 w-full max-w-3xl" />}>
          <WallpaperFilters
            categories={facets.categories.slice(0, 18)}
            animeOptions={facets.anime.slice(0, 18)}
            orientations={facets.orientations}
            styles={facets.styles}
            basePath="/wallpapers/live"
          />
        </Suspense>

        <WallpaperGrid
          initial={gridList}
          baseQuery={baseQuery}
          signedIn={Boolean(user)}
          emptyTitle="No live wallpapers match that view."
          emptyBody="Clear the search or pick another collection. The full live index is only one reset away."
        />
      </section>

      <section className="mt-12 grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <div className="panel p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Monitor size={16} className="text-[color:var(--t-accent-2)]" />
            <h2 className="display text-lg">Use a live wallpaper on Windows</h2>
          </div>
          <ol className="mt-4 space-y-3 text-[0.78rem] leading-relaxed text-[#b9b9c9]">
            <li className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/[0.06] text-[0.65rem]">1</span>
              <span>
                Install <strong className="font-medium text-white">Lively Wallpaper</strong>, the open-source Windows app. Miraveil
                does not install it for you.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/[0.06] text-[0.65rem]">2</span>
              <span>Preview a loop in Miraveil and open its source page or, for your own upload, download the file.</span>
            </li>
            <li className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/[0.06] text-[0.65rem]">3</span>
              <span>In Lively, choose <em>Add Wallpaper</em> and pick the MP4/WebM. Lively handles playback, pause rules and multi-monitor.</span>
            </li>
            <li className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/[0.06] text-[0.65rem]">4</span>
              <span>Export a Lively playlist from your own live uploads. Use the export button below.</span>
            </li>
          </ol>
          <LivelyExport signedIn={Boolean(user)} />
          <div className="mt-4 flex flex-wrap gap-2">
            <a
              href="https://github.com/rocksdanister/lively"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-sm"
            >
              Lively on GitHub <ExternalLink size={12} />
            </a>
            <Link href="/settings?tab=appearance" className="btn btn-sm">
              Build a PC theme pack
            </Link>
          </div>
        </div>

        <div className="panel p-5 sm:p-6">
          <p className="eyebrow">Fair use and honesty</p>
          <p className="mt-2 text-[0.78rem] leading-relaxed text-[#a6a6b8]">
            The {counts.live.toLocaleString()} live records come from the supplied CSV and point at third-party catalogue pages
            and files. Miraveil displays them as an index. We do not claim ownership, bypass access controls or rehost those
            files.
          </p>
          <p className="mt-3 text-[0.78rem] leading-relaxed text-[#a6a6b8]">
            The CSV marks most media as verified at collection time; this build has not rechecked every URL. If a preview fails,
            the file probably moved or blocks hotlinking. Use the source link.
          </p>
          <div className="mt-4 flex items-center gap-2 text-[0.7rem] text-[#8b8b9e]">
            <Heart size={12} /> Likes shown here are Miraveil likes only. The imported CSV totals were all zero and stayed zero.
          </div>
          <div className="mt-5 flex items-center gap-2 text-[0.7rem] text-[#8b8b9e]">
            <Upload size={12} /> Own a loop? Upload it and it is served from this server.
          </div>
        </div>
      </section>

      <PcThemeCta />
      <UploadPanel signedIn={Boolean(user)} />
    </div>
  );
}
