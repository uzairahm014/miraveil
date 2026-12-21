import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, ShieldCheck } from "lucide-react";
import { get, all } from "@/lib/db";
import { rowToAnime } from "@/lib/media";
import { animeFromAniList, fetchAniListDetail } from "@/lib/anilist";
import { getSessionUser } from "@/lib/auth";
import Player from "@/components/Player";
import ServerPlayer from "@/components/ServerPlayer";
import WatchTogether from "@/components/anime/WatchTogether";
import EpisodeList from "@/components/anime/EpisodeList";
import { seriesEpisodes } from "@/lib/series-content";
import ShareRow from "@/components/growth/ShareRow";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const animeId = Number(id);
  if (!Number.isInteger(animeId) || animeId <= 0) return { title: "Player" };
  const row = await get<{ title: string; title_english: string | null; origin: string | null; owner_id: string | null; published: number }>(
    "SELECT title, title_english, origin, owner_id, published FROM anime WHERE id = ?",
    animeId,
  );
  if (row?.origin === "admin" && Number(row.published) !== 1) {
    const user = await getSessionUser();
    if (!user || user.id !== row.owner_id) notFound();
  }
  if (row) return { title: `${row.title_english || row.title} — player` };
  const { detail } = await fetchAniListDetail(animeId);
  return { title: detail ? `${detail.title} — player` : "Player" };
}

export default async function WatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const partyIdValue = Array.isArray(sp.party) ? sp.party[0] : sp.party;
  const watchPartyId = typeof partyIdValue === "string" && /^[a-f0-9]{32}$/i.test(partyIdValue) ? partyIdValue : null;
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

  if (isOriginal) {
    const originalEpisodes = await seriesEpisodes(animeId, isOwner);
    const requestedOriginal = Number(Array.isArray(sp.ep) ? sp.ep[0] : sp.ep ?? originalEpisodes[0]?.number ?? 1);
    const requestedEpisodeIdValue = Array.isArray(sp.watchEpisode) ? sp.watchEpisode[0] : sp.watchEpisode;
    const selectedOriginal =
      (typeof requestedEpisodeIdValue === "string" ? originalEpisodes.find((episode) => episode.id === requestedEpisodeIdValue) : null) ??
      originalEpisodes.find((episode) => episode.number === requestedOriginal) ??
      originalEpisodes[0] ??
      null;
    const selectedOriginalIndex = selectedOriginal
      ? originalEpisodes.findIndex((episode) => episode.id === selectedOriginal.id)
      : -1;
    const nextOriginal = selectedOriginalIndex >= 0 ? originalEpisodes[selectedOriginalIndex + 1] ?? null : null;
    const previousOriginal = selectedOriginalIndex > 0 ? originalEpisodes[selectedOriginalIndex - 1] ?? null : null;
    const originalProgressRef = selectedOriginal
      ? `${animeId}:s${selectedOriginal.seasonNumber}:e${selectedOriginal.number}`
      : null;
    const savedOriginal = user && selectedOriginal
      ? await get<{ position: number }>(
          `SELECT position FROM progress WHERE user_id = ? AND kind = 'episode' AND ref IN (?, ?)
           ORDER BY CASE WHEN ref = ? THEN 0 ELSE 1 END LIMIT 1`,
          user.id,
          originalProgressRef,
          `${animeId}:${selectedOriginal.number}`,
          originalProgressRef,
        )
      : undefined;
    const progressRows = user
      ? await all<{ ref: string; position: number; duration: number }>(
          "SELECT ref, position, duration FROM progress WHERE user_id = ? AND kind = 'episode' AND ref LIKE ?",
          user.id,
          `${animeId}:%`,
        )
      : [];
    const progress = Object.fromEntries(progressRows.map((item) => [item.ref, { position: item.position, duration: item.duration }]));

    return (
      <div className="pb-10" data-testid="original-watch-page">
        <div className="flex flex-wrap items-center justify-between gap-3 pt-5">
          <Link href={`/anime/${animeId}`} className="inline-flex items-center gap-1.5 text-[0.72rem] text-[#a6a6b8] hover:text-white">
            <ArrowLeft size={13} /> {anime.title_english || anime.title}
          </Link>
          <span className="chip"><ShieldCheck size={11} /> Miraveil original · owner-supplied source</span>
        </div>
        <div className="mt-3">
          <ShareRow path={`/anime/${animeId}`} title={anime.title_english || anime.title} compact />
        </div>
        <div className="mt-4 grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div>
            <ServerPlayer
              animeId={animeId}
              animeTitle={anime.title_english || anime.title}
              episodeNumber={selectedOriginal?.number ?? requestedOriginal}
              episodeRef={originalProgressRef ?? undefined}
              episodeTitle={selectedOriginal?.title ?? "No episode"}
              sources={selectedOriginal?.sources ?? []}
              resume={savedOriginal?.position ?? 0}
              signedIn={Boolean(user)}
              subtitleUrl={selectedOriginal?.subtitleUrl ?? null}
              dubAudioUrl={selectedOriginal?.dubAudioUrl ?? null}
              watchPartyId={watchPartyId}
              watchPartyEpisodeId={selectedOriginal?.id ?? null}
            />
            <WatchTogether episodeId={selectedOriginal?.id ?? null} partyId={watchPartyId} hasSource={Boolean(selectedOriginal?.sources.length)} />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {previousOriginal && (
                <Link href={`/anime/${animeId}/watch?ep=${previousOriginal.number}&watchEpisode=${encodeURIComponent(previousOriginal.id)}`} className="btn btn-sm">Previous episode</Link>
              )}
              {nextOriginal && (
                <Link href={`/anime/${animeId}/watch?ep=${nextOriginal.number}&watchEpisode=${encodeURIComponent(nextOriginal.id)}`} className="btn btn-sm">Next episode</Link>
              )}
            </div>
            <div className="panel mt-4 p-4">
              <p className="text-[0.82rem] font-medium">{selectedOriginal ? `Season ${selectedOriginal.seasonNumber} · Episode ${selectedOriginal.number} · ${selectedOriginal.title}` : "No episodes yet"}</p>
              <p className="mt-1 whitespace-pre-line text-[0.72rem] leading-relaxed text-[#8b8b9e]">
                {selectedOriginal?.description || "No episode description."}
              </p>
              {!selectedOriginal?.sources.length && (
                <p className="mt-2 text-[0.68rem] text-[#fbbf24]" data-testid="no-source-copy">
                  This episode has no uploaded file or external stream URL. The owner can add one in the content admin.
                </p>
              )}
            </div>
          </div>
          <aside className="panel p-4">
            <div className="flex items-center justify-between">
              <p className="eyebrow">Episodes</p>
              <span className="text-[0.62rem] text-[#61627a]">{originalEpisodes.length} released</span>
            </div>
            <div className="mt-3 space-y-4">
              {[...new Set(originalEpisodes.map((episode) => episode.seasonNumber))].map((seasonNumber) => (
                <section key={seasonNumber} aria-label={`Season ${seasonNumber}`}>
                  <p className="mb-1.5 px-1 text-[0.62rem] uppercase tracking-[0.14em] text-[#71728a]">Season {seasonNumber}</p>
                  <div className="space-y-1.5">
                    {originalEpisodes.filter((episode) => episode.seasonNumber === seasonNumber).map((episode) => (
                      <Link
                        key={episode.id}
                        href={`/anime/${animeId}/watch?ep=${episode.number}&watchEpisode=${encodeURIComponent(episode.id)}`}
                        aria-current={episode.id === selectedOriginal?.id ? "page" : undefined}
                        className={`flex items-center justify-between rounded-lg border px-3 py-2 text-[0.72rem] ${episode.id === selectedOriginal?.id ? "border-white/25 bg-white/[0.05]" : "border-white/[0.07]"}`}
                      >
                        <span className="min-w-0 truncate">EP {episode.number} · {episode.title}</span>
                        <span className="ml-2 shrink-0 text-[0.6rem] text-[#61627a]">{episode.sources.length ? episode.sources[0].quality : "No source"}</span>
                      </Link>
                    ))}
                  </div>
                </section>
              ))}
              {originalEpisodes.length === 0 && <p className="text-[0.72rem] text-[#71728a]">The owner has not published an episode yet.</p>}
            </div>
          </aside>
        </div>
      </div>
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

  const requested = Number(Array.isArray(sp.ep) ? sp.ep[0] : sp.ep ?? 1);
  const index = Number.isFinite(requested) ? Math.max(1, Math.floor(requested)) : 1;
  const selected = episodes.find((episode) => episode.index === index) ?? null;
  const next = episodes.find((episode) => episode.index === index + 1) ?? null;
  const ref = `${animeId}:${index}`;
  const saved = user
    ? await get<{ position: number }>(
        "SELECT position FROM progress WHERE user_id = ? AND kind = 'episode' AND ref = ?",
        user.id,
        ref,
      )
    : undefined;

  const progressRows = user
    ? await all<{ ref: string; position: number; duration: number }>(
        "SELECT ref, position, duration FROM progress WHERE user_id = ? AND kind = 'episode' AND ref LIKE ?",
        user.id,
        `${animeId}:%`,
      )
    : [];
  const progress = Object.fromEntries(progressRows.map((item) => [item.ref, { position: item.position, duration: item.duration }]));

  const providers = detail?.externalLinks.filter((link) => link.type === "STREAMING") ?? [];

  return (
    <div className="pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3 pt-5">
        <Link href={`/anime/${animeId}`} className="inline-flex items-center gap-1.5 text-[0.72rem] text-[#a6a6b8] hover:text-white">
          <ArrowLeft size={13} /> {anime.title_english || anime.title}
        </Link>
        <span className="chip"><ShieldCheck size={11} /> Official links only · no rehosting</span>
      </div>
      <div className="mt-3">
        <ShareRow path={`/anime/${animeId}`} title={anime.title_english || anime.title} compact />
      </div>

      <div className="mt-4 grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          <Player
            animeId={animeId}
            animeTitle={anime.title_english || anime.title}
            episodeIndex={index}
            episodeTitle={selected?.title ?? "Your own copy"}
            resume={saved?.position ?? 0}
            nextHref={next ? `/anime/${animeId}/watch?ep=${next.index}` : null}
            officialUrl={selected?.url ?? null}
            officialSite={selected?.site ?? null}
            signedIn={Boolean(user)}
            providers={providers.map((provider) => ({ site: provider.site, url: provider.url }))}
          />

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {episodes.length > 1 && (
              <div className="flex gap-2">
                {index > 1 && (
                  <Link href={`/anime/${animeId}/watch?ep=${index - 1}`} className="btn btn-sm">Previous episode</Link>
                )}
                {next && <Link href={`/anime/${animeId}/watch?ep=${next.index}`} className="btn btn-sm">Next episode</Link>}
              </div>
            )}
            {selected?.url && (
              <a href={selected.url} target="_blank" rel="noopener noreferrer" className="btn btn-sm ml-auto">
                <ExternalLink size={12} /> Watch on {selected.site}
              </a>
            )}
          </div>

          <div className="mt-4 panel p-4">
            <p className="text-[0.82rem] font-medium">{anime.title_english || anime.title}</p>
            <p className="mt-1 text-[0.72rem] leading-relaxed text-[#8b8b9e]">
              {selected
                ? `${selected.title} · ${selected.site}. Miraveil shows the official link. The in-page player is for files and streams you have the rights to use.`
                : "No licensed episode entry was found. Use the provider links or load a copy you own."}
            </p>
            {stale && <p className="mt-2 text-[0.66rem] text-[#fbbf24]">AniList is unreachable. The episode list may be from cache.</p>}
          </div>
        </div>

        <aside className="space-y-3">
          <div className="panel p-4">
            <div className="flex items-center justify-between">
              <p className="eyebrow">Episodes</p>
              <span className="text-[0.62rem] text-[#61627a]">{episodes.length} official entries</span>
            </div>
            <div className="mt-3">
              <EpisodeList animeId={animeId} episodes={episodes} progress={progress} compact />
            </div>
          </div>

          {providers.length > 0 && (
            <div className="panel p-4">
              <p className="eyebrow">Licensed providers</p>
              <div className="mt-2 space-y-1.5">
                {providers.map((provider) => (
                  <a
                    key={provider.url}
                    href={provider.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-lg border border-white/[0.07] px-3 py-2 text-[0.74rem] hover:border-white/20"
                  >
                    {provider.site} <ExternalLink size={11} />
                  </a>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
