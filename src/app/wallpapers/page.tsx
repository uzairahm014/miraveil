import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Image as ImageIcon, Layers, Upload, Waves, Database, ExternalLink } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import {
  getFacets,
  kindCounts,
  listWallpapers,
  PAGE_SIZE,
  type WallpaperKindFilter,
} from "@/lib/wallpapers";
import WallpaperGrid from "@/components/wallpapers/WallpaperGrid";
import WallpaperFilters from "@/components/wallpapers/WallpaperFilters";
import UploadPanel from "@/components/wallpapers/UploadPanel";
import PcThemeCta from "@/components/wallpapers/PcThemeCta";
import ThemeGallery from "@/components/wallpapers/ThemeGallery";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Wallpapers",
  description:
    "A cinematic wallpaper library: original stills, your own uploads and a 1,790-item live wallpaper index with real previews.",
  alternates: { canonical: "/wallpapers" },
  openGraph: {
    title: "Wallpapers · Miraveil",
    description: "Original stills, community uploads and a live wallpaper index with real previews.",
    type: "website",
    siteName: "Miraveil",
    url: "/wallpapers",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Miraveil wallpapers" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Wallpapers · Miraveil",
    description: "Original stills, community uploads and a live wallpaper index with real previews.",
    images: ["/opengraph-image"],
  },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function tabHref(kind: WallpaperKindFilter, q: string, sort: string): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (sort && sort !== "featured") params.set("sort", sort);
  if (kind !== "all") params.set("kind", kind);
  const qs = params.toString();
  return qs ? `/wallpapers?${qs}` : "/wallpapers";
}

export default async function WallpapersPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const kindParam = one(sp.kind);
  const kind: WallpaperKindFilter = kindParam === "live" || kindParam === "static" ? kindParam : "all";
  const category = one(sp.category);
  const anime = one(sp.anime);
  const orientation = one(sp.orientation);
  const style = one(sp.style);
  const sort = one(sp.sort) || "featured";
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const user = await getSessionUser();

  const [counts, facets, list] = await Promise.all([
    kindCounts(),
    getFacets(kind),
    listWallpapers({
      q,
      kind,
      category,
      anime,
      orientation,
      style,
      sort,
      page,
      pageSize: PAGE_SIZE,
      userId: user?.id ?? null,
    }),
  ]);

  const query = new URLSearchParams();
  if (q) query.set("q", q);
  if (kind !== "all") query.set("kind", kind);
  if (category) query.set("category", category);
  if (anime) query.set("anime", anime);
  if (orientation) query.set("orientation", orientation);
  if (style) query.set("style", style);
  if (sort !== "featured") query.set("sort", sort);
  const baseQuery = query.toString();

  const tabs: { key: WallpaperKindFilter; label: string; count: number; icon: typeof Layers }[] = [
    { key: "all", label: "All", count: counts.total, icon: Layers },
    { key: "static", label: "Static", count: counts.static, icon: ImageIcon },
    { key: "live", label: "Live", count: counts.live, icon: Waves },
  ];

  return (
    <div className="pb-10">
      <header className="relative overflow-hidden pt-6 sm:pt-10">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="eyebrow flex items-center gap-2">
              <span className="inline-block h-1 w-6 rounded-full" style={{ background: "var(--t-accent-2)" }} />
              Library / Wallpapers
            </p>
            <h1 className="display mt-3 text-[clamp(2.5rem,7vw,5.2rem)]">
              Every screen,
              <span className="serif text-gradient"> after dark.</span>
            </h1>
            <p className="mt-4 max-w-xl text-[0.88rem] leading-relaxed text-[#a6a6b8]">
              {counts.total.toLocaleString()} wallpapers indexed in this build — {counts.live.toLocaleString()} live loops and{" "}
              {counts.static.toLocaleString()} stills. Preview in motion, save favourites and take only the files you are allowed
              to keep.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/wallpapers/live" className="btn">
              <Waves size={14} /> Live only
            </Link>
            <Link href="#upload" className="btn btn-primary">
              <Upload size={14} /> Upload yours
            </Link>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = kind === tab.key;
            return (
              <Link
                key={tab.key}
                href={tabHref(tab.key, q, sort)}
                className="flex items-center gap-2 rounded-full border px-4 py-2 text-[0.78rem] transition-colors"
                style={{
                  borderColor: active ? "color-mix(in srgb, var(--t-accent) 55%, transparent)" : "rgba(255,255,255,0.09)",
                  background: active ? "color-mix(in srgb, var(--t-accent) 16%, transparent)" : "rgba(255,255,255,0.02)",
                  color: active ? "white" : "#a6a6b8",
                }}
              >
                <Icon size={14} />
                {tab.label}
                <span className="rounded-full bg-black/30 px-1.5 py-0.5 text-[0.62rem] text-[#c9c9d8]">
                  {tab.count.toLocaleString()}
                </span>
              </Link>
            );
          })}
          <span className="ml-auto hidden items-center gap-1.5 text-[0.68rem] text-[#61627a] sm:flex">
            <Database size={12} /> Counts read from the hosted database
          </span>
        </div>
      </header>

      <ThemeGallery signedIn={!!user} />

      <div className="mt-8">
        <Suspense fallback={<div className="skeleton h-10 w-full max-w-3xl" />}>
          <WallpaperFilters
            categories={facets.categories.slice(0, 18)}
            animeOptions={facets.anime.slice(0, 18)}
            orientations={facets.orientations}
            styles={facets.styles}
            basePath="/wallpapers"
          />
        </Suspense>
      </div>

      {kind === "static" && counts.static === 0 ? (
        <section className="panel mb-6 overflow-hidden p-6 sm:p-9">
          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-center">
            <div>
              <p className="eyebrow">Still wallpapers</p>
              <h2 className="display mt-2 text-[clamp(1.5rem,3.4vw,2.4rem)]">
                The static set is <span className="serif text-gradient">not here yet.</span>
              </h2>
              <p className="mt-3 max-w-xl text-[0.82rem] leading-relaxed text-[#a6a6b8]">
                The older still-wallpaper dataset (about 880 entries) was not in this workspace. We did not invent it or
                substitute a different folder. Your own JPEG, PNG and WebP uploads appear here immediately, and Miraveil
                originals will be added by the studio.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href="#upload" className="btn btn-primary btn-sm">
                  <Upload size={13} /> Upload a still
                </Link>
                <Link href="/wallpapers/live" className="btn btn-sm">
                  Browse {counts.live.toLocaleString()} live wallpapers
                </Link>
              </div>
            </div>
            <div className="relative overflow-hidden rounded-2xl border border-white/[0.07] bg-[radial-gradient(circle_at_30%_20%,rgba(139,92,246,0.3),transparent_60%),#0b0c12] p-6">
              <p className="text-[0.7rem] text-[#8b8b9e]">Dataset status</p>
              <ul className="mt-3 space-y-2 text-[0.75rem] text-[#c9c9d8]">
                <li className="flex items-center justify-between gap-3 border-b border-white/[0.06] pb-2">
                  <span>Live CSV supplied</span>
                  <span className="text-[#f9a8d4]">{counts.live.toLocaleString()} rows</span>
                </li>
                <li className="flex items-center justify-between gap-3 border-b border-white/[0.06] pb-2">
                  <span>Static CSV</span>
                  <span className="text-[#8b8b9e]">missing</span>
                </li>
                <li className="flex items-center justify-between gap-3">
                  <span>Own uploads</span>
                  <span className="text-[#8b8b9e]">ready</span>
                </li>
              </ul>
            </div>
          </div>
        </section>
      ) : null}

      <WallpaperGrid
        initial={list}
        baseQuery={baseQuery}
        signedIn={Boolean(user)}
        emptyTitle={kind === "static" ? "No still wallpapers match this view." : "No wallpapers match these filters yet."}
        emptyBody={
          kind === "static"
            ? "Upload a JPEG, PNG or WebP to start your own still library."
            : "Try a different collection, orientation or search. The full live index is still available."
        }
      />

      <PcThemeCta />
      <UploadPanel signedIn={Boolean(user)} />

      <section className="mt-10 grid gap-4 lg:grid-cols-3">
        <div className="panel p-5">
          <p className="eyebrow">Where the data comes from</p>
          <p className="mt-2 text-[0.78rem] leading-relaxed text-[#a6a6b8]">
            The live records come from the CSV supplied with this project: 1,790 unique rows, imported without edits to the
            source file. Titles, categories and source URLs are preserved.
          </p>
        </div>
        <div className="panel p-5">
          <p className="eyebrow">What we host</p>
          <p className="mt-2 text-[0.78rem] leading-relaxed text-[#a6a6b8]">
            Miraveil only stores files you upload or Miraveil originals. Third-party wallpapers stream from their creators&apos;
            servers and open at the source page. Nothing is proxied or rehosted.
          </p>
        </div>
        <div className="panel p-5">
          <p className="eyebrow">Link health</p>
          <p className="mt-2 text-[0.78rem] leading-relaxed text-[#a6a6b8]">
            The CSV says most media was verified when it was collected. This build has not rechecked all 1,790 URLs; links can
            move or block embedding. The preview says so when a file fails.
          </p>
          <a
            href="https://livelywallpaper.app/live-wallpapers/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1 text-[0.7rem] text-[color:var(--t-accent-2)]"
          >
            Original live wallpaper catalogue <ExternalLink size={11} />
          </a>
        </div>
      </section>
    </div>
  );
}
