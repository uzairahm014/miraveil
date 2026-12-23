"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { Gauge, Maximize2, Minimize2, Play, RotateCcw, TriangleAlert } from "lucide-react";
import { recordActivity } from "@/lib/activity-client";

export type PlayerSource = {
  id: string;
  kind: "upload" | "url";
  url: string;
  quality: string;
};

function fmt(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = Math.floor(seconds % 60);
  return hours > 0
    ? `${hours}:${minutes.toString().padStart(2, "0")}:${rest.toString().padStart(2, "0")}`
    : `${minutes}:${rest.toString().padStart(2, "0")}`;
}

export default function ServerPlayer({
  animeId,
  animeTitle,
  episodeNumber,
  episodeRef,
  episodeTitle,
  sources,
  resume,
  signedIn,
  subtitleUrl,
  dubAudioUrl,
  watchPartyId,
  watchPartyEpisodeId,
}: {
  animeId: number;
  animeTitle: string;
  episodeNumber: number;
  episodeRef?: string;
  episodeTitle: string;
  sources: PlayerSource[];
  resume: number;
  signedIn: boolean;
  subtitleUrl?: string | null;
  dubAudioUrl?: string | null;
  watchPartyId?: string | null;
  watchPartyEpisodeId?: string | null;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoWasMuted = useRef(false);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const lastSave = useRef(0);
  const didResume = useRef(false);
  const pendingQuality = useRef<{ time: number; play: boolean } | null>(null);
  const countedPlay = useRef(false);
  const attemptedSourceIds = useRef<Set<string>>(new Set());
  const [sourceIndex, setSourceIndex] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [dub, setDub] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [paused, setPaused] = useState(true);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState("");
  const [sourceNotice, setSourceNotice] = useState("");
  const [resumeNotice, setResumeNotice] = useState("");
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [partyRole, setPartyRole] = useState<"host" | "guest" | null>(null);
  const [partyError, setPartyError] = useState("");
  const source = sources[sourceIndex] ?? null;
  const ref = episodeRef || `${animeId}:${episodeNumber}`;

  useEffect(() => {
    attemptedSourceIds.current.clear();
    setSourceNotice("");
  }, [ref]);

  function tryNextSource(failureMessage: string): boolean {
    const failedSource = sources[sourceIndex];
    if (failedSource) attemptedSourceIds.current.add(failedSource.id);
    const nextIndex = sources.findIndex((candidate) => !attemptedSourceIds.current.has(candidate.id));
    if (nextIndex < 0) {
      setError(failureMessage);
      return false;
    }

    const video = videoRef.current;
    if (video) {
      pendingQuality.current = { time: video.currentTime, play: !video.paused };
      save(true);
    }
    attemptedSourceIds.current.add(sources[nextIndex].id);
    setError("");
    setSourceNotice(`This source failed. Trying ${sources[nextIndex].quality}.`);
    setSourceIndex(nextIndex);
    return true;
  }

  useEffect(() => {
    countedPlay.current = false;
  }, [ref, source?.url]);

  function save(force = false) {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;
    const now = Date.now();
    if (!force && now - lastSave.current < 8000) return;
    lastSave.current = now;
    const payload = {
      kind: "episode",
      ref,
      label: `${animeTitle} — ${episodeTitle}`,
      position: video.currentTime,
      duration: video.duration,
    };
    try {
      localStorage.setItem("miraveil.resume", JSON.stringify({ ...JSON.parse(localStorage.getItem("miraveil.resume") ?? "{}"), [ref]: payload }));
    } catch {
      /* storage may be blocked */
    }
    if (signedIn) {
      fetch("/api/progress", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => undefined);
    }
  }

  useEffect(() => {
    setDub(false);
  }, [source?.url]);

  useEffect(() => {
    const video = videoRef.current;
    const audio = audioRef.current;
    if (!video || !audio) return;
    if (!dub || !dubAudioUrl) {
      audio.pause();
      if (videoWasMuted.current !== video.muted) video.muted = videoWasMuted.current;
      return;
    }
    audio.src = dubAudioUrl;
    audio.volume = video.volume;
    audio.currentTime = video.currentTime;
    videoWasMuted.current = video.muted;
    video.muted = true;
    const sync = () => {
      if (Math.abs(audio.currentTime - video.currentTime) > 0.25) audio.currentTime = video.currentTime;
      audio.playbackRate = video.playbackRate;
    };
    const onPlay = () => {
      sync();
      void audio.play().catch(() => undefined);
    };
    const onPause = () => audio.pause();
    const onSeeking = () => {
      audio.currentTime = video.currentTime;
    };
    const onRate = () => {
      audio.playbackRate = video.playbackRate;
    };
    const onVolume = () => {
      audio.volume = video.volume;
    };
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("seeking", onSeeking);
    video.addEventListener("ratechange", onRate);
    video.addEventListener("volumechange", onVolume);
    if (!video.paused) onPlay();
    return () => {
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("seeking", onSeeking);
      video.removeEventListener("ratechange", onRate);
      video.removeEventListener("volumechange", onVolume);
      audio.pause();
      video.muted = videoWasMuted.current;
    };
  }, [dub, dubAudioUrl, source?.url]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    setError("");
    setCurrent(0);
    setDuration(0);
    setResumeNotice("");
    if (!source) return;

    const isHls = /\.m3u8(?:$|[?#])/i.test(source.url);
    if (isHls) {
      if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = source.url;
        video.load();
      } else if (Hls.isSupported()) {
        const hls = new Hls({ enableWorker: true, lowLatencyMode: true, backBufferLength: 90 });
        hlsRef.current = hls;
        hls.attachMedia(video);
        hls.loadSource(source.url);
        hls.on(Hls.Events.MANIFEST_PARSED, () => setError(""));
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (!data.fatal) return;
          tryNextSource(
            data.type === Hls.ErrorTypes.NETWORK_ERROR
              ? "This HLS stream could not load. Check the stream URL, its CORS rules or your connection, then retry."
              : data.type === Hls.ErrorTypes.MEDIA_ERROR
                ? "This HLS stream has a media error. Retry to recover the decoder."
                : "This browser cannot play this HLS stream. Try an MP4 source or another browser.",
          );
        });
      } else {
        setError("This browser cannot play HLS streams. Try a Chrome-based browser or an MP4 source.");
      }
    } else {
      video.src = source.url;
      video.load();
    }

    const onMeta = () => {
      setSourceNotice("");
      setDuration(video.duration || 0);
      if (pendingQuality.current) {
        const pending = pendingQuality.current;
        pendingQuality.current = null;
        video.currentTime = Math.min(pending.time, Math.max(0, video.duration - 0.25));
        if (pending.play) void video.play().catch(() => undefined);
        return;
      }
      if (!didResume.current && resume > 1 && video.duration > resume + 0.5) {
        didResume.current = true;
        video.currentTime = resume;
        setCurrent(resume);
        setResumeNotice(`Resumed from ${fmt(resume)}.`);
      }
    };
    const onTime = () => {
      setCurrent(video.currentTime);
      if (video.currentTime > 0) save();
    };
    const onPause = () => save(true);
    const onSeeked = () => save(true);
    const onEnded = () => save(true);
    const onError = () =>
      tryNextSource(
        isHls
          ? "This HLS stream could not load. Check the stream URL, its CORS rules or your connection, then retry."
          : "This source could not play. Try another quality or the original link.",
      );
    if (video.readyState >= 1) onMeta();
    else video.addEventListener("loadedmetadata", onMeta);
    video.addEventListener("timeupdate", onTime);
    video.addEventListener("pause", onPause);
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("ended", onEnded);
    video.addEventListener("error", onError);
    return () => {
      video.removeEventListener("loadedmetadata", onMeta);
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("error", onError);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      video.removeAttribute("src");
    };
    // The event listeners belong to one source. Changing quality reattaches them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source?.url, resume, signedIn, attempt]);

  useEffect(() => {
    const video = videoRef.current;
    if (!watchPartyId || !watchPartyEpisodeId || !video || !signedIn) {
      setPartyRole(null);
      setPartyError("");
      return;
    }
    const player = video;

    let live = true;
    let polling = false;
    let role: "host" | "guest" | null = null;
    let lastPublish = 0;
    let pollTimer: number | null = null;

    async function poll() {
      if (!live || polling) return;
      polling = true;
      try {
        const response = await fetch(`/api/watch-together/${watchPartyId}`, { cache: "no-store" });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Watch party sync is unavailable.");
        role = data.host ? "host" : "guest";
        setPartyRole(role);
        setPartyError("");
        if (role === "guest") {
          const updated = Date.parse(data.updatedAt);
          const elapsed = Number.isFinite(updated) ? Math.max(0, (Date.now() - updated) / 1000) : 0;
          const target = Math.max(0, Number(data.position) + (data.playing ? elapsed : 0));
          if (Number.isFinite(target) && Math.abs(player.currentTime - target) > 1.25) {
            player.currentTime = target;
          }
          if (data.playing && player.paused) {
            void player.play().catch(() => setPartyError("Press Play once to let this browser follow the host."));
          } else if (!data.playing && !player.paused) {
            player.pause();
          }
        }
      } catch (err) {
        if (live) setPartyError(err instanceof Error ? err.message : "Watch party sync is unavailable.");
      } finally {
        polling = false;
      }
    }

    async function publish(force: boolean) {
      if (!live || role !== "host") return;
      const now = Date.now();
      if (!force && now - lastPublish < 3000) return;
      lastPublish = now;
      await fetch(`/api/watch-together/${watchPartyId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ position: player.currentTime, playing: !player.paused }),
        keepalive: true,
      }).catch(() => undefined);
    }

    const onPlay = () => void publish(true);
    const onPause = () => void publish(true);
    const onSeeked = () => void publish(true);
    const onTime = () => void publish(false);
    player.addEventListener("play", onPlay);
    player.addEventListener("pause", onPause);
    player.addEventListener("seeked", onSeeked);
    player.addEventListener("timeupdate", onTime);

    async function join() {
      try {
        const response = await fetch(`/api/watch-together/${watchPartyId}/join`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ episodeId: watchPartyEpisodeId }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Could not join the watch party.");
        await poll();
        if (live) pollTimer = window.setInterval(() => void poll(), 1800);
      } catch (err) {
        if (live) setPartyError(err instanceof Error ? err.message : "Could not join the watch party.");
      }
    }
    void join();
    return () => {
      live = false;
      if (pollTimer) window.clearInterval(pollTimer);
      player.removeEventListener("play", onPlay);
      player.removeEventListener("pause", onPause);
      player.removeEventListener("seeked", onSeeked);
      player.removeEventListener("timeupdate", onTime);
    };
  }, [signedIn, watchPartyEpisodeId, watchPartyId]);

  useEffect(() => {
    const onFullscreen = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => document.removeEventListener("fullscreenchange", onFullscreen);
  }, []);

  useEffect(() => {
    return () => save(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref]);

  function changeQuality(index: number) {
    const video = videoRef.current;
    if (!video) return;
    pendingQuality.current = { time: video.currentTime, play: !video.paused };
    attemptedSourceIds.current.clear();
    save(true);
    setSourceIndex(index);
    setError("");
    setSourceNotice("");
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await shellRef.current?.requestFullscreen();
    } catch {
      /* The browser can deny fullscreen without a direct user gesture. */
    }
  }

  if (!signedIn) {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center" data-testid="player-sign-in">
        <p className="display text-xl">Sign in to watch this episode.</p>
        <p className="mt-2 text-[0.78rem] text-[#8b8b9e]">Published videos are readable by signed-in users only.</p>
        <Link href={`/login?next=/anime/${animeId}/watch?ep=${episodeNumber}`} className="btn btn-primary btn-sm mt-4">Sign in</Link>
      </div>
    );
  }

  if (!source) {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center" data-testid="player-no-source">
        <TriangleAlert className="mx-auto h-6 w-6 text-[#fbbf24]" />
        <p className="display mt-3 text-xl">No playable source yet.</p>
        <p className="mx-auto mt-2 max-w-md text-[0.78rem] leading-relaxed text-[#8b8b9e]">
          This episode has no uploaded file or external stream URL. The owner can add a source in the content admin.
        </p>
      </div>
    );
  }

  return (
    <div ref={shellRef} className="overflow-hidden rounded-2xl border border-white/[0.09] bg-black" data-testid="server-player">
      <video
        ref={videoRef}
        className="aspect-video w-full bg-black"
        controls
        playsInline
        preload="metadata"
        poster=""
        data-testid="server-video"
        onPlay={() => {
          setPaused(false);
          save(true);
          if (!countedPlay.current) {
            countedPlay.current = true;
            recordActivity("play", `episode:${ref}`);
          }
        }}
        onPause={() => setPaused(true)}
        onVolumeChange={(event) => setMuted(event.currentTarget.muted)}
      >
        {subtitleUrl ? <track key={subtitleUrl} kind="subtitles" src={subtitleUrl} srcLang="en" label="English subtitles" default /> : null}
      </video>
      <audio ref={audioRef} className="hidden" preload="auto" />
      <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.07] bg-[#07080d] px-3 py-2">
        <span className="text-[0.66rem] text-[#8b8b9e]">{animeTitle} · EP {episodeNumber}</span>
        {dubAudioUrl ? (
          <label className="flex items-center gap-1.5 text-[0.66rem] text-[#b9b9c9]">
            Audio
            <select
              className="select !py-1 text-[0.68rem]"
              value={dub ? "dub" : "original"}
              onChange={(event) => setDub(event.target.value === "dub")}
              data-testid="audio-track"
            >
              <option value="original">Original</option>
              <option value="dub">English dub</option>
            </select>
          </label>
        ) : null}
        {subtitleUrl ? <span className="chip !px-2 !py-0.5 text-[0.58rem]" data-testid="subtitle-track">CC · English</span> : null}
        <button
          type="button"
          className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[0.64rem] font-medium text-[#d4d4e2] hover:bg-white/[0.09]"
          data-testid="sp-play"
          onClick={() => {
            const video = videoRef.current;
            if (!video) return;
            if (video.paused) void video.play().catch(() => undefined);
            else video.pause();
          }}
        >
          {paused ? "Play" : "Pause"}
        </button>
        <button
          type="button"
          className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[0.64rem] font-medium text-[#d4d4e2] hover:bg-white/[0.09]"
          data-testid="sp-back"
          onClick={() => {
            const video = videoRef.current;
            if (video) video.currentTime = Math.max(0, video.currentTime - 10);
          }}
        >
          −10s
        </button>
        <button
          type="button"
          className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[0.64rem] font-medium text-[#d4d4e2] hover:bg-white/[0.09]"
          data-testid="sp-forward"
          onClick={() => {
            const video = videoRef.current;
            if (!video) return;
            const end = Number.isFinite(video.duration) ? video.duration : video.currentTime + 10;
            video.currentTime = Math.min(end, video.currentTime + 10);
          }}
        >
          +10s
        </button>
        <button
          type="button"
          className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[0.64rem] font-medium text-[#d4d4e2] hover:bg-white/[0.09]"
          data-testid="sp-mute"
          aria-pressed={muted}
          onClick={() => {
            const video = videoRef.current;
            if (!video) return;
            video.muted = !video.muted;
            setMuted(video.muted);
          }}
        >
          {muted ? "Unmute" : "Mute"}
        </button>
        <button
          type="button"
          className="icon-btn h-7 border-0 px-2 text-[0.64rem]"
          data-testid="player-skip-intro"
          aria-label="Skip intro"
          onClick={() => {
            const video = videoRef.current;
            if (!video || !Number.isFinite(video.duration) || video.duration <= 110) return;
            if (video.currentTime < 88) video.currentTime = 88;
          }}
        >
          Skip intro
        </button>
        {sources.length > 1 ? (
          <label className="ml-auto flex items-center gap-1.5 text-[0.66rem] text-[#b9b9c9]">
            <Gauge size={12} /> Quality
            <select
              className="select !py-1 text-[0.68rem]"
              value={sourceIndex}
              onChange={(event) => changeQuality(Number(event.target.value))}
              data-testid="quality-select"
            >
              {sources.map((item, index) => (
                <option key={item.id} value={index}>{item.quality}</option>
              ))}
            </select>
          </label>
        ) : (
          <span className="ml-auto text-[0.62rem] text-[#61627a]">Original quality</span>
        )}
        <span className="text-[0.62rem] tabular-nums text-[#71728a]">{fmt(current)} / {fmt(duration)}</span>
        <button
          type="button"
          className="icon-btn h-7 w-7 border-0"
          onClick={() => void toggleFullscreen()}
          aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
          data-testid="player-fullscreen"
        >
          {fullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
        </button>
      </div>
      {watchPartyId && (
        <p className="border-t border-white/[0.06] px-3 py-2 text-[0.66rem] text-[#c9c9d8]" role={partyError ? "status" : undefined} data-testid="watch-party-sync-status">
          {partyError || (partyRole === "host" ? "Watch party live · you control playback." : partyRole === "guest" ? "Watch party live · following the host." : "Connecting to watch party…")}
        </p>
      )}
      {resumeNotice && (
        <p className="border-t border-white/[0.06] px-3 py-2 text-[0.68rem] text-[#c9c9d8]" data-testid="resume-notice">
          <Play size={11} className="mr-1 inline" /> {resumeNotice}
        </p>
      )}
      {error && (
        <div className="flex items-center gap-2 border-t border-rose-300/20 bg-rose-300/10 px-3 py-2 text-[0.7rem] text-rose-100" data-testid="player-error">
          <TriangleAlert size={13} /> {error}
          <button className="ml-auto inline-flex items-center gap-1 text-[#fecdd3]" onClick={() => {
            const video = videoRef.current;
            if (!video) return;
            attemptedSourceIds.current.clear();
            setError("");
            setAttempt((value) => value + 1);
          }}><RotateCcw size={11} /> Retry</button>
        </div>
      )}
      {sourceNotice && (
        <p className="border-t border-white/[0.06] px-3 py-2 text-[0.68rem] text-[#c9c9d8]" role="status" data-testid="source-fallback-notice">
          {sourceNotice}
        </p>
      )}
    </div>
  );
}
