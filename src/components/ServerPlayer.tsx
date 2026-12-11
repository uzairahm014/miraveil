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
  episodeTitle,
  sources,
  resume,
  signedIn,
  subtitleUrl,
  dubAudioUrl,
}: {
  animeId: number;
  animeTitle: string;
  episodeNumber: number;
  episodeTitle: string;
  sources: PlayerSource[];
  resume: number;
  signedIn: boolean;
  subtitleUrl?: string | null;
  dubAudioUrl?: string | null;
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
  const [sourceIndex, setSourceIndex] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [dub, setDub] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [error, setError] = useState("");
  const [resumeNotice, setResumeNotice] = useState("");
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const source = sources[sourceIndex] ?? null;
  const ref = `${animeId}:${episodeNumber}`;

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
          setError(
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
      setError(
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
    save(true);
    setSourceIndex(index);
    setError("");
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
          save(true);
          if (!countedPlay.current) {
            countedPlay.current = true;
            recordActivity("play", `episode:${ref}`);
          }
        }}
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
            setError("");
            setAttempt((value) => value + 1);
          }}><RotateCcw size={11} /> Retry</button>
        </div>
      )}
    </div>
  );
}
