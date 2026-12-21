import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Clock,
  ExternalLink,
  Film,
  Star,
  Tv,
  Users,
} from "lucide-react";
import { get, all } from "@/lib/db";
import { rowToAnime } from "@/lib/media";
import { animeFromAniList, fetchAniListDetail } from "@/lib/anilist";
import { getSessionUser } from "@/lib/auth";
import AnimeActions from "@/components/anime/AnimeActions";
import EpisodeList from "@/components/anime/EpisodeList";
import AnimeCard from "@/components/AnimeCard";
import OriginalSeriesView from "@/components/anime/OriginalSeriesView";
import { seriesEpisodes } from "@/lib/series-content";
import CommentsGate from "@/components/CommentsGate";
import ShareRow from "@/components/growth/ShareRow";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const animeId = Number(id);
  if (!Number.isInteger(animeId) || animeId <= 0) return { title: "Anime" };
  const row = await get<{ title: string; title_english: string | null; description: string | null; origin: string | null; owner_id: string | null; published: number }>(
    "SELECT title, title_english, description, origin, owner_id, published FROM anime WHERE id = ?",
    animeId,
  );
  if (!row) {
    const { detail } = await fetchAniListDetail(animeId);
    if (!detail) return { title: "Anime" };
    return { title: `${detail.title} · Miraveil`, description: detail.description?.slice(0, 160) ?? undefined };
  }
  if (row.origin === "admin" && Number(row.published) !== 1) {
    const user = await getSessionUser();
    if (!user || user.id !== row.owner_id) notFound();
  }
  const title = String(row.title_english || row.title);
  const description = String(row.description ?? "").slice(0, 160);
  return {
    title,
    description,
    alternates: { canonical: `/anime/${id}` },
    openGraph: {
      title: `${title} · Miraveil`,
      description,
      type: "website",
      siteName: "Miraveil",
      url: `/anime/${id}`,
      images: [{ url: `/anime/${id}/opengraph-image`, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} · Miraveil`,
      description,
      images: [`/anime/${id}/opengraph-image`],
    },
  };
}

export default async function AnimeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const animeId = Number(id);
  if (!Number.isInteger(animeId) || animeId <= 0) notFound();

  const row = await get("SELECT * FROM anime WHERE id = ?", animeId);
  const remote = row ? null : await fetchAniListDetail(animeId);
  if (!row && !remote?.detail) notFound();
  const anime = row ? rowToAnime(row) : animeFromAniList(remote!.detail!);
  const user = await getSessionUser();
  const isOwner = Boolean(user && user.role === "owner" && row?.owner_id === user.id);
  const isOriginal = String(row?.origin ?? "anilist") === "admin";
  if (isOriginal && Number(row?.published ?? 1) !== 1 && !isOwner) notFound();

  const watchlist = user
    ? await get<{ status: string; score: number | null }>(
        "SELECT status, score FROM watchlist WHERE user_id = ? AND anime_id = ?",
        user.id,
        animeId,
      )
    : undefined;
  const favourite = user
    ? Boolean(
        await get("SELECT 1 AS x FROM favourites WHERE user_id = ? AND kind = 'anime' AND ref = ?", user.id, String(animeId)),
      )
    : false;

  const progressRows = user
    ? await all<{ ref: string; position: number; duration: number }>(
        "SELECT ref, position, duration FROM progress WHERE user_id = ? AND kind = 'episode' AND ref LIKE ?",
        user.id,
        `${animeId}:%`,
      )
    : [];
  const progress = Object.fromEntries(progressRows.map((item) => [item.ref, { position: item.position, duration: item.duration }]));

  if (isOriginal) {
    const originalEpisodes = await seriesEpisodes(animeId, isOwner);
    return (
      <OriginalSeriesView
        anime={anime}
        episodes={originalEpisodes}
        signedIn={Boolean(user)}
        watchlist={watchlist}
        favourite={favourite}
        progress={progress}
        isOwner={isOwner}
      />
    );
  }

  const { detail, stale } = remote ?? await fetchAniListDetail(animeId);

  const episodes =
    detail?.episodes.map((episode, index) => ({
      index: index + 1,
      title: episode.title || `Episode ${index + 1}`,
      thumbnail: episode.thumbnail,
      url: episode.url,
      site: episode.site,
    })) ?? [];

  const providers = detail?.externalLinks.filter((link) => link.type === "STREAMING") ?? [];
  const banner = detail?.banner || anime.banner || anime.cover;
  const description = detail?.description || anime.description || "No synopsis is available yet.";

  const siteBase = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://miraveil.vercel.app").replace(/\/+$/, "");
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "TVSeries",
    name: anime.title_english || anime.title,
    alternateName: anime.title_english && anime.title !== anime.title_english ? anime.title : undefined,
    description,
    image: banner || anime.cover || undefined,
    genre: anime.genres.length ? anime.genres : undefined,
    url: `${siteBase}/anime/${id}`,
    inLanguage: "ja",
  };

  return (
    <article className="pb-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <section className="relative -mx-[clamp(1rem,3vw,2.5rem)] overflow-hidden border-b border-white/[0.06]">
        <div className="absolute inset-0">
          {banner && (
            // eslint-disable-next-line @next/next/no-img-element
            <Image src={banner} alt="" width={1600} height={900} sizes="(max-width: 640px) 390px, 50vw" quality={60} priority className="h-full w-full object-cover object-[center_25%] opacity-60" />
          )}
          <div className="absolute inset-0 bg-[linear-gradient(90deg,#05050a_2%,rgba(5,5,10,0.82)_38%,rgba(5,5,10,0.4)),linear-gradient(0deg,#05050a,transparent_60%)]" />
        </div>

        <div className="relative mx-auto max-w-[1560px] px-[clamp(1rem,3vw,2.5rem)] pb-8 pt-6">
          <Link href="/anime" className="inline-flex items-center gap-1.5 text-[0.72rem] text-[#a6a6b8] hover:text-white">
            <ArrowLeft size={13} /> Anime catalogue
          </Link>

          <div className="mt-6 grid gap-6 sm:grid-cols-[180px_1fr] lg:grid-cols-[220px_1fr] lg:items-end">
            <div className="poster w-[150px] shadow-[0_30px_70px_rgba(0,0,0,0.55)] sm:w-full">
              {anime.cover && (
                // eslint-disable-next-line @next/next/no-img-element
                <Image src={anime.cover} alt={anime.title} width={300} height={450} sizes="(max-width: 640px) 156px, 220px" quality={60} />
              )}
            </div>

            <div className="max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="chip chip-accent">{anime.format?.replaceAll("_", " ") ?? "Anime"}</span>
                {anime.status && <span className="chip">{anime.status.replaceAll("_", " ").toLowerCase()}</span>}
                {anime.year && <span className="chip"><CalendarDays size={10} /> {anime.year}</span>}
                {anime.season && <span className="chip">{anime.season.toLowerCase()}</span>}
                {anime.score && <span className="chip"><Star size={10} fill="currentColor" /> {anime.score}%</span>}
              </div>

              <h1 className="display mt-3 text-[clamp(2.1rem,5.4vw,4.6rem)] leading-[0.92]">
                {anime.title_english || anime.title}
              </h1>
              {(anime.title_english && anime.title !== anime.title_english) || anime.title_native ? (
                <p className="mt-2 text-[0.78rem] text-[#8b8b9e]">
                  {[anime.title, anime.title_native].filter(Boolean).join(" · ")}
                </p>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[0.72rem] text-[#b9b9c9]">
                {anime.studio && <span><Film size={11} className="mr-1 inline" />{anime.studio}</span>}
                {anime.episodes ? <span><Tv size={11} className="mr-1 inline" />{anime.episodes} episodes</span> : null}
                {anime.duration ? <span><Clock size={11} className="mr-1 inline" />{anime.duration} min</span> : null}
                {detail?.nextEpisode && (
                  <span className="text-[color:var(--t-accent-2)]">
                    Episode {detail.nextEpisode.episode} on{" "}
                    {new Date(detail.nextEpisode.airingAt * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                  </span>
                )}
              </div>

              <div className="mt-4">
                <ShareRow path={`/anime/${id}`} title={anime.title_english || anime.title} compact />
              </div>

              <div className="mt-5">
                <AnimeActions
                  animeId={anime.id}
                  signedIn={Boolean(user)}
                  initialStatus={watchlist?.status ?? null}
                  initialScore={watchlist?.score ?? null}
                  initialFavourite={favourite}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          <section>
            <p className="eyebrow">Synopsis</p>
            <div className="mt-2 space-y-3 text-[0.86rem] leading-relaxed text-[#c4c4d2]">
              {description.split(/\n+/).filter(Boolean).slice(0, 8).map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {anime.genres.map((genre) => (
                <Link key={genre} href={`/anime?genre=${encodeURIComponent(genre)}`} className="chip hover:border-white/30">
                  {genre}
                </Link>
              ))}
            </div>
            {stale && (
              <p className="mt-3 text-[0.68rem] text-[#fbbf24]">
                AniList could not be reached just now. This page is showing the last cached detail data and the local catalogue.
              </p>
            )}
          </section>

          {detail && detail.characters.length > 0 && (
            <section className="mt-9">
              <div className="section-head">
                <h2>Characters & cast</h2>
                <span className="text-[0.68rem] text-[#61627a]">Japanese voice actors · AniList</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                {detail.characters.map((character) => (
                  <div key={character.id} className="panel flex items-center gap-2.5 p-2">
                    {character.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <Image src={character.image} alt="" width={96} height={80} sizes="48px" className="h-12 w-10 rounded-md object-cover" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-[0.75rem]">{character.name}</p>
                      <p className="truncate text-[0.6rem] text-[#71728a]">{character.role.toLowerCase()}</p>
                      {character.voiceActor && (
                        <p className="mt-0.5 truncate text-[0.6rem] text-[color:var(--t-accent-2)]">{character.voiceActor}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {detail?.related && detail.related.length > 0 && (
            <section className="mt-9">
              <div className="section-head"><h2>Related</h2></div>
              <div className="scroll-row">
                {detail.related.map((item) => (
                  <Link key={`${item.id}-${item.relation}`} href={`/anime/${item.id}`} className="media-card">
                    <div className="poster">
                      {item.cover && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <Image src={item.cover} alt={item.title} width={300} height={450} sizes="(max-width: 640px) 30vw, 150px" />
                      )}
                    </div>
                    <div className="title">{item.title}</div>
                    <div className="sub">{item.relation.replaceAll("_", " ").toLowerCase()} · {item.format?.replaceAll("_", " ")}</div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {detail?.mangaSources && detail.mangaSources.length > 0 && (
            <section className="mt-9" data-testid="continue-story">
              <div className="section-head">
                <h2>Continue the story</h2>
                <span className="text-[0.68rem] text-[#61627a]">Manga relations · AniList</span>
              </div>
              <p className="mb-3 text-[0.7rem] leading-relaxed text-[#8b8b9e]">
                These manga are linked to this anime in AniList. Miraveil does not guess which chapter matches an episode.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {detail.mangaSources.map((item) => (
                  <Link key={`${item.id}-${item.relation}`} href={`/manga/${item.id}`} className="panel flex min-w-0 items-center gap-3 p-2.5 hover:border-white/20">
                    {item.cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.cover} alt="" loading="lazy" className="h-16 w-11 shrink-0 rounded-md object-cover" />
                    ) : (
                      <span className="grid h-16 w-11 shrink-0 place-items-center rounded-md bg-white/[0.04]"><BookOpen size={14} /></span>
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-[0.8rem]">{item.title}</span>
                      <span className="mt-1 block text-[0.62rem] text-[#71728a]">{item.relation.replaceAll("_", " ").toLowerCase()} · open manga details</span>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {detail?.recommendations && detail.recommendations.length > 0 && (
            <section className="mt-9">
              <div className="section-head"><h2>Because you watched this</h2></div>
              <div className="scroll-row">
                {detail.recommendations.map((item) => (
                  <Link key={item.id} href={`/anime/${item.id}`} className="media-card">
                    <div className="poster">
                      {item.cover && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <Image src={item.cover} alt={item.title} width={300} height={450} sizes="(max-width: 640px) 30vw, 150px" />
                      )}
                    </div>
                    <div className="title">{item.title}</div>
                    <div className="sub">{item.format?.replaceAll("_", " ")}</div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="mt-9">
            <div className="section-head">
              <h2>Episodes & official streams</h2>
              <Link href={`/anime/${anime.id}/watch`} className="text-[0.72rem] text-[#8b8b9e] hover:text-white">
                Open player
              </Link>
            </div>
            <EpisodeList animeId={anime.id} episodes={episodes} progress={progress} />
          </section>
        </div>

        <aside className="space-y-4">
          <div className="panel p-4">
            <p className="eyebrow">Where to watch</p>
            {providers.length > 0 ? (
              <div className="mt-2 space-y-1.5">
                {providers.map((provider) => (
                  <a
                    key={provider.url}
                    href={provider.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-lg border border-white/[0.07] px-3 py-2 text-[0.76rem] hover:border-white/20"
                  >
                    {provider.site} <ExternalLink size={11} />
                  </a>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-[0.72rem] leading-relaxed text-[#8b8b9e]">
                No licensed streaming link is listed for this title. Miraveil will not invent one.
              </p>
            )}
            {detail?.siteUrl && (
              <a
                href={detail.siteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 flex items-center justify-between rounded-lg border border-white/[0.07] px-3 py-2 text-[0.72rem] text-[#a6a6b8] hover:border-white/20"
              >
                Full episode list on AniList <ExternalLink size={11} />
              </a>
            )}
            <div className="mt-3 border-t border-white/[0.07] pt-3">
              <p className="eyebrow">Downloads</p>
              <p className="mt-1.5 text-[0.7rem] leading-relaxed text-[#8b8b9e]">
                Episode downloads are not offered: Miraveil does not redistribute anime. Providers such as Crunchyroll offer
                offline viewing inside their own apps where their licence allows it.
              </p>
              <Link href="/downloads" className="mt-2 inline-flex text-[0.68rem] text-[color:var(--t-accent-2)] hover:underline">
                What you can download
              </Link>
            </div>
          </div>

          <div className="panel p-4">
            <p className="eyebrow">Audio & subtitles</p>
            <p className="mt-1.5 text-[0.72rem] leading-relaxed text-[#8b8b9e]">
              Audio tracks belong to the official provider. If a provider offers a genuine English dub, it is labelled there.
              Miraveil never relabels SUB as DUB.
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="chip">SUB</span>
              <span className="chip">DUB where provider lists it</span>
            </div>
          </div>

          {detail?.trailer && detail.trailer.site === "youtube" && (
            <a
              href={`https://www.youtube.com/watch?v=${detail.trailer.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="panel flex items-center justify-between p-4 text-[0.78rem] hover:border-white/20"
            >
              Watch the trailer <ExternalLink size={12} />
            </a>
          )}

          <div className="panel p-4">
            <p className="eyebrow flex items-center gap-1.5"><Users size={11} /> In your world</p>
            <div className="mt-2 space-y-1 text-[0.72rem] text-[#8b8b9e]">
              <p><span className="text-white">{user ? "Signed in" : "Guest"}</span> session</p>
              <p>Progress, score and list sync when you sign in.</p>
            </div>
            {user && (
              <Link href="/library" className="btn btn-sm mt-3 w-full">Open your library</Link>
            )}
          </div>
        </aside>
      </div>

      <CommentsGate kind="anime" titleId={animeId} signedIn={!!user} />

      <p className="mt-10 text-[0.63rem] text-[#4f5064]">
        Metadata, artwork and official streaming links from AniList and its providers. Miraveil does not host or proxy episodes.
      </p>
    </article>
  );
}
