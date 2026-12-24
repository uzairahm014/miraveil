"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, PhoneCall, Play, Search, Users, X } from "lucide-react";

type Hit = {
  id: number;
  title: string;
  titleEnglish?: string | null;
  cover?: string | null;
  format?: string | null;
  year?: number | null;
  episodes?: number | null;
};

function roomIdFrom(value: string): string {
  const text = value.trim();
  const link = /\/party\/([a-f0-9]{32})/i.exec(text);
  if (link) return link[1].toLowerCase();
  return /^[a-f0-9]{32}$/i.test(text) ? text.toLowerCase() : "";
}

export default function PartyHub({ displayName }: { displayName: string }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [selected, setSelected] = useState<Hit | null>(null);
  const [episode, setEpisode] = useState("1");
  const [audio, setAudio] = useState<"sub" | "dub">("sub");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [joinValue, setJoinValue] = useState("");
  const [joinError, setJoinError] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const text = query.trim();
    if (text.length < 2 || selected) {
      setHits([]);
      setSearchOpen(false);
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    setSearching(true);
    timer.current = setTimeout(async () => {
      try {
        const response = await fetch(`/api/intel/anime-search?q=${encodeURIComponent(text)}`, {
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
          setHits(Array.isArray(data.results) ? data.results : []);
          setSearchOpen(true);
        } else {
          setHits([]);
        }
      } catch {
        setHits([]);
      } finally {
        setSearching(false);
      }
    }, 380);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [query, selected]);

  function pick(hit: Hit) {
    setSelected(hit);
    setSearchOpen(false);
    setQuery(hit.titleEnglish || hit.title);
    setError("");
  }

  async function createRoom() {
    if (!selected || busy) return;
    const ep = Number(episode);
    if (!Number.isInteger(ep) || ep < 1 || ep > 5000) {
      setError("Choose an episode number between 1 and 5000.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/party", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ animeId: selected.id, episode: ep, audio }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.id) throw new Error(data.error || "Could not start the watch party.");
      router.push(`/party/${data.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start the watch party.");
      setBusy(false);
    }
  }

  function openRoom() {
    const id = roomIdFrom(joinValue);
    if (!id) {
      setJoinError("Paste the full invite link or the 32-character room code.");
      return;
    }
    setJoinError("");
    router.push(`/party/${id}`);
  }

  return (
    <div className="pb-14">
      <header className="relative overflow-hidden pb-6 pt-2">
        <div
          className="pointer-events-none absolute -top-24 right-0 h-64 w-64 rounded-full opacity-20 blur-[90px]"
          style={{ background: "var(--t-accent)" }}
        />
        <p className="eyebrow flex items-center gap-2">
          <PhoneCall size={13} /> Watch Party
        </p>
        <h1 className="display mt-3 text-4xl sm:text-5xl">
          Watch together<span className="serif" style={{ color: "var(--t-accent-2)" }}>.</span> Talk together.
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#9999ae]">
          Start a room, send the invite link to your friends and watch the episode in sync. Join the voice call to talk while you watch. Signed in as {displayName}.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <section className="glass glow-ring rounded-2xl p-5 sm:p-6" data-testid="party-create-panel">
          <p className="eyebrow">Start a watch party</p>

          <label className="mt-4 block text-[0.72rem] text-[#8b8b9e]" htmlFor="party-search">
            Anime
          </label>
          <div className="relative mt-1.5">
            <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6d6e82]" />
            <input
              id="party-search"
              data-testid="party-search"
              value={query}
              onChange={(event) => {
                setSelected(null);
                setQuery(event.target.value);
              }}
              placeholder="Search anime, for example Attack on Titan"
              autoComplete="off"
              className="input !pl-8"
            />
            {selected ? (
              <button
                type="button"
                className="icon-btn absolute right-1.5 top-1/2 h-7 w-7 -translate-y-1/2"
                onClick={() => {
                  setSelected(null);
                  setQuery("");
                }}
                aria-label="Clear anime"
              >
                <X size={12} />
              </button>
            ) : null}
          </div>
          {searching && !selected ? (
            <p className="mt-2 flex items-center gap-1.5 text-[0.68rem] text-[#77788c]">
              <Loader2 size={11} className="animate-spin" /> Searching AniList…
            </p>
          ) : null}
          {searchOpen && hits.length > 0 && !selected ? (
            <ul className="mt-1.5 max-h-64 space-y-1 overflow-y-auto rounded-xl border border-white/10 bg-[#0b0c14] p-1.5" data-testid="party-hits">
              {hits.map((hit) => (
                <li key={hit.id}>
                  <button
                    type="button"
                    data-testid="party-hit"
                    className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-white/[0.06]"
                    onClick={() => pick(hit)}
                  >
                    <span className="h-11 w-8 shrink-0 overflow-hidden rounded bg-[#171826]">
                      {hit.cover ? <img src={hit.cover} alt="" className="h-full w-full object-cover" /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.76rem]">{hit.titleEnglish || hit.title}</span>
                      <span className="block truncate text-[0.6rem] text-[#77788c]">
                        {[hit.format, hit.year, hit.episodes ? `${hit.episodes} episodes` : null].filter(Boolean).join(" · ") || "Anime"}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {query.trim().length >= 2 && !searching && !selected && searchOpen && hits.length === 0 ? (
            <p className="mt-2 text-[0.68rem] text-[#77788c]">No anime matched that name. Try another spelling.</p>
          ) : null}
          {selected ? (
            <p className="mt-2 flex items-center gap-1.5 text-[0.68rem] text-emerald-200/90" data-testid="party-selected">
              <Check size={12} /> {selected.titleEnglish || selected.title} selected
            </p>
          ) : null}

          <div className="mt-4 grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[0.72rem] text-[#8b8b9e]">Episode</span>
              <input
                type="number"
                min={1}
                max={5000}
                value={episode}
                onChange={(event) => setEpisode(event.target.value)}
                className="input mt-1.5"
                data-testid="party-episode-input"
              />
            </label>
            <label className="block">
              <span className="text-[0.72rem] text-[#8b8b9e]">Audio</span>
              <select
                value={audio}
                onChange={(event) => setAudio(event.target.value === "dub" ? "dub" : "sub")}
                className="input mt-1.5"
                data-testid="party-audio"
              >
                <option value="sub">SUB · Japanese audio</option>
                <option value="dub">DUB · English audio</option>
              </select>
            </label>
          </div>

          {error ? (
            <p className="mt-3 rounded-lg border border-amber-300/25 bg-amber-300/[0.06] p-2.5 text-[0.72rem] leading-relaxed text-amber-100" role="alert" data-testid="party-error">
              {error}
            </p>
          ) : null}

          <button
            type="button"
            className="btn btn-primary mt-5 w-full"
            onClick={() => void createRoom()}
            disabled={!selected || busy}
            data-testid="party-create"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Users size={14} />}
            {busy ? "Checking for a synced stream…" : "Create watch party"}
          </button>
          <p className="mt-2 text-[0.64rem] leading-relaxed text-[#646578]">
            The room opens when a direct stream is found for that episode. You become the host: your Play, Pause and seek go to every member.
          </p>
        </section>

        <section className="panel rounded-2xl p-5 sm:p-6" data-testid="party-join-panel">
          <p className="eyebrow">Join a room</p>
          <label className="mt-4 block text-[0.72rem] text-[#8b8b9e]" htmlFor="party-join-input">
            Invite link or room code
          </label>
          <input
            id="party-join-input"
            data-testid="party-join-input"
            value={joinValue}
            onChange={(event) => setJoinValue(event.target.value)}
            placeholder="Paste the link your friend sent"
            className="input mt-1.5"
            autoComplete="off"
          />
          {joinError ? (
            <p className="mt-2 text-[0.7rem] text-rose-200" role="alert" data-testid="party-join-error">{joinError}</p>
          ) : null}
          <button type="button" className="btn btn-primary btn-sm mt-3" onClick={openRoom} data-testid="party-join">
            <Play size={12} /> Open the room
          </button>

          <div className="mt-6 border-t border-white/[0.07] pt-4">
            <p className="eyebrow">How it works</p>
            <ul className="mt-2.5 space-y-2 text-[0.7rem] leading-relaxed text-[#9999ae]">
              <li>1. The host creates a room for one episode. Every member resolves the same stream.</li>
              <li>2. The host plays, pauses or seeks, and every member follows within about one second.</li>
              <li>3. Anyone in the room can join the voice call. Audio goes browser to browser (WebRTC); the microphone starts only after you press Join voice call.</li>
              <li>4. Share the invite link. Rooms hold up to 12 people, close when the host ends them, and expire after 12 hours.</li>
            </ul>
            <p className="mt-3 rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5 text-[0.64rem] leading-relaxed text-[#77788c]">
              Synced playback needs a direct stream. Catalogue titles use the built-in HD stream and Miraveil original episodes use their uploaded source. Pages inside a third-party provider frame cannot be controlled from here, so rooms are not offered when no direct stream exists.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
