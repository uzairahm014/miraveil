import Link from "next/link";
import { CalendarDays, Clock, Film, Play, ShieldCheck, Tv } from "lucide-react";
import type { Anime } from "@/lib/types";
import type { SeriesEpisode } from "@/lib/series-content";
import AnimeActions from "./AnimeActions";

export default function OriginalSeriesView({
  anime,
  episodes,
  signedIn,
  watchlist,
  favourite,
  progress,
  isOwner,
}: {
  anime: Anime;
  episodes: SeriesEpisode[];
  signedIn: boolean;
  watchlist: { status: string; score: number | null } | undefined;
  favourite: boolean;
  progress: Record<string, { position: number; duration: number }>;
  isOwner: boolean;
}) {
  const first = episodes.find((episode) => episode.sources.length > 0) ?? episodes[0] ?? null;
  const seasons = [...new Set(episodes.map((episode) => episode.seasonNumber))];
  return (
    <article className="pb-12" data-testid="original-series-page">
      <section className="relative -mx-[clamp(1rem,3vw,2.5rem)] overflow-hidden border-b border-white/[0.06]">
        <div className="absolute inset-0">
          {anime.cover && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={anime.cover} alt="" className="h-full w-full object-cover object-[center_25%] opacity-40 blur-sm" />
          )}
          <div className="absolute inset-0 bg-[linear-gradient(90deg,#05050a_2%,rgba(5,5,10,0.82)_38%,rgba(5,5,10,0.4)),linear-gradient(0deg,#05050a,transparent_60%)]" />
        </div>
        <div className="relative mx-auto max-w-[1560px] px-[clamp(1rem,3vw,2.5rem)] pb-8 pt-6">
          <Link href="/anime" className="inline-flex items-center gap-1.5 text-[0.72rem] text-[#a6a6b8] hover:text-white">
            Anime catalogue
          </Link>
          <div className="mt-6 grid gap-6 sm:grid-cols-[180px_1fr] lg:grid-cols-[220px_1fr] lg:items-end">
            <div className="poster w-[150px] shadow-[0_30px_70px_rgba(0,0,0,0.55)] sm:w-full">
              {anime.cover && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={anime.cover} alt={anime.title} />
              )}
            </div>
            <div className="max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="chip chip-accent"><ShieldCheck size={10} /> Miraveil original</span>
                {anime.status && <span className="chip">{anime.status.replaceAll("_", " ").toLowerCase()}</span>}
                {anime.year && <span className="chip"><CalendarDays size={10} /> {anime.year}</span>}
                {!anime.published && isOwner && <span className="chip text-[#fbbf24]">Draft preview</span>}
              </div>
              <h1 className="display mt-3 text-[clamp(2.1rem,5.4vw,4.6rem)] leading-[0.92]">{anime.title_english || anime.title}</h1>
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[0.72rem] text-[#b9b9c9]">
                <span><Tv size={11} className="mr-1 inline" />{seasons.length} seasons · {episodes.length} episodes</span>
                {episodes[0]?.runtime ? <span><Clock size={11} className="mr-1 inline" />{episodes[0].runtime} min</span> : null}
                <span><Film size={11} className="mr-1 inline" />Uploaded or licensed source</span>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                {first ? (
                  <Link href={`/anime/${anime.id}/watch?ep=${first.number}&watchEpisode=${encodeURIComponent(first.id)}`} className="btn btn-primary">
                    <Play size={14} /> {first.sources.length ? `Watch season ${first.seasonNumber}, episode ${first.number}` : "Open episode"}
                  </Link>
                ) : (
                  <span className="btn btn-primary opacity-50">No episodes yet</span>
                )}
                <AnimeActions
                  animeId={anime.id}
                  signedIn={signedIn}
                  initialStatus={watchlist?.status ?? null}
                  initialScore={watchlist?.score ?? null}
                  initialFavourite={favourite}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <section>
            <p className="eyebrow">Synopsis</p>
            <div className="mt-2 space-y-3 text-[0.86rem] leading-relaxed text-[#c4c4d2]">
              {(anime.description || "No synopsis is available yet.").split(/\n+/).filter(Boolean).map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {anime.genres.map((genre) => <span key={genre} className="chip">{genre}</span>)}
            </div>
          </section>

          <section className="mt-9">
            <div className="section-head">
              <h2>Episodes</h2>
              <span className="text-[0.68rem] text-[#61627a]">{episodes.filter((episode) => episode.sources.length > 0).length} with a source</span>
            </div>
            {episodes.length === 0 ? (
              <div className="panel p-6 text-center text-[0.8rem] text-[#8b8b9e]">The owner has not added an episode yet.</div>
            ) : (
              <div className="space-y-6">
                {seasons.map((seasonNumber) => (
                  <section key={seasonNumber} aria-label={`Season ${seasonNumber}`}>
                    <div className="section-head mb-2">
                      <h3>Season {seasonNumber}</h3>
                      <span className="text-[0.68rem] text-[#61627a]">{episodes.filter((episode) => episode.seasonNumber === seasonNumber).length} episodes</span>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {episodes.filter((episode) => episode.seasonNumber === seasonNumber).map((episode) => {
                        const saved = progress[`${anime.id}:s${episode.seasonNumber}:e${episode.number}`] ?? progress[`${anime.id}:${episode.number}`];
                        return (
                          <Link
                            key={episode.id}
                            href={`/anime/${anime.id}/watch?ep=${episode.number}&watchEpisode=${encodeURIComponent(episode.id)}`}
                            className="panel flex items-center gap-3 p-3 hover:border-white/25"
                            data-testid="original-episode-link"
                          >
                            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/[0.05] text-[0.68rem] tabular-nums text-[#c9c9d8]">
                              {episode.number.toString().padStart(2, "0")}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[0.8rem]">{episode.title}</span>
                              <span className="mt-0.5 block text-[0.64rem] text-[#71728a]">
                                {episode.sources.length ? `${episode.sources.length} source${episode.sources.length > 1 ? "s" : ""} · ${episode.sources.map((source) => source.quality).join(" / ")}` : "No source yet"}
                                {saved ? ` · resume at ${Math.floor(saved.position / 60)}:${String(Math.floor(saved.position % 60)).padStart(2, "0")}` : ""}
                              </span>
                            </span>
                            <Play size={13} className={episode.sources.length ? "text-[color:var(--t-accent-2)]" : "text-[#4f5064]"} />
                          </Link>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-4">
          <div className="panel p-4">
            <p className="eyebrow">Rights</p>
            <p className="mt-2 text-[0.72rem] leading-relaxed text-[#8b8b9e]">
              This is a Miraveil original. The owner supplied every file or licensed stream. Miraveil does not scrape or
              copy streams from another site.
            </p>
          </div>
          <div className="panel p-4">
            <p className="eyebrow">Your place</p>
            <p className="mt-2 text-[0.72rem] text-[#8b8b9e]">
              {signedIn ? "Your playback position saves to your account." : "Sign in to save your place and watch published videos."}
            </p>
            {!signedIn && <Link href={`/login?next=/anime/${anime.id}`} className="btn btn-sm mt-3 w-full">Sign in</Link>}
          </div>
        </aside>
      </div>
    </article>
  );
}
