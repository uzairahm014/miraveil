"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AnimeSearch,
  Empty,
  ErrorText,
  Field,
  LabShell,
  Loading,
  Notice,
  SectionTitle,
  downloadJson,
  fmtClock,
  localId,
  useTable,
  type AnimeLite,
} from "./common";

/* ================================================================== */
/* 1. Universe Explorer                                                */
/* ================================================================== */

type UniverseDetail = {
  id: number;
  title: string;
  romaji: string;
  english: string | null;
  cover: string | null;
  description: string | null;
  genres: string[];
  score: number | null;
  popularity: number | null;
  year: number | null;
  season: string | null;
  status: string | null;
  format: string | null;
  episodes: number | null;
  duration: number | null;
  studios: string[];
};

type RelationItem = {
  id: number;
  title: string;
  cover: string | null;
  format: string | null;
  relation: string;
  status: string | null;
};

type SimilarItem = {
  id: number;
  title: string;
  romaji: string | null;
  cover: string | null;
  year: number | null;
  format: string | null;
  genres: string[];
  score: number | null;
  popularity: number | null;
  studio: string | null;
};

type RelatedPayload = {
  ok: true;
  basis: { id: number; title: string; genres: string[]; studio: string | null; year: number | null };
  relations: RelationItem[];
  similar: SimilarItem[];
  recommendations: { id: number; title: string; cover: string | null; format: string | null }[];
};

type UniverseBoard = {
  animeId: number;
  title: string;
  cover: string | null;
  genres: string[];
  studio: string | null;
  year: number | null;
  relations: RelationItem[];
  similar: SimilarItem[];
  savedAt: string;
};

async function jsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !data) throw new Error(data?.error || `Request failed (${res.status}).`);
  return data;
}

function UniverseExplorer() {
  const table = useTable<UniverseBoard>("universe-explorer");
  const [selected, setSelected] = useState<AnimeLite | null>(null);
  const [detail, setDetail] = useState<UniverseDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [board, setBoard] = useState<RelatedPayload | null>(null);
  const [boardBusy, setBoardBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveBusy, setSaveBusy] = useState(false);

  const pick = async (anime: AnimeLite) => {
    setSelected(anime);
    setBoard(null);
    setNotice(null);
    setError(null);
    setDetail(null);
    setDetailLoading(true);
    try {
      const data = await jsonOrThrow<{ detail: UniverseDetail }>(
        await fetch(`/api/labs/anime?id=${anime.id}`, { cache: "no-store" }),
      );
      setDetail(data.detail);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load details.");
    } finally {
      setDetailLoading(false);
    }
  };

  const build = async () => {
    if (!selected) return;
    setBoardBusy(true);
    setError(null);
    setNotice(null);
    try {
      const data = await jsonOrThrow<RelatedPayload>(
        await fetch(`/api/labs/anime?related=${selected.id}`, { cache: "no-store" }),
      );
      setBoard(data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not build the board.");
    } finally {
      setBoardBusy(false);
    }
  };

  const save = async () => {
    if (!board) return;
    setSaveBusy(true);
    setError(null);
    setNotice(null);
    try {
      const record: UniverseBoard = {
        animeId: board.basis.id,
        title: board.basis.title,
        cover: detail?.cover ?? null,
        genres: board.basis.genres,
        studio: board.basis.studio,
        year: board.basis.year,
        relations: board.relations,
        similar: board.similar,
        savedAt: new Date().toISOString(),
      };
      await table.put(`board-${record.animeId}`, record);
      setNotice(`Board saved for ${record.title}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the board.");
    } finally {
      setSaveBusy(false);
    }
  };

  const openSaved = async (saved: UniverseBoard) => {
    setNotice(null);
    setError(null);
    setSelected({ id: saved.animeId, title: saved.title, cover: saved.cover });
    setBoard({
      ok: true,
      basis: { id: saved.animeId, title: saved.title, genres: saved.genres, studio: saved.studio, year: saved.year },
      relations: saved.relations,
      similar: saved.similar,
      recommendations: [],
    });
    setDetail(null);
    setDetailLoading(true);
    try {
      const data = await jsonOrThrow<{ detail: UniverseDetail }>(
        await fetch(`/api/labs/anime?id=${saved.animeId}`, { cache: "no-store" }),
      );
      setDetail(data.detail);
    } catch {
      /* the saved board still shows without the detail card */
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
      <div className="space-y-5">
        <section className="panel p-5">
          <SectionTitle>Find a starting title</SectionTitle>
          <AnimeSearch idPrefix="universe" onPick={(anime) => void pick(anime)} placeholder="Search AniList, e.g. Attack on Titan" />
          <ErrorText error={error} testId="universe-error" />
          {detailLoading ? <div className="mt-3"><Loading label="Loading AniList details…" /></div> : null}
          {detail ? (
            <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4" data-testid="universe-detail">
              <h3 className="text-lg font-semibold text-white">{detail.title}</h3>
              <p className="mt-1 text-[0.7rem] text-[#8b8b9e]">
                {[detail.format, detail.year, detail.episodes ? `${detail.episodes} episodes` : null, detail.studios.join(", ")]
                  .filter(Boolean)
                  .join(" · ")}
                {detail.score ? ` · AniList score ${detail.score}%` : ""}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {detail.genres.map((genre) => (
                  <span key={genre} className="chip">{genre}</span>
                ))}
              </div>
              {detail.description ? (
                <p className="mt-3 line-clamp-4 text-[0.78rem] leading-relaxed text-[#b9b9ca]">{detail.description}</p>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="universe-build-btn"
                  className="btn btn-primary btn-sm"
                  onClick={() => void build()}
                  disabled={boardBusy}
                >
                  {boardBusy ? "Building…" : "Build universe board"}
                </button>
                <Link href={`/anime/${detail.id}`} className="btn btn-sm">Open anime page</Link>
              </div>
            </div>
          ) : !detailLoading && !selected ? (
            <div className="mt-4"><Empty>Pick a title to see its real AniList details and build a universe board.</Empty></div>
          ) : null}
        </section>

        {board ? (
          <section className="panel p-5" data-testid="universe-board">
            <SectionTitle
              right={
                <button type="button" data-testid="universe-save-btn" className="btn btn-primary btn-sm" onClick={() => void save()} disabled={saveBusy}>
                  {saveBusy ? "Saving…" : "Save board"}
                </button>
              }
            >
              Universe board · {board.basis.title}
            </SectionTitle>
            <p className="text-[0.72rem] leading-relaxed text-[#8b8b9e]">
              Built from AniList relations plus popular titles that share genres
              {board.basis.genres.length ? ` (${board.basis.genres.join(", ")})` : ""}
              {board.basis.studio ? ` · studio ${board.basis.studio}` : ""}
              {board.basis.year ? ` · ${board.basis.year}` : ""}.
            </p>
            <Notice text={notice} testId="universe-notice" />
            <h3 className="mt-4 text-[0.72rem] font-bold uppercase tracking-[0.14em] text-[#9a9ab0]">Direct relations</h3>
            {board.relations.length ? (
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {board.relations.map((rel) => (
                  <li key={`${rel.id}-${rel.relation}`} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                    <p className="text-[0.8rem] font-semibold text-white">{rel.title}</p>
                    <p className="text-[0.66rem] text-[#8b8b9e]">
                      {rel.relation}
                      {rel.format ? ` · ${rel.format}` : ""}
                      {rel.status ? ` · ${rel.status.replace(/_/g, " ").toLowerCase()}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-2"><Empty>AniList lists no direct relations for this title.</Empty></div>
            )}
            <h3 className="mt-5 text-[0.72rem] font-bold uppercase tracking-[0.14em] text-[#9a9ab0]">Same-genre neighbours</h3>
            {board.similar.length ? (
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {board.similar.map((item) => (
                  <li key={item.id} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                    <p className="text-[0.8rem] font-semibold text-white">{item.title}</p>
                    <p className="text-[0.66rem] text-[#8b8b9e]">
                      {[item.format, item.year, item.studio, item.score ? `${item.score}%` : null].filter(Boolean).join(" · ")}
                    </p>
                    <p className="mt-1 text-[0.64rem] text-[#71728a]">{item.genres.join(" · ")}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-2"><Empty>No same-genre neighbours came back from AniList.</Empty></div>
            )}
            {board.recommendations.length ? (
              <>
                <h3 className="mt-5 text-[0.72rem] font-bold uppercase tracking-[0.14em] text-[#9a9ab0]">AniList recommendations</h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {board.recommendations.map((rec) => (
                    <span key={rec.id} className="chip">{rec.title}</span>
                  ))}
                </div>
              </>
            ) : null}
          </section>
        ) : null}
      </div>

      <aside className="panel h-fit p-5">
        <SectionTitle>Saved boards</SectionTitle>
        <p className="text-[0.72rem] leading-relaxed text-[#8b8b9e]">Boards are stored on your Miraveil account.</p>
        <ErrorText error={table.error} />
        <div className="mt-3 space-y-2">
          {table.loading ? (
            <Loading />
          ) : table.items.length === 0 ? (
            <Empty>No saved boards yet. Build one, then press Save board.</Empty>
          ) : (
            table.items.map((item) => (
              <div key={item.key} className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2">
                <button
                  type="button"
                  data-testid="universe-saved-item"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => void openSaved(item.data)}
                >
                  <span className="block truncate text-[0.8rem] font-semibold text-white">{item.data.title}</span>
                  <span className="block text-[0.64rem] text-[#8b8b9e]">
                    {item.data.relations.length} relations · {item.data.similar.length} neighbours
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="universe-saved-delete"
                  className="btn btn-sm"
                  onClick={() => void table.del(item.key).catch((e: unknown) => setError(e instanceof Error ? e.message : "Delete failed."))}
                  aria-label={`Delete board for ${item.data.title}`}
                >
                  Delete
                </button>
              </div>
            ))
          )}
        </div>
        <p className="mt-4 text-[0.64rem] leading-relaxed text-[#71728a]">
          Title data comes from AniList. Miraveil is not affiliated with AniList.
        </p>
      </aside>
    </div>
  );
}

/* ================================================================== */
/* 5. Daily Briefing                                                   */
/* ================================================================== */

type BriefingWatch = { animeId: number; title: string; cover: string | null; status: string; score: number | null; updatedAt: string };
type BriefingProgress = { ref: string; label: string; percent: number; updatedAt: string };
type BriefingWorld = {
  world: string;
  name: string;
  shards: number;
  playtimeSec: number;
  updatedAt: string;
  missions: { label: string; target: number; progress: number; done: boolean }[];
  claimed: boolean;
};
type BriefingData = {
  ok: true;
  date: string;
  generatedAt: string;
  user: { handle: string; displayName: string };
  watchlist: BriefingWatch[];
  continueWatching: BriefingProgress[];
  updates: { version: string; title: string; date: string; summary: string }[];
  worlds: BriefingWorld[];
  unreadNotifications: number;
};

function DailyBriefing() {
  const [data, setData] = useState<BriefingData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/labs/briefing", { cache: "no-store" });
      const json = (await res.json().catch(() => null)) as (BriefingData & { error?: string }) | null;
      if (!res.ok || !json || !json.ok) throw new Error(json?.error || "Could not build your briefing.");
      setData(json);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not build your briefing.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="eyebrow">Your day</p>
          <p className="mt-1 text-lg font-semibold text-white">
            {data ? `Hello, ${data.user.displayName}` : "Building your briefing…"}
          </p>
          <p className="text-[0.72rem] text-[#8b8b9e]">
            {data ? `${data.date} · generated ${new Date(data.generatedAt).toLocaleTimeString()}` : "Reading your real account data"}
          </p>
        </div>
        <button type="button" data-testid="briefing-refresh" className="btn btn-sm" onClick={() => void load()} disabled={busy}>
          {busy ? "Refreshing…" : "Refresh briefing"}
        </button>
      </div>
      <ErrorText error={error} testId="briefing-error" />
      {!data && !error ? <div className="mt-5"><Loading label="Loading your briefing…" /></div> : null}
      {data ? (
        <>
          <p className="hidden" data-testid="briefing-generated">{data.generatedAt}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="chip chip-accent" data-testid="briefing-count-watchlist">{data.watchlist.length} on your watchlist</span>
            <span className="chip" data-testid="briefing-count-progress">{data.continueWatching.length} in progress</span>
            <span className="chip" data-testid="briefing-count-worlds">{data.worlds.length} Worlds saves</span>
            <span className="chip" data-testid="briefing-count-unread">{data.unreadNotifications} unread notifications</span>
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <section className="panel p-4" data-testid="briefing-watchlist">
              <SectionTitle right={<Link href="/anime" className="text-[0.68rem] font-bold text-cyan-300">Browse anime</Link>}>
                Watchlist
              </SectionTitle>
              {data.watchlist.length === 0 ? (
                <Empty>Nothing on your watchlist yet. Open an anime page and add it to your list.</Empty>
              ) : (
                <ul className="space-y-2">
                  {data.watchlist.map((item) => (
                    <li key={item.animeId}>
                      <Link href={`/anime/${item.animeId}`} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 transition hover:border-cyan-300/40">
                        <span className="min-w-0">
                          <span className="block truncate text-[0.8rem] font-semibold text-white">{item.title}</span>
                          <span className="block text-[0.64rem] uppercase tracking-[0.1em] text-[#8b8b9e]">{item.status.replace(/_/g, " ")}</span>
                        </span>
                        {item.score ? <span className="chip">{item.score}/100</span> : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="panel p-4" data-testid="briefing-progress">
              <SectionTitle right={<Link href="/library" className="text-[0.68rem] font-bold text-cyan-300">Library</Link>}>
                Continue watching
              </SectionTitle>
              {data.continueWatching.length === 0 ? (
                <Empty>No episode progress saved yet. Start an episode and your place appears here.</Empty>
              ) : (
                <ul className="space-y-2.5">
                  {data.continueWatching.map((item) => (
                    <li key={item.ref} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[0.8rem] font-semibold text-white">{item.label}</span>
                        <span className="text-[0.68rem] font-bold text-cyan-300">{item.percent}%</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div className="h-full rounded-full bg-gradient-to-r from-violet-400 to-cyan-300" style={{ width: `${Math.max(2, item.percent)}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="panel p-4" data-testid="briefing-worlds">
              <SectionTitle right={<Link href="/worlds" className="text-[0.68rem] font-bold text-cyan-300">Enter Worlds</Link>}>
                Miraveil Worlds today
              </SectionTitle>
              {data.worlds.length === 0 ? (
                <Empty>No Worlds save yet. Enter a district to start daily missions.</Empty>
              ) : (
                <div className="space-y-3">
                  {data.worlds.map((world) => (
                    <div key={world.world} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[0.82rem] font-semibold text-white">{world.name}</span>
                        <span className="text-[0.66rem] text-[#8b8b9e]">{world.shards}/6 collectibles</span>
                      </div>
                      {world.missions.length ? (
                        <ul className="mt-2 space-y-1">
                          {world.missions.map((mission) => (
                            <li key={mission.label} className="flex items-center justify-between gap-2 text-[0.72rem] text-[#b9b9ca]">
                              <span>{mission.label}</span>
                              <span className={mission.done ? "font-bold text-emerald-300" : "text-[#8b8b9e]"}>
                                {mission.progress}/{mission.target}{mission.done ? " ✓" : ""}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-1 text-[0.68rem] text-[#71728a]">No daily mission data for this district yet.</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="panel p-4" data-testid="briefing-updates">
              <SectionTitle right={<Link href="/updates" className="text-[0.68rem] font-bold text-cyan-300">All updates</Link>}>
                Latest platform updates
              </SectionTitle>
              <ul className="space-y-3">
                {data.updates.map((update) => (
                  <li key={update.version}>
                    <p className="text-[0.8rem] font-semibold text-white">
                      v{update.version} · {update.title}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[0.7rem] leading-relaxed text-[#8b8b9e]">{update.summary}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/worlds" className="btn btn-sm">Open Worlds</Link>
            <Link href="/editor" className="btn btn-sm">Open Editor</Link>
            <Link href="/party" className="btn btn-sm">Open Watch Party</Link>
            <Link href="/apps" className="btn btn-sm">All apps</Link>
          </div>
        </>
      ) : null}
    </div>
  );
}

/* ================================================================== */
/* 6. Watch Companion                                                  */
/* ================================================================== */

type WatchNote = { id: string; at: number; text: string };
type WatchSession = {
  animeId: number;
  title: string;
  cover: string | null;
  episode: number;
  seconds: number;
  notes: WatchNote[];
  watched: boolean;
  savedAt: string;
};

function WatchCompanion() {
  const table = useTable<WatchSession>("watch-companion");
  const [selected, setSelected] = useState<AnimeLite | null>(null);
  const [episode, setEpisode] = useState("1");
  const [running, setRunning] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [notes, setNotes] = useState<WatchNote[]>([]);
  const [noteText, setNoteText] = useState("");
  const [watched, setWatched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [running]);

  const addNote = () => {
    const text = noteText.trim();
    if (!text) return;
    setNotes((prev) => [...prev, { id: localId("note"), at: seconds, text: text.slice(0, 240) }]);
    setNoteText("");
  };

  const save = async () => {
    if (!selected) {
      setError("Pick an anime first.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const ep = Math.max(1, Math.floor(Number(episode) || 1));
      const record: WatchSession = {
        animeId: selected.id,
        title: selected.title,
        cover: selected.cover ?? null,
        episode: ep,
        seconds,
        notes,
        watched,
        savedAt: new Date().toISOString(),
      };
      await table.put(`session-${localId("s")}`, record);
      setNotice(`Session saved: ${record.title} episode ${record.episode}, ${fmtClock(record.seconds)} timed.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the session.");
    } finally {
      setBusy(false);
    }
  };

  const openSession = (session: WatchSession) => {
    setSelected({ id: session.animeId, title: session.title, cover: session.cover });
    setEpisode(String(session.episode));
    setRunning(false);
    setSeconds(session.seconds);
    setNotes(session.notes);
    setWatched(session.watched);
    setNotice(`Opened saved session for ${session.title}.`);
    setError(null);
  };

  const epNumber = Math.max(1, Math.floor(Number(episode) || 1));

  return (
    <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="space-y-5">
        <section className="panel p-5">
          <SectionTitle>1 · Pick what you are watching</SectionTitle>
          <AnimeSearch idPrefix="watch" onPick={(anime) => { setSelected(anime); setNotice(null); setError(null); }} placeholder="Search AniList for the anime" />
          {selected ? (
            <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3" data-testid="watch-selected">
              <p className="text-[0.86rem] font-semibold text-white">{selected.title}</p>
              <p className="text-[0.68rem] text-[#8b8b9e]">{[selected.format, selected.year].filter(Boolean).join(" · ") || "Anime"}</p>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <Field label="Episode">
                  <input
                    data-testid="watch-episode"
                    className="input w-24 px-2.5 py-2"
                    type="number"
                    min={1}
                    value={episode}
                    onChange={(event) => setEpisode(event.target.value)}
                  />
                </Field>
                <Link data-testid="watch-link" href={`/anime/${selected.id}/watch?ep=${epNumber}`} className="btn btn-sm">
                  Open watch page
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-3"><Empty>Search and pick a title to start a watch session.</Empty></div>
          )}
        </section>

        <section className="panel p-5">
          <SectionTitle>2 · Session timer</SectionTitle>
          <p data-testid="watch-timer" className="font-mono text-3xl font-bold text-white">
            {fmtClock(seconds)} <span className="text-[0.66rem] font-semibold uppercase tracking-[0.14em] text-[#8b8b9e]">{running ? "running" : "paused"}</span>
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" data-testid="watch-start-btn" className="btn btn-primary btn-sm" onClick={() => setRunning(true)} disabled={running}>
              Start timer
            </button>
            <button type="button" data-testid="watch-pause-btn" className="btn btn-sm" onClick={() => setRunning(false)} disabled={!running}>
              Pause
            </button>
            <button
              type="button"
              data-testid="watch-reset-btn"
              className="btn btn-sm"
              onClick={() => {
                setRunning(false);
                setSeconds(0);
              }}
            >
              Reset
            </button>
            <label className="flex items-center gap-2 text-[0.76rem] text-[#b9b9ca]">
              <input type="checkbox" data-testid="watch-watched-check" checked={watched} onChange={(event) => setWatched(event.target.checked)} />
              Episode watched
            </label>
          </div>
          <h3 className="mt-5 text-[0.72rem] font-bold uppercase tracking-[0.14em] text-[#9a9ab0]">Timestamped notes</h3>
          <div className="mt-2 flex gap-2">
            <input
              data-testid="watch-note-input"
              className="input flex-1 px-3 py-2"
              value={noteText}
              onChange={(event) => setNoteText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") addNote();
              }}
              placeholder="Note for this moment (spoiler-safe)"
            />
            <button type="button" data-testid="watch-add-note-btn" className="btn btn-sm" onClick={addNote}>
              Add note
            </button>
          </div>
          <ul className="mt-3 space-y-2" data-testid="watch-notes">
            {notes.length === 0 ? (
              <li><Empty>No notes yet. Notes get the timer stamp when you add them.</Empty></li>
            ) : (
              notes.map((note) => (
                <li key={note.id} data-testid="watch-note-item" className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                  <span className="font-mono text-[0.7rem] font-bold text-cyan-300">{fmtClock(note.at)}</span>
                  <span className="min-w-0 flex-1 text-[0.78rem] text-[#d6d6e4]">{note.text}</span>
                  <button type="button" className="text-[0.66rem] text-[#8b8b9e] hover:text-white" onClick={() => setNotes((prev) => prev.filter((n) => n.id !== note.id))}>
                    Remove
                  </button>
                </li>
              ))
            )}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" data-testid="watch-save-btn" className="btn btn-primary btn-sm" onClick={() => void save()} disabled={busy || !selected}>
              {busy ? "Saving…" : "Save session"}
            </button>
            <ErrorText error={error} testId="watch-error" />
          </div>
          <Notice text={notice} testId="watch-notice" />
        </section>
      </div>

      <aside className="panel h-fit p-5">
        <SectionTitle>Saved sessions</SectionTitle>
        <p className="text-[0.72rem] leading-relaxed text-[#8b8b9e]">Each session keeps the title, episode, time timed and notes. Stored on your account.</p>
        <ErrorText error={table.error} />
        <div className="mt-3 space-y-2">
          {table.loading ? (
            <Loading />
          ) : table.items.length === 0 ? (
            <Empty>No saved sessions yet.</Empty>
          ) : (
            table.items.map((item) => (
              <div key={item.key} className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <button type="button" data-testid="watch-session-item" className="min-w-0 flex-1 text-left" onClick={() => openSession(item.data)}>
                  <span className="block truncate text-[0.8rem] font-semibold text-white">
                    {item.data.title} · EP {item.data.episode}
                  </span>
                  <span className="block text-[0.64rem] text-[#8b8b9e]">
                    {fmtClock(item.data.seconds)} timed · {item.data.notes.length} note{item.data.notes.length === 1 ? "" : "s"}
                    {item.data.watched ? " · watched" : ""}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="watch-session-delete"
                  className="btn btn-sm"
                  onClick={() => void table.del(item.key).catch((e: unknown) => setError(e instanceof Error ? e.message : "Delete failed."))}
                  aria-label={`Delete session for ${item.data.title}`}
                >
                  Delete
                </button>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}

/* ================================================================== */
/* 7. Timeline & Lore Engine                                           */
/* ================================================================== */

type TimelineEvent = { id: string; when: string; title: string; desc: string };
type LoreEntry = { id: string; category: string; name: string; desc: string };
type TimelineProject = { title: string; description: string; events: TimelineEvent[]; lore: LoreEntry[] };

const LORE_CATEGORIES = ["Term", "Place", "Faction", "Person", "Item", "Event"];

function TimelineLore() {
  const table = useTable<TimelineProject>("timeline-lore");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [draft, setDraft] = useState<TimelineProject | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [eventWhen, setEventWhen] = useState("");
  const [eventTitle, setEventTitle] = useState("");
  const [eventDesc, setEventDesc] = useState("");
  const [loreCategory, setLoreCategory] = useState(LORE_CATEGORIES[0]);
  const [loreName, setLoreName] = useState("");
  const [loreDesc, setLoreDesc] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const openProject = (key: string, project: TimelineProject) => {
    setSelectedKey(key);
    setDraft({
      title: project.title,
      description: project.description || "",
      events: Array.isArray(project.events) ? project.events.map((e) => ({ ...e })) : [],
      lore: Array.isArray(project.lore) ? project.lore.map((l) => ({ ...l })) : [],
    });
    setNotice(null);
    setError(null);
  };

  const createProject = async () => {
    const title = newTitle.trim();
    if (!title) {
      setError("Give the timeline a title first.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const key = `project-${localId("tl")}`;
      const project: TimelineProject = { title: title.slice(0, 80), description: newDesc.trim().slice(0, 300), events: [], lore: [] };
      await table.put(key, project);
      setSelectedKey(key);
      setDraft(project);
      setNewTitle("");
      setNewDesc("");
      setNotice(`Project "${project.title}" created. Add events and lore below.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create the project.");
    } finally {
      setBusy(false);
    }
  };

  const addEvent = () => {
    if (!draft) return;
    const title = eventTitle.trim();
    if (!title) {
      setError("Give the event a title.");
      return;
    }
    setError(null);
    setDraft({
      ...draft,
      events: [...draft.events, { id: localId("ev"), when: eventWhen.trim().slice(0, 40) || "Undated", title: title.slice(0, 80), desc: eventDesc.trim().slice(0, 300) }],
    });
    setEventWhen("");
    setEventTitle("");
    setEventDesc("");
  };

  const moveEvent = (index: number, delta: number) => {
    if (!draft) return;
    const next = [...draft.events];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setDraft({ ...draft, events: next });
  };

  const addLore = () => {
    if (!draft) return;
    const name = loreName.trim();
    if (!name) {
      setError("Give the lore entry a name.");
      return;
    }
    setError(null);
    setDraft({
      ...draft,
      lore: [...draft.lore, { id: localId("lo"), category: loreCategory, name: name.slice(0, 80), desc: loreDesc.trim().slice(0, 300) }],
    });
    setLoreName("");
    setLoreDesc("");
  };

  const saveProject = async () => {
    if (!selectedKey || !draft) return;
    const title = draft.title.trim();
    if (!title) {
      setError("The project needs a title.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await table.put(selectedKey, draft);
      setNotice(`Saved "${title}" · ${draft.events.length} events, ${draft.lore.length} lore entries.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the project.");
    } finally {
      setBusy(false);
    }
  };

  const removeProject = async (key: string) => {
    setError(null);
    try {
      await table.del(key);
      if (selectedKey === key) {
        setSelectedKey(null);
        setDraft(null);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete the project.");
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[0.72fr_1.28fr]">
      <aside className="space-y-4">
        <section className="panel p-4">
          <SectionTitle>New timeline project</SectionTitle>
          <div className="space-y-3">
            <Field label="Title">
              <input data-testid="tl-title" className="input px-3 py-2" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="e.g. Eldia timeline" />
            </Field>
            <Field label="Description">
              <input data-testid="tl-desc" className="input px-3 py-2" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="What this timeline covers" />
            </Field>
            <button type="button" data-testid="tl-create-btn" className="btn btn-primary btn-sm" onClick={() => void createProject()} disabled={busy}>
              {busy ? "Working…" : "Create project"}
            </button>
          </div>
        </section>
        <section className="panel p-4">
          <SectionTitle>Your projects</SectionTitle>
          <ErrorText error={table.error} />
          <div className="space-y-2">
            {table.loading ? (
              <Loading />
            ) : table.items.length === 0 ? (
              <Empty>No timeline projects yet.</Empty>
            ) : (
              table.items.map((item) => (
                <div key={item.key} className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2">
                  <button type="button" data-testid="tl-project-item" className="min-w-0 flex-1 text-left" onClick={() => openProject(item.key, item.data)}>
                    <span className="block truncate text-[0.8rem] font-semibold text-white">{item.data.title}</span>
                    <span className="block text-[0.64rem] text-[#8b8b9e]">
                      {item.data.events?.length ?? 0} events · {item.data.lore?.length ?? 0} lore
                    </span>
                  </button>
                  <button type="button" data-testid="tl-project-delete" className="btn btn-sm" onClick={() => void removeProject(item.key)}>
                    Delete
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </aside>

      <div>
        <ErrorText error={error} testId="tl-error" />
        <Notice text={notice} testId="tl-notice" />
        {!draft || !selectedKey ? (
          <div className="panel mt-3 p-6">
            <Empty>Create a project or pick one on the left. Then add ordered events and lore entries, save it, and export it as JSON.</Empty>
          </div>
        ) : (
          <div className="space-y-4">
            <section className="panel p-5">
              <SectionTitle
                right={
                  <span className="flex flex-wrap gap-2">
                    <button type="button" data-testid="tl-export-btn" className="btn btn-sm" onClick={() => downloadJson(`${draft.title || "timeline"}.json`, draft)}>
                      Export JSON
                    </button>
                    <button type="button" data-testid="tl-save-btn" className="btn btn-primary btn-sm" onClick={() => void saveProject()} disabled={busy}>
                      {busy ? "Saving…" : "Save project"}
                    </button>
                  </span>
                }
              >
                {draft.title}
              </SectionTitle>
              {draft.description ? <p className="text-[0.78rem] text-[#9a9ab0]">{draft.description}</p> : null}

              <h3 className="mt-4 text-[0.72rem] font-bold uppercase tracking-[0.14em] text-[#9a9ab0]">Timeline events</h3>
              <div className="mt-2 grid gap-2 sm:grid-cols-[0.5fr_1fr]">
                <input data-testid="tl-event-date" className="input px-3 py-2" value={eventWhen} onChange={(e) => setEventWhen(e.target.value)} placeholder="Era or date" />
                <input data-testid="tl-event-title" className="input px-3 py-2" value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} placeholder="Event title" />
              </div>
              <div className="mt-2 flex gap-2">
                <input data-testid="tl-event-desc" className="input flex-1 px-3 py-2" value={eventDesc} onChange={(e) => setEventDesc(e.target.value)} placeholder="What happened (optional)" />
                <button type="button" data-testid="tl-add-event-btn" className="btn btn-sm" onClick={addEvent}>
                  Add event
                </button>
              </div>
              <ol className="mt-3 space-y-2">
                {draft.events.length === 0 ? (
                  <li><Empty>No events yet. Events keep the order you give them.</Empty></li>
                ) : (
                  draft.events.map((event, index) => (
                    <li key={event.id} data-testid="tl-event-item" className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                      <span className="mt-0.5 font-mono text-[0.66rem] font-bold text-cyan-300">{index + 1}</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[0.8rem] font-semibold text-white">
                          <span className="mr-2 text-cyan-200">{event.when}</span>
                          {event.title}
                        </p>
                        {event.desc ? <p className="mt-0.5 text-[0.72rem] leading-relaxed text-[#9a9ab0]">{event.desc}</p> : null}
                      </div>
                      <div className="flex flex-none gap-1">
                        <button type="button" data-testid={`tl-event-up-${index}`} className="btn btn-sm px-2" onClick={() => moveEvent(index, -1)} disabled={index === 0} aria-label="Move event up">↑</button>
                        <button type="button" data-testid={`tl-event-down-${index}`} className="btn btn-sm px-2" onClick={() => moveEvent(index, 1)} disabled={index === draft.events.length - 1} aria-label="Move event down">↓</button>
                        <button type="button" className="btn btn-sm px-2" onClick={() => setDraft({ ...draft, events: draft.events.filter((e) => e.id !== event.id) })} aria-label="Remove event">×</button>
                      </div>
                    </li>
                  ))
                )}
              </ol>
            </section>

            <section className="panel p-5">
              <h3 className="text-[0.72rem] font-bold uppercase tracking-[0.14em] text-[#9a9ab0]">Lore entries</h3>
              <div className="mt-2 grid gap-2 sm:grid-cols-[0.7fr_1fr]">
                <select data-testid="tl-lore-category" className="input px-3 py-2" value={loreCategory} onChange={(e) => setLoreCategory(e.target.value)} aria-label="Lore category">
                  {LORE_CATEGORIES.map((category) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </select>
                <input data-testid="tl-lore-name" className="input px-3 py-2" value={loreName} onChange={(e) => setLoreName(e.target.value)} placeholder="Lore term, place, faction or person" />
              </div>
              <div className="mt-2 flex gap-2">
                <input data-testid="tl-lore-desc" className="input flex-1 px-3 py-2" value={loreDesc} onChange={(e) => setLoreDesc(e.target.value)} placeholder="Description (optional)" />
                <button type="button" data-testid="tl-add-lore-btn" className="btn btn-sm" onClick={addLore}>
                  Add lore
                </button>
              </div>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {draft.lore.length === 0 ? (
                  <li className="sm:col-span-2"><Empty>No lore entries yet.</Empty></li>
                ) : (
                  draft.lore.map((entry) => (
                    <li key={entry.id} data-testid="tl-lore-item" className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                      <p className="text-[0.6rem] font-bold uppercase tracking-[0.12em] text-[color:var(--t-accent-2)]">{entry.category}</p>
                      <p className="mt-0.5 text-[0.8rem] font-semibold text-white">{entry.name}</p>
                      {entry.desc ? <p className="mt-0.5 text-[0.72rem] leading-relaxed text-[#9a9ab0]">{entry.desc}</p> : null}
                      <button type="button" className="mt-1 text-[0.66rem] text-[#8b8b9e] hover:text-white" onClick={() => setDraft({ ...draft, lore: draft.lore.filter((l) => l.id !== entry.id) })}>
                        Remove
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

/* ================================================================== */
/* 11. Industry Insider                                                */
/* ================================================================== */

type IndustryItem = {
  id: number;
  title: string;
  year: number | null;
  format: string | null;
  status: string | null;
  genres: string[];
  score: number | null;
  studio: string | null;
};
type IndustryData = {
  ok: true;
  source: string;
  fetchedAt: string;
  cached: boolean;
  sampleSize: number;
  trending: IndustryItem[];
  popular: IndustryItem[];
  topRated: IndustryItem[];
  upcoming: IndustryItem[];
  studios: { name: string; titles: number; avgScore: number | null }[];
  genres: { name: string; count: number; share: number }[];
};

const EXPLAINERS = [
  {
    title: "Production committees",
    text: "Most anime are funded by a committee of publishers, studios, broadcasters and music companies. The committee shares cost and risk, and it usually holds the rights. That is why a studio can be busy and still see little of a hit's revenue.",
  },
  {
    title: "Seasons and cours",
    text: "A cour is about 12–13 episodes, roughly one three-month season. Many shows air one cour and wait for a second. AniList's season and year fields follow these broadcast windows.",
  },
  {
    title: "Studio vs freelancer",
    text: "A studio brand does not mean every frame is drawn in-house. Key animators, colourists and compositors often work freelance across several studios in the same season.",
  },
  {
    title: "Why the backlog matters",
    text: "Streaming made older titles easy to find again, so a show's popularity can rise years after it aired. Airing schedules and release gaps now matter as much as the first broadcast week.",
  },
];

function IndustryInsider() {
  const [data, setData] = useState<IndustryData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/labs/industry", { cache: "no-store" });
      const json = (await res.json().catch(() => null)) as (IndustryData & { error?: string }) | null;
      if (!res.ok || !json || !json.ok) throw new Error(json?.error || "Could not load industry data.");
      setData(json);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load industry data.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="text-[0.8rem] font-semibold text-white">Live AniList snapshot</p>
          <p data-testid="industry-source" className="text-[0.68rem] text-[#8b8b9e]">
            {data
              ? `Source: ${data.source} · fetched ${new Date(data.fetchedAt).toLocaleString()}${data.cached ? " (cached copy)" : ""} · sample ${data.sampleSize} titles`
              : "Not loaded yet"}
          </p>
        </div>
        <button type="button" data-testid="industry-refresh" className="btn btn-sm" onClick={() => void load()} disabled={busy}>
          {busy ? "Loading…" : "Refresh"}
        </button>
      </div>
      <ErrorText error={error} testId="industry-error" />
      {!data && !error ? <div className="mt-5"><Loading label="Fetching real AniList data…" /></div> : null}
      {data ? (
        <>
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <section className="panel p-4" data-testid="industry-trending">
              <SectionTitle>Trending now</SectionTitle>
              <ol className="space-y-2">
                {data.trending.map((item, index) => (
                  <li key={item.id} className="flex items-start gap-2 text-[0.78rem]">
                    <span className="font-mono text-[0.66rem] font-bold text-cyan-300">{index + 1}</span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-white">{item.title}</span>
                      <span className="block text-[0.64rem] text-[#8b8b9e]">{[item.studio, item.year, item.score ? `${item.score}%` : null].filter(Boolean).join(" · ")}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
            <section className="panel p-4">
              <SectionTitle>All-time popular (AniList)</SectionTitle>
              <ol className="space-y-2">
                {data.popular.slice(0, 10).map((item, index) => (
                  <li key={item.id} className="flex items-start gap-2 text-[0.78rem]">
                    <span className="font-mono text-[0.66rem] font-bold text-violet-300">{index + 1}</span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-white">{item.title}</span>
                      <span className="block text-[0.64rem] text-[#8b8b9e]">{[item.studio, item.year, item.genres.slice(0, 2).join(", ")].filter(Boolean).join(" · ")}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
            <section className="panel p-4">
              <SectionTitle>Highest rated (AniList)</SectionTitle>
              <ol className="space-y-2">
                {data.topRated.slice(0, 10).map((item, index) => (
                  <li key={item.id} className="flex items-start gap-2 text-[0.78rem]">
                    <span className="font-mono text-[0.66rem] font-bold text-amber-300">{index + 1}</span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-white">{item.title}</span>
                      <span className="block text-[0.64rem] text-[#8b8b9e]">{[item.score ? `${item.score}%` : null, item.year, item.studio].filter(Boolean).join(" · ")}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <section className="panel p-4" data-testid="industry-studios">
              <SectionTitle>Studios in this sample</SectionTitle>
              <ul className="space-y-2">
                {data.studios.map((studio) => (
                  <li key={studio.name} className="flex items-center justify-between gap-2 text-[0.78rem]">
                    <span className="truncate font-medium text-white">{studio.name}</span>
                    <span className="flex-none text-[0.66rem] text-[#8b8b9e]">
                      {studio.titles} title{studio.titles === 1 ? "" : "s"}{studio.avgScore ? ` · avg ${studio.avgScore}%` : ""}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[0.64rem] leading-relaxed text-[#71728a]">Counted from the popular, top-rated and trending titles fetched above. It is a sample, not the full industry.</p>
            </section>
            <section className="panel p-4" data-testid="industry-genres">
              <SectionTitle>Genre share of popular titles</SectionTitle>
              <ul className="space-y-2">
                {data.genres.map((genre) => (
                  <li key={genre.name}>
                    <div className="flex items-center justify-between text-[0.74rem]">
                      <span className="text-[#d6d6e4]">{genre.name}</span>
                      <span className="text-[#8b8b9e]">{genre.count} · {genre.share}%</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-gradient-to-r from-sky-400 to-violet-400" style={{ width: `${Math.max(3, genre.share)}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            <section className="panel p-4">
              <SectionTitle>Upcoming on AniList</SectionTitle>
              {data.upcoming.length === 0 ? (
                <Empty>AniList returned no upcoming titles right now.</Empty>
              ) : (
                <ol className="space-y-2">
                  {data.upcoming.map((item) => (
                    <li key={item.id} className="text-[0.78rem]">
                      <span className="block font-semibold text-white">{item.title}</span>
                      <span className="block text-[0.64rem] text-[#8b8b9e]">{[item.format, item.year, item.studio].filter(Boolean).join(" · ")}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          <section className="mt-4 panel p-4">
            <SectionTitle>How the anime business works</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              {EXPLAINERS.map((item) => (
                <div key={item.title} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <p className="text-[0.8rem] font-semibold text-white">{item.title}</p>
                  <p className="mt-1 text-[0.72rem] leading-relaxed text-[#9a9ab0]">{item.text}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[0.64rem] leading-relaxed text-[#71728a]">
              Numbers above are read live from AniList GraphQL and cached for 15 minutes. This app does not publish news articles or rumours.
            </p>
          </section>
        </>
      ) : null}
    </div>
  );
}

/* ================================================================== */
/* export                                                              */
/* ================================================================== */

export function ExploreApp({ slug }: { slug: "universe-explorer" | "daily-briefing" | "watch-companion" | "timeline-lore" | "industry-insider" }) {
  return (
    <LabShell slug={slug}>
      {slug === "universe-explorer" ? <UniverseExplorer /> : null}
      {slug === "daily-briefing" ? <DailyBriefing /> : null}
      {slug === "watch-companion" ? <WatchCompanion /> : null}
      {slug === "timeline-lore" ? <TimelineLore /> : null}
      {slug === "industry-insider" ? <IndustryInsider /> : null}
    </LabShell>
  );
}
