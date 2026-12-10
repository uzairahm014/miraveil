"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Clock3,
  Disc3,
  Heart,
  ListMusic,
  ListPlus,
  Pause,
  Play,
  Plus,
  Repeat,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { usePlayer, type Track } from "@/components/Providers";

const ART: [string, string][] = [
  ["#7c3aed", "#22d3ee"],
  ["#f472b6", "#6366f1"],
  ["#f59e0b", "#ef4444"],
  ["#10b981", "#0ea5e9"],
  ["#e879f9", "#4f46e5"],
];

const FAV_KEY = "miraveil.music.favourites";
const RECENT_KEY = "miraveil.music.recent";
const PLAYLISTS_KEY = "miraveil.music.playlists";

type Playlist = { id: string; name: string; trackIds: string[]; createdAt: string };
type Tab = "tracks" | "playlists" | "saved" | "recent";

function readArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function readPlaylists(): Playlist[] {
  try {
    const raw = localStorage.getItem(PLAYLISTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Playlist => Boolean(item && typeof item.id === "string" && typeof item.name === "string" && Array.isArray(item.trackIds)))
      .map((item) => ({ ...item, trackIds: item.trackIds.filter((id): id is string => typeof id === "string") }));
  } catch {
    return [];
  }
}

function persist(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage may be blocked */
  }
}

function fmt(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function Art({ track, index, size = 44, playing = false }: { track: Track; index: number; size?: number; playing?: boolean }) {
  const [from, to] = ART[index % ART.length];
  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-lg"
      style={{ width: size, height: size, background: `linear-gradient(140deg, ${from}, ${to})` }}
      aria-hidden
    >
      <div className="absolute inset-0 opacity-30" style={{ background: "repeating-radial-gradient(circle at 50% 50%, transparent 0 4px, rgba(0,0,0,.5) 5px 6px)" }} />
      <div className="absolute inset-0 grid place-items-center">
        <div
          className={`rounded-full border border-white/30 bg-black/25 backdrop-blur-sm ${playing ? "spin-slow" : ""}`}
          style={{ width: size * 0.45, height: size * 0.45 }}
        />
      </div>
      <span className="absolute bottom-1 right-1.5 text-[0.52rem] font-semibold tracking-wider text-white/85">
        {String(index + 1).padStart(2, "0")}
      </span>
    </div>
  );
}

function Equalizer({ playing }: { playing: boolean }) {
  return (
    <span className="inline-flex h-3 items-end gap-[2px]" aria-hidden>
      {[7, 11, 5].map((height, index) => (
        <span
          key={index}
          className={playing ? "animate-pulse" : ""}
          style={{
            width: 2,
            height,
            borderRadius: 2,
            background: "var(--t-accent-2)",
            animationDelay: `${index * 140}ms`,
          }}
        />
      ))}
    </span>
  );
}

export default function MusicPage() {
  const player = usePlayer();
  const {
    tracks,
    current,
    playing,
    play,
    toggle,
    next,
    prev,
    progress,
    duration,
    volume,
    setVolume,
    shuffle,
    setShuffle,
    repeat,
    setRepeat,
    seek,
    queue,
    enqueue,
    removeQueued,
    clearQueue,
  } = player;

  const [tab, setTab] = useState<Tab>("tracks");
  const [query, setQuery] = useState("");
  const [favourites, setFavourites] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState<string | null>(null);
  const [newPlaylist, setNewPlaylist] = useState("");
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [audioReady, setAudioReady] = useState<boolean | null>(null);

  useEffect(() => {
    setFavourites(readArray(FAV_KEY));
    setRecent(readArray(RECENT_KEY));
    setPlaylists(readPlaylists());
    fetch("/music/neon-rain.mp3", { method: "HEAD" })
      .then((response) => setAudioReady(response.ok))
      .catch(() => setAudioReady(false));
  }, []);

  useEffect(() => {
    if (!current) return;
    setRecent((existing) => {
      const nextList = [current.id, ...existing.filter((id) => id !== current.id)].slice(0, 8);
      persist(RECENT_KEY, nextList);
      return nextList;
    });
  }, [current]);

  const indexOf = useMemo(() => new Map(tracks.map((track, index) => [track.id, index])), [tracks]);
  const byId = useMemo(() => new Map(tracks.map((track) => [track.id, track])), [tracks]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    let list = tracks;
    if (tab === "saved") list = tracks.filter((track) => favourites.includes(track.id));
    if (tab === "recent") list = recent.map((id) => byId.get(id)).filter((track): track is Track => Boolean(track));
    if (!term) return list;
    return list.filter(
      (track) =>
        track.title.toLowerCase().includes(term) ||
        track.mood.toLowerCase().includes(term) ||
        track.artist.toLowerCase().includes(term),
    );
  }, [tab, tracks, favourites, recent, byId, query]);

  const activePlaylist = playlists.find((playlist) => playlist.id === selectedPlaylist) ?? null;

  function toggleFavourite(id: string) {
    setFavourites((existing) => {
      const nextList = existing.includes(id) ? existing.filter((item) => item !== id) : [...existing, id];
      persist(FAV_KEY, nextList);
      return nextList;
    });
  }

  function createPlaylist(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const playlist: Playlist = { id: crypto.randomUUID(), name: trimmed, trackIds: [], createdAt: new Date().toISOString() };
    setPlaylists((existing) => {
      const nextList = [playlist, ...existing];
      persist(PLAYLISTS_KEY, nextList);
      return nextList;
    });
    setNewPlaylist("");
    return playlist.id;
  }

  function addToPlaylist(playlistId: string, trackId: string) {
    setPlaylists((existing) => {
      const nextList = existing.map((playlist) =>
        playlist.id === playlistId && !playlist.trackIds.includes(trackId)
          ? { ...playlist, trackIds: [...playlist.trackIds, trackId] }
          : playlist,
      );
      persist(PLAYLISTS_KEY, nextList);
      return nextList;
    });
    setMenuFor(null);
  }

  function removeFromPlaylist(playlistId: string, trackId: string) {
    setPlaylists((existing) => {
      const nextList = existing.map((playlist) =>
        playlist.id === playlistId ? { ...playlist, trackIds: playlist.trackIds.filter((id) => id !== trackId) } : playlist,
      );
      persist(PLAYLISTS_KEY, nextList);
      return nextList;
    });
  }

  function deletePlaylist(id: string) {
    setPlaylists((existing) => {
      const nextList = existing.filter((playlist) => playlist.id !== id);
      persist(PLAYLISTS_KEY, nextList);
      return nextList;
    });
    if (selectedPlaylist === id) setSelectedPlaylist(null);
  }

  const heroTrack = current ?? tracks[0] ?? null;
  const heroIndex = heroTrack ? indexOf.get(heroTrack.id) ?? 0 : 0;
  const heroDuration = duration || heroTrack?.duration || 0;

  const upcoming = useMemo(() => {
    if (!current) return tracks.slice(0, 4);
    const start = indexOf.get(current.id) ?? 0;
    return Array.from({ length: Math.min(4, tracks.length - 1) }, (_, offset) => tracks[(start + offset + 1) % tracks.length]);
  }, [current, indexOf, tracks]);

  const filteredForPlay = visible.length ? visible : tracks;

  return (
    <div className="pt-4">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Night shift radio</p>
          <h1 className="display mt-2 text-[clamp(2rem,4.4vw,3.4rem)]">
            Music for the <span className="serif text-gradient">dark hours</span>.
          </h1>
          <p className="mt-2 max-w-xl text-[0.86rem] leading-relaxed text-[#b9b9c9]">
            Original lo-fi, night-drive and slow-burn instrumentals made for Miraveil. Playback continues while you move
            through the platform.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="chip">{tracks.length} tracks</span>
          <span className="chip">Original</span>
          <button className="btn btn-primary btn-sm" onClick={() => play(filteredForPlay[0] ?? tracks[0])} disabled={!tracks.length}>
            <Play size={13} fill="currentColor" /> Play all
          </button>
        </div>
      </header>

      {audioReady === false && (
        <div className="panel mb-5 border-[#fbbf24]/30 px-4 py-3 text-[0.78rem] text-[#d5d5e2]">
          <span className="tag text-[#fbbf24]">Audio not built</span>{" "}
          The MP3 files are not in <span className="font-mono text-[0.72rem]">public/music</span> yet. The project&apos;s music render
          pipeline writes them there; once it has run, reload this page. The player and library below are live.
        </div>
      )}

      {heroTrack && (
        <section className="glass relative mb-7 overflow-hidden rounded-[26px] p-4 sm:p-6">
          <div
            className="absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-30 blur-3xl"
            style={{ background: `linear-gradient(135deg, ${ART[heroIndex % ART.length][0]}, ${ART[heroIndex % ART.length][1]})` }}
          />
          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center">
            <div className="relative mx-auto w-[220px] shrink-0 lg:mx-0">
              <Art track={heroTrack} index={heroIndex} size={220} playing={playing} />
              <span className="absolute -bottom-2 -right-2 rounded-full border border-white/15 bg-black/70 px-2.5 py-1 text-[0.6rem] uppercase tracking-widest text-[#c9c9d8] backdrop-blur">
                {playing ? "Now playing" : current ? "Paused" : "Featured"}
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <p className="eyebrow">{current ? "Now playing" : "Start here"} · {heroTrack.mood}</p>
              <h2 className="display mt-2 text-[clamp(1.8rem,4vw,3rem)]">{heroTrack.title}</h2>
              <p className="mt-1 text-sm text-[#8b8b9e]">
                {heroTrack.artist} · {heroTrack.bpm} BPM
              </p>

              <div className="mt-5">
                <input
                  type="range"
                  min={0}
                  max={Math.max(heroDuration, 1)}
                  step={0.1}
                  value={Math.min(progress, heroDuration || 0)}
                  onChange={(event) => seek(Number(event.target.value))}
                  className="w-full"
                  aria-label="Seek"
                />
                <div className="mt-1 flex justify-between text-[0.65rem] tabular-nums text-[#61627a]">
                  <span>{fmt(progress)}</span>
                  <span>{fmt(heroDuration)}</span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button className="icon-btn" onClick={prev} aria-label="Previous">
                  <SkipBack size={16} />
                </button>
                <button
                  className="grid h-14 w-14 place-items-center rounded-full text-[#07070c] shadow-xl"
                  style={{ background: "linear-gradient(135deg, var(--t-accent), var(--t-accent-2))" }}
                  onClick={() => (current ? toggle() : play(heroTrack))}
                  aria-label={playing ? "Pause" : "Play"}
                >
                  {playing ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
                </button>
                <button className="icon-btn" onClick={next} aria-label="Next">
                  <SkipForward size={16} />
                </button>
                <button
                  className="icon-btn"
                  onClick={() => setShuffle(!shuffle)}
                  aria-pressed={shuffle}
                  aria-label="Shuffle"
                  style={shuffle ? { color: "var(--t-accent-2)", borderColor: "color-mix(in srgb, var(--t-accent-2) 50%, transparent)" } : undefined}
                >
                  <Shuffle size={15} />
                </button>
                <button
                  className="icon-btn"
                  onClick={() => setRepeat(!repeat)}
                  aria-pressed={repeat}
                  aria-label="Repeat"
                  style={repeat ? { color: "var(--t-accent-2)", borderColor: "color-mix(in srgb, var(--t-accent-2) 50%, transparent)" } : undefined}
                >
                  <Repeat size={15} />
                </button>
                <button
                  className="icon-btn"
                  onClick={() => toggleFavourite(heroTrack.id)}
                  aria-label="Favourite"
                  aria-pressed={favourites.includes(heroTrack.id)}
                >
                  <Heart size={15} fill={favourites.includes(heroTrack.id) ? "currentColor" : "none"} className={favourites.includes(heroTrack.id) ? "text-[#fb7185]" : ""} />
                </button>
                <label className="ml-1 flex items-center gap-2">
                  <Volume2 size={15} className="text-[#8b8b9e]" />
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={volume}
                    onChange={(event) => setVolume(Number(event.target.value))}
                    className="w-20 sm:w-28"
                    aria-label="Volume"
                  />
                </label>
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1 rounded-full border border-white/10 p-1">
              {(
                [
                  { value: "tracks", label: "All tracks", icon: Disc3 },
                  { value: "playlists", label: "Playlists", icon: ListMusic },
                  { value: "saved", label: "Favourites", icon: Heart },
                  { value: "recent", label: "Recent", icon: Clock3 },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = tab === item.value;
                return (
                  <button
                    key={item.value}
                    onClick={() => {
                      setTab(item.value);
                      setSelectedPlaylist(null);
                    }}
                    className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.72rem]"
                    style={{
                      background: active ? "color-mix(in srgb, var(--t-accent) 20%, transparent)" : "transparent",
                      color: active ? "white" : "#8b8b9e",
                    }}
                    aria-pressed={active}
                  >
                    <Icon size={13} /> {item.label}
                  </button>
                );
              })}
            </div>
            <label className="ml-auto flex min-w-0 items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1.5">
              <Search size={13} className="text-[#8b8b9e]" />
              <span className="sr-only">Search tracks</span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search tracks"
                className="w-28 bg-transparent text-[0.75rem] outline-none placeholder:text-[#61627a] sm:w-40"
              />
              {query && (
                <button onClick={() => setQuery("")} aria-label="Clear search" className="text-[#8b8b9e]">
                  <X size={12} />
                </button>
              )}
            </label>
          </div>

          {tab === "playlists" ? (
            <div>
              {activePlaylist ? (
                <div className="panel p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <button className="text-[0.68rem] text-[#8b8b9e] hover:text-white" onClick={() => setSelectedPlaylist(null)}>
                        ← All playlists
                      </button>
                      <h2 className="display mt-1 text-xl">{activePlaylist.name}</h2>
                      <p className="text-[0.7rem] text-[#61627a]">{activePlaylist.trackIds.length} tracks · saved on this device</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        className="btn btn-primary btn-sm"
                        disabled={!activePlaylist.trackIds.length}
                        onClick={() => {
                          const first = byId.get(activePlaylist.trackIds[0]);
                          if (first) play(first);
                        }}
                      >
                        <Play size={12} fill="currentColor" /> Play
                      </button>
                      <button className="btn btn-ghost btn-sm text-[#fb7185]" onClick={() => deletePlaylist(activePlaylist.id)}>
                        <Trash2 size={12} /> Delete
                      </button>
                    </div>
                  </div>
                  <div className="mt-4 divide-y divide-white/[0.05]">
                    {activePlaylist.trackIds.map((id) => {
                      const track = byId.get(id);
                      if (!track) return null;
                      return (
                        <div key={id} className="flex items-center gap-3 py-2">
                          <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => play(track)}>
                            <Art track={track} index={indexOf.get(track.id) ?? 0} size={38} playing={playing && current?.id === track.id} />
                            <span className="min-w-0">
                              <span className="block truncate text-[0.8rem]">{track.title}</span>
                              <span className="block text-[0.66rem] text-[#61627a]">{track.artist}</span>
                            </span>
                          </button>
                          <span className="text-[0.66rem] tabular-nums text-[#61627a]">{fmt(track.duration)}</span>
                          <button className="icon-btn h-8 w-8" onClick={() => removeFromPlaylist(activePlaylist.id, track.id)} aria-label="Remove from playlist">
                            <X size={13} />
                          </button>
                        </div>
                      );
                    })}
                    {activePlaylist.trackIds.length === 0 && (
                      <p className="py-6 text-center text-[0.78rem] text-[#8b8b9e]">
                        This playlist is empty. Add a track from All tracks with the + button.
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <form
                    className="panel flex flex-col gap-2 p-3 sm:flex-row"
                    onSubmit={(event) => {
                      event.preventDefault();
                      createPlaylist(newPlaylist);
                    }}
                  >
                    <input
                      className="input flex-1"
                      value={newPlaylist}
                      onChange={(event) => setNewPlaylist(event.target.value)}
                      placeholder="New playlist name"
                      maxLength={50}
                    />
                    <button className="btn btn-primary" type="submit" disabled={!newPlaylist.trim()}>
                      <Plus size={14} /> Create
                    </button>
                  </form>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {playlists.map((playlist) => (
                      <button
                        key={playlist.id}
                        onClick={() => setSelectedPlaylist(playlist.id)}
                        className="panel group p-4 text-left transition-colors hover:border-white/20"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 bg-white/[0.04]">
                            <ListMusic size={15} className="text-[#8b8b9e]" />
                          </span>
                          <span className="text-[0.65rem] text-[#61627a]">{playlist.trackIds.length} tracks</span>
                        </div>
                        <p className="mt-3 truncate text-[0.86rem]">{playlist.name}</p>
                        <p className="mt-0.5 text-[0.65rem] text-[#61627a]">
                          {playlist.trackIds.map((id) => byId.get(id)?.title).filter(Boolean).slice(0, 2).join(" · ") || "Empty playlist"}
                        </p>
                      </button>
                    ))}
                    {playlists.length === 0 && (
                      <p className="panel p-6 text-center text-[0.8rem] text-[#8b8b9e] sm:col-span-2">
                        No playlists yet. Name one above, then add tracks with the + button.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="panel overflow-hidden">
              <div className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-2.5 text-[0.62rem] uppercase tracking-[0.14em] text-[#61627a]">
                <span className="w-5 text-center">#</span>
                <span>Title</span>
                <span className="ml-auto hidden sm:block">Mood</span>
                <span className="hidden w-12 text-right md:block">BPM</span>
                <span className="w-10 text-right">Time</span>
                <span className="w-16" />
              </div>
              {visible.map((track, position) => {
                const index = indexOf.get(track.id) ?? position;
                const isCurrent = current?.id === track.id;
                return (
                  <div key={track.id} className="border-b border-white/[0.04] last:border-0">
                    <div
                      className="group flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-white/[0.035]"
                      style={isCurrent ? { background: "color-mix(in srgb, var(--t-accent) 8%, transparent)" } : undefined}
                    >
                      <span className="w-5 text-center text-[0.68rem] tabular-nums text-[#61627a]">
                        {isCurrent ? <Equalizer playing={playing} /> : String(position + 1).padStart(2, "0")}
                      </span>
                      <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => play(track)}>
                        <Art track={track} index={index} size={42} playing={playing && isCurrent} />
                        <span className="min-w-0">
                          <span className="block truncate text-[0.82rem]" style={{ color: isCurrent ? "var(--t-accent-2)" : undefined }}>
                            {track.title}
                          </span>
                          <span className="block truncate text-[0.66rem] text-[#61627a]">{track.artist}</span>
                        </span>
                      </button>
                      <span className="chip hidden text-[0.6rem] sm:inline-flex">{track.mood}</span>
                      <span className="hidden w-12 text-right text-[0.66rem] tabular-nums text-[#61627a] md:block">{track.bpm}</span>
                      <span className="w-10 text-right text-[0.66rem] tabular-nums text-[#61627a]">{fmt(track.duration)}</span>
                      <div className="flex w-24 items-center justify-end gap-0.5">
                        <button
                          className="icon-btn h-7 w-7 border-0"
                          onClick={() => toggleFavourite(track.id)}
                          aria-label="Favourite"
                          aria-pressed={favourites.includes(track.id)}
                        >
                          <Heart size={12} fill={favourites.includes(track.id) ? "currentColor" : "none"} className={favourites.includes(track.id) ? "text-[#fb7185]" : ""} />
                        </button>
                        <button
                          className="icon-btn h-7 w-7 border-0"
                          onClick={() => enqueue(track)}
                          aria-label="Add to queue"
                          title="Add to queue"
                        >
                          <ListPlus size={13} />
                        </button>
                        <button
                          className="icon-btn h-7 w-7 border-0"
                          onClick={() => setMenuFor(menuFor === track.id ? null : track.id)}
                          aria-label="Add to playlist"
                          aria-expanded={menuFor === track.id}
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                    </div>
                    {menuFor === track.id && (
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-white/[0.04] bg-black/20 px-4 py-2.5">
                        <span className="text-[0.64rem] text-[#61627a]">Add to:</span>
                        {playlists.map((playlist) => (
                          <button key={playlist.id} className="chip" onClick={() => addToPlaylist(playlist.id, track.id)}>
                            {playlist.name}
                          </button>
                        ))}
                        <button
                          className="chip chip-accent"
                          onClick={() => {
                            const name = window.prompt("New playlist name");
                            if (name) {
                              const id = createPlaylist(name);
                              if (id) addToPlaylist(id, track.id);
                            }
                          }}
                        >
                          <Plus size={10} /> New playlist
                        </button>
                        <button className="ml-auto text-[#61627a] hover:text-white" onClick={() => setMenuFor(null)} aria-label="Close">
                          <X size={12} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
              {visible.length === 0 && (
                <p className="px-6 py-12 text-center text-[0.8rem] text-[#8b8b9e]">
                  {tab === "saved" ? "No favourites yet. Tap a heart to keep a track." : tab === "recent" ? "Nothing played yet." : "No tracks match that search."}
                </p>
              )}
            </div>
          )}

          <p className="mt-3 px-1 text-[0.65rem] leading-relaxed text-[#61627a]">
            Every track is an original composition generated for Miraveil. Playlists and favourites stay on this device.
            Playback follows the station order; a playlist starts at its first track.
          </p>
        </div>

        <aside className="space-y-4">
          <section className="panel p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="eyebrow">Up next</h2>
              {queue.length > 0 ? (
                <button onClick={clearQueue} className="text-[0.62rem] text-[#8b8b9e] hover:text-white">
                  Clear queue
                </button>
              ) : (
                <span className="text-[0.62rem] text-[#61627a]">Station order</span>
              )}
            </div>
            <div className="mt-3 space-y-2">
              {(queue.length ? queue : upcoming).map((track, position) => (
                <div key={`${track.id}-${position}`} className="flex items-center gap-1 rounded-lg hover:bg-white/[0.05]">
                  <button onClick={() => play(track)} className="flex min-w-0 flex-1 items-center gap-2.5 p-1.5 text-left">
                    <Art track={track} index={indexOf.get(track.id) ?? 0} size={32} />
                    <span className="min-w-0">
                      <span className="block truncate text-[0.75rem]">{track.title}</span>
                      <span className="block text-[0.62rem] text-[#61627a]">{track.mood}</span>
                    </span>
                  </button>
                  {queue.length > 0 && (
                    <button
                      className="icon-btn mr-1 h-7 w-7 border-0"
                      onClick={() => removeQueued(position)}
                      aria-label={`Remove ${track.title} from queue`}
                    >
                      <X size={11} />
                    </button>
                  )}
                </div>
              ))}
              {(queue.length ? queue : upcoming).length === 0 && <p className="text-[0.72rem] text-[#8b8b9e]">The queue is empty.</p>}
            </div>
            {queue.length > 0 && <p className="mt-2 text-[0.6rem] text-[#61627a]">Queued tracks play before station order.</p>}
          </section>

          <section className="panel p-4">
            <div className="flex items-center justify-between">
              <h2 className="eyebrow">Your playlists</h2>
              <button className="text-[0.65rem] text-[#8b8b9e] hover:text-white" onClick={() => setTab("playlists")}>
                All
              </button>
            </div>
            <div className="mt-2 space-y-1">
              {playlists.slice(0, 4).map((playlist) => (
                <button
                  key={playlist.id}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-[0.74rem] hover:bg-white/[0.05]"
                  onClick={() => {
                    setTab("playlists");
                    setSelectedPlaylist(playlist.id);
                  }}
                >
                  <span className="truncate">{playlist.name}</span>
                  <span className="text-[0.6rem] text-[#61627a]">{playlist.trackIds.length}</span>
                </button>
              ))}
              {playlists.length === 0 && (
                <p className="py-2 text-[0.72rem] text-[#8b8b9e]">
                  Create a playlist to group tracks for a session.
                </p>
              )}
            </div>
          </section>

          <section className="panel p-4">
            <h2 className="eyebrow">About these tracks</h2>
            <p className="mt-2 text-[0.72rem] leading-relaxed text-[#8b8b9e]">
              Synthesised from scratch for this project: pads, arpeggios, soft drums and vinyl air. No samples and no
              third-party recordings.
            </p>
            <p className="mt-3 text-[0.65rem] text-[#61627a]">
              {heroTrack ? `${heroTrack.title} · ${heroTrack.bpm} BPM · ${heroTrack.license}` : "No track loaded."}
            </p>
            <Link href="/editor" className="btn btn-sm mt-3 w-full">
              Use a track in the editor
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
