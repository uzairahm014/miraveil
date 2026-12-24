import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Clapperboard,
  Download,
  Gamepad2,
  Heart,
  MessageSquare,
  Music2,
  Play,
  Scissors,
  Sparkles,
  Users,
  Waves,
} from "lucide-react";
import { all, get } from "@/lib/db";
import { rowToAnime } from "@/lib/media";
import { animeFromAniList, fetchAniListDetail } from "@/lib/anilist";
import type { Anime } from "@/lib/types";
import { getSessionUser } from "@/lib/auth";
import { memberCount } from "@/lib/members";
import AnimeCard from "@/components/AnimeCard";
import MemberCounter from "@/components/MemberCounter";
import Rail from "@/components/Rail";
import tracks from "@/data/music.json";
import ShareRow from "@/components/growth/ShareRow";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Miraveil — Your world after dark.",
  description:
    "Miraveil is a night-side entertainment platform: anime, manga, a professional editor, wallpapers, community, music, an original game and AI in one place.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "Miraveil — Your world after dark.",
    description: "Anime, editing, wallpapers, community, music and an original game. After dark, it is all yours.",
    type: "website",
    siteName: "Miraveil",
    url: "/",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Miraveil — your world after dark" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Miraveil — Your world after dark.",
    description: "Anime, editing, wallpapers, community, music and an original game. After dark, it is all yours.",
    images: ["/opengraph-image"],
  },
};

type WallpaperRow = {
  id: string;
  title: string;
  kind: string;
  category: string | null;
  thumb_url: string | null;
  video_url: string | null;
  source_url: string | null;
  origin: string | null;
};

type PostRow = {
  id: string;
  body: string;
  title: string | null;
  created_at: string;
  handle: string;
  display_name: string;
  avatar_url: string | null;
  likes: number;
};

function isDatabaseUnavailable(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
  return /DATABASE_URL is not set|connection refused|connection terminated|could not connect|timeout expired|server closed the connection/i.test(message)
    || /^(08000|08001|08003|08006|28P01|57P01|ECONNREFUSED|ENOTFOUND|ETIMEDOUT)$/.test(code);
}

function DatabaseUnavailableHome() {
  return (
    <div className="pb-12">
      <section className="relative -mx-[clamp(1rem,3vw,2.5rem)] min-h-[72vh] overflow-hidden border-b border-white/[0.06]">
        <div className="absolute inset-0">
          <Image
            src="/brand/hero-800.webp"
            alt=""
            width={800}
            height={432}
            priority
            sizes="100vw"
            className="h-full w-full object-cover object-center opacity-70"
          />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,#05050a_4%,rgba(5,5,10,0.86)_45%,rgba(5,5,10,0.38)),linear-gradient(0deg,#05050a_2%,transparent_70%)]" />
        </div>
        <div className="relative mx-auto flex min-h-[72vh] max-w-[1560px] flex-col justify-center px-[clamp(1rem,3vw,2.5rem)] py-16">
          <p className="eyebrow">Miraveil · local preview</p>
          <h1 className="display mt-5 max-w-3xl text-[clamp(3rem,8vw,6.5rem)] leading-[0.9]">
            Your world <span className="serif block text-gradient">after dark.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-sm leading-relaxed text-[#c5c5d2]">
            The frontend is running, but its PostgreSQL database is unavailable. Connect `DATABASE_URL` to load the live catalogue, accounts, saves and community data. Nothing here is filled with sample member counts.
          </p>
          <div className="mt-7 flex flex-wrap gap-2.5">
            <Link href="/login?next=%2Fworlds%2Fkisetsu-ward" className="btn btn-primary btn-lg">
              <Gamepad2 size={16} /> Sign in to open Miraveil Worlds
            </Link>
            <Link href="/about" className="btn btn-lg">About Miraveil <ArrowRight size={14} /></Link>
          </div>
          <div className="mt-8 grid max-w-3xl gap-3 sm:grid-cols-2">
            <div className="panel p-4">
              <p className="eyebrow">Game already in the site</p>
              <p className="mt-2 text-sm font-medium">Miraveil Worlds · Kisetsu Ward</p>
              <p className="mt-1 text-xs leading-relaxed text-[#9b9bac]">The former Nightfall game is now the open-world district Kisetsu Ward at `/worlds/kisetsu-ward`, inside Miraveil Worlds. It requires an account.</p>
            </div>
            <div className="panel p-4">
              <p className="eyebrow">Aetherveil · District 04 · Playable now</p>
              <p className="mt-2 text-sm font-medium">Supplied concept art</p>
              <p className="mt-1 text-xs leading-relaxed text-[#9b9bac]">Aetherveil is now a playable Miraveil Worlds district with seven original cast figures. The supplied art stays as the reference gallery; live screenshots come from the district itself.</p>
            </div>
          </div>
          <p className="mt-5 text-[0.68rem] text-[#747589]">Setup: copy `.env.example` to `.env.local`, set a PostgreSQL `DATABASE_URL`, then run `npm run db:seed`.</p>
        </div>
      </section>
    </div>
  );
}

export default async function HomePage() {
  try {
    return await HomePageWithDatabase();
  } catch (error) {
    if (!isDatabaseUnavailable(error)) throw error;
    console.error("Rendering the local preview because the database is unavailable.", error);
    return <DatabaseUnavailableHome />;
  }
}

async function HomePageWithDatabase() {
  const [user, initialMembers] = await Promise.all([getSessionUser(), memberCount()]);
  const publicOnly = !user;
  const animeScope = publicOnly ? " AND origin = 'anilist'" : "";

  const [spotlightRow, trendingRows, airingRows, filmRows, staticWalls, liveWall, posts, countRows] =
    await Promise.all([
      get(
        `SELECT * FROM anime WHERE published = 1${animeScope} AND banner IS NOT NULL AND cover IS NOT NULL ORDER BY (COALESCE(score, 60) * COALESCE(popularity, 0)) DESC LIMIT 1`,
      ),
      all(`SELECT * FROM anime WHERE published = 1${animeScope} ORDER BY popularity DESC LIMIT 22`),
      all(`SELECT * FROM anime WHERE published = 1${animeScope} AND status = 'RELEASING' ORDER BY popularity DESC LIMIT 24`),
      all(`SELECT * FROM anime WHERE published = 1${animeScope} AND format = 'MOVIE' ORDER BY score DESC LIMIT 24`),
      all<WallpaperRow>(
        "SELECT id, title, kind, category, thumb_url, video_url, source_url, origin FROM wallpapers WHERE kind = 'static' ORDER BY featured DESC, created_at DESC LIMIT 4",
      ),
      get<WallpaperRow>(
        "SELECT id, title, kind, category, thumb_url, video_url, source_url, origin FROM wallpapers WHERE kind = 'live' AND video_url IS NOT NULL AND thumb_url IS NOT NULL ORDER BY featured DESC, likes DESC LIMIT 1",
      ),
      all<PostRow>(
        `SELECT p.id, p.body, p.title, p.created_at, u.handle, u.display_name, u.avatar_url,
          (SELECT COUNT(*) FROM post_likes l WHERE l.post_id = p.id) AS likes
         FROM posts p JOIN users u ON u.id = p.user_id
         ORDER BY p.created_at DESC LIMIT 3`,
      ),
      Promise.all([
        get<{ c: number }>(`SELECT COUNT(*) AS c FROM anime WHERE published = 1${animeScope}`),
        get<{ c: number }>(`SELECT COUNT(*) AS c FROM manga WHERE published = 1${animeScope}`),
        get<{ c: number }>("SELECT COUNT(*) AS c FROM wallpapers"),
        get<{ c: number }>("SELECT COUNT(*) AS c FROM wallpapers WHERE kind = 'live'"),
      ]),
    ]);

  const spotlight = spotlightRow ? rowToAnime(spotlightRow) : null;
  // Each title appears once on the home page. Without this, the spotlight title
  // repeated in "Trending now" and the same card showed up in several rows.
  const seenPreviewIds = new Set<number>();
  if (spotlight) seenPreviewIds.add(spotlight.id);
  const uniqueRow = (rows: Record<string, unknown>[], limit: number): Anime[] => {
    const out: Anime[] = [];
    for (const row of rows) {
      const item = rowToAnime(row);
      if (seenPreviewIds.has(item.id)) continue;
      seenPreviewIds.add(item.id);
      out.push(item);
      if (out.length >= limit) break;
    }
    return out;
  };
  const spotlightCard = spotlight;
  const trending: Anime[] = uniqueRow(trendingRows, 14);
  const airing: Anime[] = uniqueRow(airingRows, 14);
  const films: Anime[] = uniqueRow(filmRows, 14);
  void spotlightCard;
  const [animeCount, mangaCount, wallpaperCount, liveCount] = countRows;

  const counts = {
    anime: Number(animeCount?.c ?? 0),
    manga: Number(mangaCount?.c ?? 0),
    wallpapers: Number(wallpaperCount?.c ?? 0),
    live: Number(liveCount?.c ?? 0),
  };

  let continueWatching: { anime: Anime; ref: string; position: number; duration: number }[] = [];
  if (user) {
    const rows = await all<{ ref: string; label: string | null; position: number; duration: number }>(
      "SELECT ref, label, position, duration FROM progress WHERE user_id = ? AND kind = 'episode' AND position > 20 ORDER BY updated_at DESC LIMIT 8",
      user.id,
    );
    continueWatching = (
      await Promise.all(
        rows.map(async (row) => {
          const animeId = Number(String(row.ref).split(":")[0]);
          if (!Number.isFinite(animeId)) return null;
          const animeRow = await get("SELECT * FROM anime WHERE id = ? AND published = 1", animeId);
          if (animeRow) return { anime: rowToAnime(animeRow), ref: row.ref, position: row.position, duration: row.duration };
          // Catalogue titles come from AniList, so look up the title there when it is not a local row.
          try {
            const { detail } = await fetchAniListDetail(animeId);
            return detail ? { anime: animeFromAniList(detail), ref: row.ref, position: row.position, duration: row.duration } : null;
          } catch {
            return null;
          }
        }),
      )
    ).filter((item): item is { anime: Anime; ref: string; position: number; duration: number } => Boolean(item));
  }

  const siteBase = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://miraveil.vercel.app").replace(/\/+$/, "");
  const websiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Miraveil",
    url: siteBase,
    description:
      "Miraveil is a night-side entertainment platform for anime, manga, editing, wallpapers, community, music and AI.",
    potentialAction: {
      "@type": "SearchAction",
      target: `${siteBase}/anime?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <div className="pb-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
      />
      {/* hero */}
      <section className="hero-stage -mx-[clamp(1rem,3vw,2.5rem)]">
        <div className="absolute inset-0">
          {/* Original brand art. It matches the neon city and avoids borrowed
              anime key art in the largest surface on the site. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <Image
            src="/brand/hero-800.webp"
            alt=""
            width={800}
            height={432}
            priority
            sizes="(max-width: 640px) 100vw, 50vw"
            placeholder="blur"
            blurDataURL="data:image/webp;base64,UklGRoAAAABXRUJQVlA4IHQAAAAQBACdASoUAAsAPu1iqk4ppaQiMAgBMB2JQBOmUABpxRiVaB36TCqQAAD+9CIumHIxMSNPYWmJ9IhAqQtZrA2P47GMijC2tybJQxi2J0JbUcmdK7hPE7jKkkrVOsRL5eL0l/l2niktXl+5+mDQBeIAboAAAA=="
            className="h-full w-full object-cover object-center opacity-65"
          />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,#05050a_4%,rgba(5,5,10,0.82)_42%,rgba(5,5,10,0.18)_78%),linear-gradient(0deg,#05050a_2%,rgba(5,5,10,0.3)_48%,transparent_72%)] sm:bg-[linear-gradient(90deg,#05050a_4%,rgba(5,5,10,0.85)_38%,rgba(5,5,10,0.2)_75%),linear-gradient(0deg,#05050a_2%,transparent_45%)]" />
        </div>

        <div className="hero-beam-line" aria-hidden />
        <div className="hero-grid-lines" aria-hidden />
        <div className="hero-orbs o1" aria-hidden />
        <div className="hero-orbs o2" aria-hidden />

        <div className="relative z-[2] mx-auto grid max-w-[1600px] gap-10 px-[clamp(1rem,3vw,2.5rem)] pb-16 pt-[11vh] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-center">
          <div className="max-w-3xl">
            <div className="mb-2">
              <MemberCounter initial={initialMembers} variant="hero" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip"><Sparkles size={11} /> Manga Studio · open</span>
              <span className="chip">Every feature free</span>
            </div>

            <h1 className="display hero-title mt-6">
              Your world
              <span className="serif block text-gradient">after dark.</span>
            </h1>

            <p className="hero-lead mt-6">
              Anime, manga, a real editing studio, moving wallpapers, a social world, original music, a playable
              neon city and an AI workspace. One account. One night.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-2.5">
              <Link href="/anime" className="btn btn-primary btn-lg">
                <Clapperboard size={16} /> Explore anime
              </Link>
              <Link href="/editor" className="btn btn-lg">
                <Scissors size={15} /> Open the editor
              </Link>
              <Link href="/wallpapers/live" className="btn btn-ghost btn-lg">
                Live wallpapers <ArrowRight size={14} />
              </Link>
            </div>

            <div className="mt-4">
              <ShareRow path="/" title="Miraveil — your world after dark" text="Anime, manga, an editor and a companion room. Come and look." compact />
            </div>

            <div className="hero-stat-row mt-9">
              <span><strong>{counts.anime}</strong><span>anime titles</span></span>
              <span><strong>{counts.manga}</strong><span>manga series</span></span>
              <span><strong>{counts.wallpapers.toLocaleString("en-GB")}</strong><span>wallpapers</span></span>
              <span><strong>{tracks.length}</strong><span>original tracks</span></span>
            </div>
          </div>

          <div className="relative">
            {spotlight ? (
              <div className="hero-spotlight glass">
                <Link href={`/anime/${spotlight.id}`} className="group block">
                  <div className="relative h-60 overflow-hidden rounded-[18px] bg-[#0b0c14] sm:h-72">
                    {(spotlight.banner || spotlight.cover) && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={spotlight.banner || spotlight.cover || ""}
                        alt=""
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    )}
                    <div className="absolute inset-0 bg-[linear-gradient(to_top,rgba(4,4,10,0.96)_2%,rgba(4,4,10,0.25)_52%,rgba(4,4,10,0.05))]" />
                    <span className="chip chip-accent absolute left-3 top-3">
                      <Sparkles size={11} /> Tonight&apos;s spotlight
                    </span>
                    <span className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-white text-black shadow-[0_10px_30px_rgba(0,0,0,0.45)] transition-transform duration-300 group-hover:scale-110">
                      <Play size={15} fill="currentColor" />
                    </span>
                    <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                      <p className="display text-[clamp(1.3rem,2.2vw,1.8rem)] leading-tight text-white">
                        {spotlight.title_english || spotlight.title}
                      </p>
                      <p className="mt-1.5 text-[0.72rem] text-[#d0d0de]">
                        {[spotlight.year, spotlight.format?.replaceAll("_", " "), spotlight.score ? `${spotlight.score}%` : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                  </div>
                </Link>
                <div className="mt-3 flex flex-wrap items-center gap-2 px-0.5 pb-0.5">
                  <Link href="/studio/manga" className="btn btn-primary btn-sm flex-1">
                    <Sparkles size={12} /> Open Manga Studio
                  </Link>
                  <Link href="/anime" className="btn btn-sm">
                    Full catalogue <ArrowRight size={12} />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="panel p-6">
                <p className="eyebrow flex items-center gap-1.5"><Sparkles size={11} /> Create</p>
                <p className="display mt-2 text-2xl">Your studio.</p>
                <p className="mt-1 text-[0.74rem] leading-relaxed text-[#b0b1c6]">
                  Make your own manga, cut a video, upload a wallpaper or post to the community. Open to everyone.
                </p>
                <Link href="/studio/manga" className="btn btn-primary btn-sm mt-3">Open Manga Studio</Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* feature bento */}
      <section className="feature-bento mt-8" aria-label="Explore Miraveil">
        {[
          { icon: Clapperboard, title: "Anime", body: "Catalogue, seasons and official provider links.", href: "/anime", glow: "rgba(139,92,246,0.7)" },
          { icon: BookOpen, title: "Manga", body: "Read, track progress and publish your own.", href: "/manga", glow: "rgba(34,211,238,0.6)" },
          { icon: Scissors, title: "Editor", body: "Multi-track editing with real video export.", href: "/editor", glow: "rgba(232,121,249,0.6)" },
          { icon: Waves, title: "Wallpapers", body: "Static and live walls. Use your own themes.", href: "/wallpapers", glow: "rgba(79,124,255,0.7)" },
          { icon: Gamepad2, title: "Kisetsu Ward", body: "Open-world district inside Miraveil Worlds.", href: "/worlds/kisetsu-ward", glow: "rgba(251,191,36,0.55)" },
          { icon: Heart, title: "Companion", body: "Your 3D buddy, her wardrobe and room.", href: "/ai/companion", glow: "rgba(244,114,182,0.6)" },
          { icon: Music2, title: "Music", body: "Original night-signal tracks that keep playing.", href: "/music", glow: "rgba(52,211,153,0.55)" },
          { icon: Users, title: "Community", body: "Post, follow, comment and message.", href: "/community", glow: "rgba(167,139,250,0.65)" },
        ].map((tile) => {
          const TileIcon = tile.icon;
          return (
            <Link
              key={tile.title}
              href={tile.href}
              className="bento-tile group"
              style={{ "--tile-glow": tile.glow } as React.CSSProperties}
            >
              <span className="bento-icon"><TileIcon size={17} /></span>
              <p className="mt-3 text-[0.9rem] font-semibold text-white">{tile.title}</p>
              <p className="mt-1 text-[0.71rem] leading-relaxed text-[#b0b1c6]">{tile.body}</p>
              <span className="mt-2.5 inline-flex items-center gap-1 text-[0.6rem] font-medium uppercase tracking-[0.16em] text-[#a9a9c0] transition-colors group-hover:text-white">
                Open <ArrowRight size={11} />
              </span>
            </Link>
          );
        })}
      </section>

      {continueWatching.length > 0 && (
        <section className="mt-10">
          <div className="section-head">
            <h2>Continue watching</h2>
            <Link href="/library" className="text-[0.72rem] text-[#8b8b9e] hover:text-white">
              Your library
            </Link>
          </div>
          <div className="scroll-row">
            {continueWatching.map(({ anime, ref, position, duration }) => {
              const ep = ref.split(":")[1] ?? "1";
              const pct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;
              return (
                <Link key={ref} href={`/anime/${anime.id}/watch?ep=${ep}`} className="media-card">
                  <div className="poster">
                    {anime.cover && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={anime.cover} alt="" loading="lazy" />
                    )}
                    <div className="poster-meta">
                      <div className="h-1 overflow-hidden rounded-full bg-white/20">
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "var(--t-accent-2)" }} />
                      </div>
                      <p className="mt-1.5 text-[0.63rem] text-[#c9c9d8]">Episode {ep} · {Math.floor(position / 60)} min in</p>
                    </div>
                  </div>
                  <div className="title">{anime.title_english || anime.title}</div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <Rail title="Trending now" subtitle="The titles the community is watching, from AniList popularity." href="/anime?sort=popular">
        {trending.map((anime) => (
          <AnimeCard key={anime.id} anime={anime} />
        ))}
      </Rail>

      {/* editor */}
      <section className="mt-12 overflow-hidden rounded-3xl border border-white/[0.08] bg-[linear-gradient(120deg,rgba(139,92,246,0.14),rgba(10,11,17,0.7)_42%,rgba(34,211,238,0.08))]">
        <div className="grid gap-8 p-6 sm:p-9 lg:grid-cols-[1fr_1.1fr] lg:items-center">
          <div>
            <p className="eyebrow flex items-center gap-2"><Scissors size={12} /> Creator Studio</p>
            <h2 className="display mt-3 text-[clamp(2rem,4.5vw,3.6rem)] leading-[0.95]">
              Cut it like a
              <span className="serif text-gradient"> film.</span>
            </h2>
            <p className="mt-4 max-w-lg text-[0.85rem] leading-relaxed text-[#a6a6b8]">
              A multi-track timeline, keyframes, speed curves, canvas effects and a real WebM export. Your project
              autosaves and reopens in the browser. No watermarks. No gate.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/editor" className="btn btn-primary">
                <Scissors size={14} /> Open the editor
              </Link>
              <Link href="/clips" className="btn">
                Browse clip pack <ArrowUpRight size={13} />
              </Link>
            </div>
            <div className="mt-5 flex flex-wrap gap-3 text-[0.66rem] text-[#71728a]">
              <span>Keyframes</span><span>·</span><span>Speed ramps</span><span>·</span><span>RGB split</span><span>·</span><span>Frame blending (not optical flow)</span>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[#07080d] p-3 shadow-[0_30px_80px_rgba(0,0,0,0.5)]">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-2 pb-2 text-[0.6rem] text-[#6f7083]">
              <span>miraveil_edit_v03.mp4</span>
              <span className="text-[#34d399]">autosaved</span>
            </div>
            <div className="mt-3 grid aspect-video place-items-center rounded-lg bg-[radial-gradient(circle_at_50%_30%,rgba(139,92,246,0.4),rgba(5,5,10,0.9)_65%)]">
              <div className="text-center">
                <p className="serif text-[clamp(1.4rem,3vw,2.4rem)] text-white">the city never sleeps</p>
                <p className="mt-1 text-[0.6rem] tracking-[0.24em] text-[#c4b5fd]">KEYFRAMED TITLE · 00:04:12</p>
              </div>
            </div>
            <div className="mt-3 space-y-1.5">
              {[
                { label: "V1", width: "82%", colour: "linear-gradient(90deg,#8b5cf6,#22d3ee)" },
                { label: "V2", width: "46%", colour: "linear-gradient(90deg,#f472b6,#8b5cf6)" },
                { label: "A1", width: "68%", colour: "linear-gradient(90deg,#22d3ee,#4f7cff)" },
                { label: "T1", width: "30%", colour: "linear-gradient(90deg,#fbbf24,#f472b6)" },
              ].map((track) => (
                <div key={track.label} className="flex items-center gap-2">
                  <span className="w-5 text-[0.55rem] text-[#6f7083]">{track.label}</span>
                  <div className="h-4 flex-1 rounded bg-white/[0.035] p-[3px]">
                    <div className="h-full rounded-sm" style={{ width: track.width, background: track.colour }} />
                  </div>
                </div>
              ))}
              <div className="relative h-3">
                <div className="absolute left-[62%] top-0 h-3 w-px bg-white" />
                <div className="absolute left-[62%] top-0 -translate-x-1/2 rounded-sm bg-white px-1 text-[0.45rem] font-bold text-black">412</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Rail title="Airing this season" subtitle="Currently releasing. Episode links go to the official provider." href="/anime?status=RELEASING">
        {airing.map((anime) => (
          <AnimeCard key={anime.id} anime={anime} />
        ))}
      </Rail>

      {/* wallpapers */}
      <section className="mt-12">
        <div className="section-head">
          <div>
            <h2>Walls that move</h2>
            <p className="mt-1 text-[0.74rem] text-[#8b8b9e]">
              {counts.live.toLocaleString("en-GB")} live loops indexed. Four original stills. Your own uploads welcome.
            </p>
          </div>
          <Link href="/wallpapers" className="flex items-center gap-1.5 text-[0.72rem] text-[#8b8b9e] hover:text-white">
            Wallpaper library <ArrowRight size={13} />
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {staticWalls.map((wall) => (
            <Link key={wall.id} href="/wallpapers?kind=static" className="group relative aspect-[16/10] overflow-hidden rounded-xl border border-white/[0.08] bg-[#0c0d14]">
              {wall.thumb_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={wall.thumb_url} alt={wall.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
                <div>
                  <p className="text-[0.78rem] font-medium">{wall.title}</p>
                  <p className="text-[0.62rem] text-[#9a9ab0]">Miraveil original · download</p>
                </div>
                <Download size={13} className="text-[#b9b9c9]" />
              </div>
            </Link>
          ))}
          {liveWall && (
            <Link href="/wallpapers/live" className="group relative aspect-[16/10] overflow-hidden rounded-xl border border-white/[0.08] bg-[#0c0d14] sm:col-span-2 lg:col-span-4">
              {liveWall.thumb_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={liveWall.thumb_url} alt="" loading="lazy" className="h-full w-full object-cover opacity-70 transition-transform duration-700 group-hover:scale-105" />
              )}
              <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(5,5,10,0.95),rgba(5,5,10,0.15))]" />
              <div className="absolute inset-y-0 left-0 flex max-w-md flex-col justify-center p-5 sm:p-7">
                <span className="chip chip-accent w-fit"><Waves size={11} /> Live wallpaper</span>
                <p className="display mt-2 text-2xl">{liveWall.title}</p>
                <p className="mt-1 text-[0.72rem] text-[#a6a6b8]">
                  Preview in the browser. Use it on Windows with the open-source Lively Wallpaper app.
                </p>
                <span className="mt-3 flex items-center gap-1 text-[0.72rem] text-[color:var(--t-accent-2)]">
                  Open live library <ArrowRight size={12} />
                </span>
              </div>
            </Link>
          )}
        </div>
      </section>

      {/* game */}
      <section className="relative mt-12 overflow-hidden rounded-3xl border border-white/[0.08]">
        <div className="absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/hero-night-city.jpg" alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,#05050a_2%,rgba(5,5,10,0.85)_45%,rgba(5,5,10,0.2)),linear-gradient(0deg,#05050a,transparent_55%)]" />
        </div>
        <div className="relative grid gap-6 p-6 sm:p-9 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <p className="eyebrow flex items-center gap-2"><Gamepad2 size={12} /> Miraveil Worlds · Open ward</p>
            <h2 className="display mt-3 text-[clamp(2.2rem,6vw,4.8rem)] leading-[0.9]">
              Kisetsu Ward
              <span className="serif block text-[0.35em] text-[color:var(--t-accent-2)]">a city that keeps its own hours.</span>
            </h2>
            <p className="mt-4 max-w-xl text-[0.84rem] leading-relaxed text-[#b9b9c9]">
              The former Nightfall game now lives inside Miraveil Worlds as the open-world district Kisetsu Ward. Third-person
              exploration, NPCs with daily routines, a main quest, dinner, a cat and your Worlds avatar. Runs in the browser and
              saves to your account. A playable vertical slice, built with Three.js — not a finished AAA game.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/worlds/kisetsu-ward" className="btn btn-primary">
                <Play size={14} /> Play Kisetsu Ward
              </Link>
              <Link href="/worlds" className="btn">
                All of Miraveil Worlds <ArrowUpRight size={13} />
              </Link>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-[0.65rem] text-[#a6a6b8] lg:flex-col">
            <span className="chip">WebGL · Three.js</span>
            <span className="chip">Save / load</span>
            <span className="chip">Original assets</span>
            <span className="chip">Blender pipeline</span>
          </div>
        </div>
      </section>

      <Rail title="Films for the quiet hours" subtitle="Feature films from the catalogue." href="/anime?format=MOVIE">
        {films.map((anime) => (
          <AnimeCard key={anime.id} anime={anime} />
        ))}
      </Rail>

      <div className="mt-12 grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        {/* community */}
        <section className="panel p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow flex items-center gap-2"><Users size={12} /> Community</p>
              <h2 className="display mt-2 text-2xl">What the night is saying</h2>
            </div>
            <Link href="/community" className="btn btn-sm">Open feed</Link>
          </div>

          {posts.length === 0 ? (
            <div className="mt-5 rounded-xl border border-white/[0.07] p-5 text-center">
              <MessageSquare size={18} className="mx-auto text-[#6f7083]" />
              <p className="mt-2 text-[0.82rem]">No posts yet. Start the first thread.</p>
              <Link href="/community" className="btn btn-primary btn-sm mt-3">Write a post</Link>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {posts.map((post) => (
                <Link key={post.id} href={`/community?post=${post.id}`} className="flex gap-3 rounded-xl border border-white/[0.06] p-3 transition-colors hover:border-white/15">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,var(--t-accent),var(--t-accent-2))] text-[0.7rem] font-semibold text-black">
                    {post.display_name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[0.72rem] text-[#c9c9d8]">
                      {post.display_name} <span className="text-[#61627a]">@{post.handle}</span>
                    </p>
                    <p className="mt-1 line-clamp-2 text-[0.8rem] text-[#b9b9c9]">{post.title || post.body}</p>
                    <p className="mt-1.5 flex items-center gap-2 text-[0.62rem] text-[#61627a]">
                      <Heart size={10} /> {post.likes} · {new Date(post.created_at).toLocaleDateString("en-GB")}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* music */}
        <section className="panel p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow flex items-center gap-2"><Music2 size={12} /> Original audio</p>
              <h2 className="display mt-2 text-2xl">Night signal</h2>
            </div>
            <Link href="/music" className="icon-btn"><ArrowUpRight size={15} /></Link>
          </div>
          <div className="mt-4 space-y-1">
            {tracks.map((track, index) => (
              <Link key={track.id} href="/music" className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-white/[0.05]">
                <span className="w-4 text-[0.62rem] text-[#61627a]">{String(index + 1).padStart(2, "0")}</span>
                <span className="grid h-8 w-8 place-items-center rounded-md bg-[linear-gradient(135deg,rgba(139,92,246,0.8),rgba(34,211,238,0.7))]">
                  <Play size={11} fill="#07070c" color="#07070c" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.8rem]">{track.title}</span>
                  <span className="block text-[0.62rem] text-[#71728a]">{track.mood} · {track.bpm} BPM</span>
                </span>
                <span className="text-[0.62rem] text-[#61627a]">{Math.floor(track.duration / 60)}:{(track.duration % 60).toString().padStart(2, "0")}</span>
              </Link>
            ))}
          </div>
          <p className="mt-3 text-[0.62rem] leading-relaxed text-[#61627a]">
            Original compositions generated for Miraveil. Playback continues while you move through the platform.
          </p>
        </section>
      </div>

      {/* capability strip */}
      <section className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: BookOpen, title: "Manga", body: "Search AniList manga metadata, read CBZ/ZIP files you own, or publish creator-made chapters.", href: "/manga" },
          { icon: Sparkles, title: "AI Studio", body: "Connect Ollama or any OpenAI-compatible model. Image generation with safe mode.", href: "/ai" },
          { icon: Download, title: "Downloads", body: "Batch ZIP for original assets and your files. Official links for everything else.", href: "/downloads" },
          { icon: Sparkles, title: "Creator Studio", body: "Make manga, cut video, upload wallpapers and publish to the community.", href: "/studio" },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.title} href={item.href} className="panel group p-4 transition-colors hover:border-white/20">
              <Icon size={16} className="text-[color:var(--t-accent-2)]" />
              <p className="mt-2.5 text-[0.85rem] font-medium">{item.title}</p>
              <p className="mt-1 text-[0.7rem] leading-relaxed text-[#8b8b9e]">{item.body}</p>
              <span className="mt-2 inline-flex items-center gap-1 text-[0.65rem] text-[#71728a] group-hover:text-white">
                Open <ArrowRight size={11} />
              </span>
            </Link>
          );
        })}
      </section>

      <footer className="mt-14 border-t border-white/[0.07] pt-6">
        <div className="flex flex-col justify-between gap-4 text-[0.68rem] text-[#61627a] sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/mark.svg" alt="" className="h-6 w-6" />
            <span className="wordmark text-[0.62rem] text-[#9a9ab0]">Miraveil</span>
            <span>© {new Date().getFullYear()} · Your world after dark.</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/studio" className="hover:text-white">Creator Studio</Link>
            <Link href="/invite" className="hover:text-white">Invite friends</Link>
            <Link href="/community/feedback" className="hover:text-white">Feedback</Link>
            <Link href="/settings" className="hover:text-white">Settings</Link>
            <a href="https://anilist.co" target="_blank" rel="noopener noreferrer" className="hover:text-white">Metadata: AniList</a>
          </div>
        </div>
        <p className="mt-3 max-w-4xl text-[0.62rem] leading-relaxed text-[#4f5064]">
          Miraveil does not host or stream copyrighted anime. Episode buttons open licensed providers. The wallpaper index links to
          third-party creators and stores only original or user-uploaded files. All original art, music, clips and the Kisetsu Ward
          game were created for this project.
        </p>
      </footer>
    </div>
  );
}
