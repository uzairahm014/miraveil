"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Hls from "hls.js";
import { recordActivity } from "@/lib/activity-client";
import {
  Captions,
  Download,
  ExternalLink,
  Gauge,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  Settings,
  SkipForward,
  TriangleAlert,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";

type Source = { kind: "local" | "hls"; url: string; label: string };
type HlsRetryMode = "network" | "media" | "restart" | null;
type AudioTrackMetadata = { language?: string; lang?: string; label?: string; name?: string; enabled?: boolean };
type AudioTrackIndices = { japanese: number | null; english: number | null };
type AudioTrackListLike = { length: number; [index: number]: AudioTrackMetadata };

const EMPTY_AUDIO_TRACKS: AudioTrackIndices = { japanese: null, english: null };

function findLanguageTracks(tracks: AudioTrackMetadata[]): AudioTrackIndices {
  let japanese: number | null = null;
  let english: number | null = null;
  for (const [index, track] of tracks.entries()) {
    const language = (track.language ?? track.lang ?? "").trim().toLowerCase().replaceAll("_", "-");
    const label = `${track.label ?? ""} ${track.name ?? ""}`.trim().toLowerCase();
    if (japanese === null && (/^(ja|jpn)(?:-|$)/.test(language) || /japanese/.test(label))) japanese = index;
    if (english === null && (/^(en|eng)(?:-|$)/.test(language) || /english/.test(label))) english = index;
  }
  return { japanese, english };
}

function fmt(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return h > 0 ? `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}` : `${m}:${s.toString().padStart(2, "0")}`;
}

function srtToVtt(input: string) {
  const body = input
    .replace(/\r+/g, "")
    .replace(/^\uFEFF/, "")
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
  return `WEBVTT\n\n${body}`;
}

function authorisedHlsUrl(input: string): string | null {
  try {
    const url = new URL(input.trim(), window.location.origin);
    const localHttp = url.protocol === "http:" && url.origin === window.location.origin;
    if ((url.protocol !== "https:" && !localHttp) || url.username || url.password || !/\.m3u8$/i.test(url.pathname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

function officialYoutubeVideoId(input: string | null): string | null {
  if (!input) return null;
  try {
    const url = new URL(input);
    const hostname = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || !["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtube-nocookie.com"].includes(hostname)) {
      return null;
    }
    const segments = url.pathname.split("/").filter(Boolean);
    const candidate = hostname === "youtu.be"
      ? segments[0]
      : url.pathname === "/watch"
        ? url.searchParams.get("v")
        : ["embed", "shorts", "live"].includes(segments[0] ?? "")
          ? segments[1]
          : null;
    return candidate && /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export default function Player({
  animeId,
  animeTitle,
  episodeIndex,
  episodeTitle,
  resume,
  nextHref,
  officialUrl,
  officialSite,
  signedIn,
  providers,
}: {
  animeId: number;
  animeTitle: string;
  episodeIndex: number;
  episodeTitle: string;
  resume: number;
  nextHref: string | null;
  officialUrl: string | null;
  officialSite: string | null;
  signedIn: boolean;
  providers: { site: string; url: string }[];
}) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const sourceRef = useRef<Source | null>(null);
  const localUrls = useRef<string[]>([]);
  const lastSave = useRef(0);
  const countedPlay = useRef(false);

  const [source, setSource] = useState<Source | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [levels, setLevels] = useState<{ index: number; label: string }[]>([]);
  const [level, setLevel] = useState(-1);
  const [subtitleName, setSubtitleName] = useState<string | null>(null);
  const [subtitleUrl, setSubtitleUrl] = useState<string | null>(null);
  const [subtitleLanguage, setSubtitleLanguage] = useState<"" | "en" | "ja" | "other">("");
  const [audioTrackIndices, setAudioTrackIndices] = useState<AudioTrackIndices>(EMPTY_AUDIO_TRACKS);
  const [audioMode, setAudioMode] = useState<"sub" | "dub" | null>(null);
  const preferredAudioRef = useRef<"sub" | "dub" | null>(null);
  const [showResume, setShowResume] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [hlsInput, setHlsInput] = useState("");
  const [hlsRetryMode, setHlsRetryMode] = useState<HlsRetryMode>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [nextIn, setNextIn] = useState<number | null>(null);
  const [skipIntro, setSkipIntro] = useState(85);
  const [skipOutro, setSkipOutro] = useState(90);
  const [showSourceOptions, setShowSourceOptions] = useState(false);

  sourceRef.current = source;
  const youtubeVideoId = officialYoutubeVideoId(officialUrl);

  const saveProgress = useCallback(
    (force = false) => {
      const video = videoRef.current;
      if (!video || !video.duration || !Number.isFinite(video.duration)) return;
      const now = Date.now();
      if (!force && now - lastSave.current < 8000) return;
      lastSave.current = now;
      const payload = {
        kind: "episode",
        ref: `${animeId}:${episodeIndex}`,
        label: `${animeTitle} — ${episodeTitle}`,
        position: video.currentTime,
        duration: video.duration,
      };
      try {
        localStorage.setItem(
          "miraveil.resume",
          JSON.stringify({ ...JSON.parse(localStorage.getItem("miraveil.resume") ?? "{}"), [payload.ref]: payload }),
        );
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
    },
    [animeId, animeTitle, episodeIndex, episodeTitle, signedIn],
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    video.pause();
    video.removeAttribute("src");
    video.load();
    setLevels([]);
    setLevel(-1);
    setError(null);
    setCurrent(0);
    setDuration(0);
    setPlaying(false);
    setAudioTrackIndices(EMPTY_AUDIO_TRACKS);
    setAudioMode(null);
    setHlsRetryMode(null);

    if (!source) return;

    if (source.kind === "hls") {
      if (Hls.isSupported()) {
        const hls = new Hls({ enableWorker: true, lowLatencyMode: true, backBufferLength: 90 });
        hlsRef.current = hls;
        const updateAudioTracks = () => {
          setAudioTrackIndices(findLanguageTracks(hls.audioTracks.map((track) => ({ lang: track.lang, name: track.name }))));
        };
        hls.attachMedia(video);
        hls.loadSource(source.url);
        hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, updateAudioTracks);
        hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
          updateAudioTracks();
          setLevels(data.levels.map((item, index) => ({ index, label: `${item.height || "?"}p${item.bitrate ? ` · ${Math.round(item.bitrate / 1000)}k` : ""}` })));
          void video.play().catch(() => undefined);
        });
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (!data.fatal) return;
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            setHlsRetryMode("network");
            setError("The HLS source did not respond. Check the URL, CORS rules or your connection, then retry.");
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            setHlsRetryMode("media");
            setError("The stream has a media error. Retry to recover the decoder.");
          } else {
            setHlsRetryMode("restart");
            setError("This HLS stream cannot be played by this browser.");
          }
        });
      } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
        setHlsRetryMode("restart");
        video.src = source.url;
      } else {
        setError("This browser does not support HLS. Try a Chrome-based browser or an MP4 file.");
      }
    } else {
      video.src = source.url;
      void video.play().catch(() => undefined);
    }

    return () => {
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, [source]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onTime = () => {
      setCurrent(video.currentTime);
      if (video.duration && video.currentTime > 0) saveProgress();
    };
    const onMeta = () => {
      setDuration(video.duration || 0);
      if (sourceRef.current?.kind !== "hls") {
        const tracks = (video as HTMLVideoElement & { audioTracks?: AudioTrackListLike }).audioTracks;
        const metadata = tracks ? Array.from({ length: tracks.length }, (_, index) => tracks[index]) : [];
        setAudioTrackIndices(findLanguageTracks(metadata));
      }
      const saved = resume > 10 ? resume : 0;
      if (saved && video.duration > saved + 20) {
        setShowResume(true);
        video.currentTime = saved;
      }
    };
    const onPlay = () => {
      setPlaying(true);
      if (!countedPlay.current) {
        countedPlay.current = true;
        recordActivity("play", `anime:${animeId}:episode:${episodeIndex}`);
      }
    };
    const onPause = () => {
      setPlaying(false);
      saveProgress(true);
    };
    const onEnded = () => {
      setPlaying(false);
      saveProgress(true);
      if (nextHref) {
        setNextIn(5);
      }
    };
    const onError = () => {
      if (sourceRef.current?.kind === "hls" && hlsRef.current) return;
      setError("The video could not be loaded. Retry, or choose another file or source.");
    };
    const onVolume = () => {
      setVolume(video.volume);
      setMuted(video.muted);
    };

    video.addEventListener("timeupdate", onTime);
    video.addEventListener("loadedmetadata", onMeta);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("ended", onEnded);
    video.addEventListener("error", onError);
    video.addEventListener("volumechange", onVolume);
    return () => {
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("loadedmetadata", onMeta);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("error", onError);
      video.removeEventListener("volumechange", onVolume);
    };
  }, [resume, nextHref, saveProgress, animeId, episodeIndex]);

  useEffect(() => {
    if (nextIn === null) return;
    if (nextIn <= 0 && nextHref) {
      router.push(nextHref);
      return;
    }
    const timer = setTimeout(() => setNextIn((value) => (value === null ? null : value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [nextIn, nextHref, router]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      const video = videoRef.current;
      if (!video || !sourceRef.current) return;
      switch (event.key.toLowerCase()) {
        case " ":
        case "k":
          event.preventDefault();
          if (video.paused) void video.play();
          else video.pause();
          break;
        case "arrowright":
          event.preventDefault();
          video.currentTime = Math.min(video.duration || 0, video.currentTime + 5);
          break;
        case "arrowleft":
          event.preventDefault();
          video.currentTime = Math.max(0, video.currentTime - 5);
          break;
        case "arrowup":
          event.preventDefault();
          video.volume = Math.min(1, video.volume + 0.08);
          break;
        case "arrowdown":
          event.preventDefault();
          video.volume = Math.max(0, video.volume - 0.08);
          break;
        case "m":
          video.muted = !video.muted;
          break;
        case "f":
          void toggleFullscreen();
          break;
        case "p":
          void togglePip();
          break;
        case "s":
          video.currentTime = Math.min(video.duration || 0, video.currentTime + 85);
          break;
        default:
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      for (const url of localUrls.current) URL.revokeObjectURL(url);
      if (videoRef.current) {
        const video = videoRef.current;
        if (video.duration) {
          const payload = {
            kind: "episode",
            ref: `${animeId}:${episodeIndex}`,
            label: `${animeTitle} — ${episodeTitle}`,
            position: video.currentTime,
            duration: video.duration,
          };
          if (signedIn) {
            fetch("/api/progress", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify(payload),
              keepalive: true,
            }).catch(() => undefined);
          }
        }
      }
    };
  }, [animeId, animeTitle, episodeIndex, episodeTitle, signedIn]);

  useEffect(() => {
    function onChange() {
      setFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  function pickFile(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      setError("Choose a video file (MP4, WebM, MOV or MKV).");
      return;
    }
    const url = URL.createObjectURL(file);
    localUrls.current.push(url);
    setSource({ kind: "local", url, label: file.name });
    setSubtitleName(null);
    setSubtitleUrl(null);
    setSubtitleLanguage("");
    setShowResume(false);
  }

  function retryPlayback() {
    const video = videoRef.current;
    if (!video) return;
    setError(null);
    const hls = hlsRef.current;
    if (source?.kind === "hls" && hls) {
      if (hlsRetryMode === "media") hls.recoverMediaError();
      else if (hlsRetryMode === "restart") {
        hls.destroy();
        hlsRef.current = null;
        setSource((currentSource) => currentSource ? { ...currentSource } : null);
        return;
      } else hls.startLoad();
      setHlsRetryMode(null);
      void video.play().catch(() => undefined);
      return;
    }
    video.load();
    void video.play().catch(() => undefined);
  }

  async function pickSubtitle(file: File | null) {
    if (!file) return;
    try {
      const text = await file.text();
      const isVtt = file.name.toLowerCase().endsWith(".vtt");
      const blob = new Blob([isVtt ? text : srtToVtt(text)], { type: "text/vtt" });
      const url = URL.createObjectURL(blob);
      localUrls.current.push(url);
      setSubtitleUrl(url);
      setSubtitleName(file.name);
      setNotice(`Subtitle loaded: ${file.name}`);
      const video = videoRef.current;
      if (video) {
        const tracks = video.textTracks;
        for (let i = 0; i < tracks.length; i++) tracks[i].mode = "showing";
      }
    } catch {
      setError("The subtitle file could not be read. Use .vtt or .srt.");
    }
  }

  async function toggleFullscreen() {
    const shell = shellRef.current;
    if (!shell) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await shell.requestFullscreen();
    } catch {
      setNotice("Fullscreen was blocked by the browser.");
    }
  }

  async function togglePip() {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    } catch {
      setNotice("Picture-in-picture is not available for this source in this browser.");
    }
  }

  const progressPct = duration > 0 ? (current / duration) * 100 : 0;
  const hasSource = Boolean(source);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("miraveil.audio");
      if (saved === "sub" || saved === "dub") preferredAudioRef.current = saved;
    } catch {
      /* storage may be blocked */
    }
  }, []);

  useEffect(() => {
    const hasEnglishSubtitles = Boolean(subtitleUrl && subtitleLanguage === "en");
    setAudioMode((current) => {
      if (current === "dub" && audioTrackIndices.english !== null) return current;
      if (current === "sub" && audioTrackIndices.japanese !== null && hasEnglishSubtitles) return current;
      if (current === "dub" || current === "sub") return null;
      if (preferredAudioRef.current === "dub" && audioTrackIndices.english !== null) return "dub";
      if (preferredAudioRef.current === "sub" && audioTrackIndices.japanese !== null && hasEnglishSubtitles) return "sub";
      if (hasEnglishSubtitles && audioTrackIndices.japanese !== null) return "sub";
      return null;
    });
  }, [audioTrackIndices, subtitleLanguage, subtitleUrl]);

  useEffect(() => {
    if (!audioMode) return;
    const index = audioMode === "dub" ? audioTrackIndices.english : audioTrackIndices.japanese;
    if (index === null) return;

    if (source?.kind === "hls" && hlsRef.current) {
      hlsRef.current.audioTrack = index;
    } else {
      const video = videoRef.current as (HTMLVideoElement & { audioTracks?: AudioTrackListLike }) | null;
      const tracks = video?.audioTracks;
      if (tracks) {
        for (let i = 0; i < tracks.length; i += 1) tracks[i].enabled = i === index;
      }
    }

    const textTracks = videoRef.current?.textTracks;
    if (textTracks) {
      for (let i = 0; i < textTracks.length; i += 1) {
        textTracks[i].mode = audioMode === "sub" && subtitleLanguage === "en" ? "showing" : "disabled";
      }
    }
  }, [audioMode, audioTrackIndices, source, subtitleLanguage]);

  function pickAudio(next: "sub" | "dub") {
    setAudioMode(next);
    preferredAudioRef.current = next;
    try {
      localStorage.setItem("miraveil.audio", next);
    } catch {
      /* storage may be blocked */
    }
  }

  return (
    <div ref={shellRef} className="group relative overflow-hidden rounded-2xl border border-white/[0.09] bg-black">
      {!hasSource && youtubeVideoId && !showSourceOptions && (
        <div className="aspect-video w-full bg-black" data-testid="official-youtube-player">
          <iframe
            className="h-full w-full"
            src={`https://www.youtube-nocookie.com/embed/${youtubeVideoId}?playsinline=1&rel=0`}
            title={`${animeTitle} — ${episodeTitle}`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>
      )}
      <video
        ref={videoRef}
        className={youtubeVideoId && !source && !showSourceOptions ? "hidden" : "aspect-video w-full bg-black"}
        controls
        playsInline
        muted={muted}
        poster=""
        crossOrigin="anonymous"
        onClick={() => {
          const video = videoRef.current;
          if (!video || !source) return;
          if (video.paused) void video.play();
          else video.pause();
        }}
      >
        {subtitleUrl && (
          <track
            key={subtitleUrl}
            kind="subtitles"
            src={subtitleUrl}
            srcLang={subtitleLanguage || "und"}
            label={`${subtitleLanguage === "en" ? "English" : subtitleLanguage === "ja" ? "Japanese" : subtitleLanguage === "other" ? "Other language" : "Unspecified language"} · ${subtitleName ?? "User subtitles"}`}
            default
          />
        )}
      </video>

      {hasSource &&
        ((audioTrackIndices.japanese !== null && subtitleUrl && subtitleLanguage === "en") ||
          audioTrackIndices.english !== null) && (
          <div className="flex items-center gap-1.5 border-t border-white/10 bg-black/70 px-3 py-2" data-testid="audio-switch">
            <span className="mr-1 text-[0.62rem] text-[#71728a]">Audio</span>
            {audioTrackIndices.japanese !== null && subtitleUrl && subtitleLanguage === "en" && (
              <button
                type="button"
                onClick={() => pickAudio("sub")}
                className={`rounded-full px-2.5 py-1 text-[0.66rem] font-medium ${audioMode === "sub" ? "bg-white text-black" : "text-[#a6a6b8] hover:text-white"}`}
                aria-pressed={audioMode === "sub" || undefined}
                data-testid="audio-sub"
              >
                SUB · JP + EN CC
              </button>
            )}
            {audioTrackIndices.english !== null && (
              <button
                type="button"
                onClick={() => pickAudio("dub")}
                className={`rounded-full px-2.5 py-1 text-[0.66rem] font-medium ${audioMode === "dub" ? "bg-white text-black" : "text-[#a6a6b8] hover:text-white"}`}
                aria-pressed={audioMode === "dub" || undefined}
                data-testid="audio-dub"
              >
                DUB · English
              </button>
            )}
          </div>
        )}

      {!hasSource && (!youtubeVideoId || showSourceOptions) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[radial-gradient(circle_at_50%_35%,rgba(139,92,246,0.24),rgba(5,5,10,0.96)_62%)] p-5 text-center">
          <span className="chip chip-accent">Player ready</span>
          <div>
            <p className="display text-[clamp(1.3rem,3vw,2rem)]">Play a copy you own.</p>
            <p className="mx-auto mt-2 max-w-md text-[0.76rem] leading-relaxed text-[#a6a6b8]">
              Miraveil does not embed unlicensed streams. Use the official provider link, or load a video file or HLS URL
              you have the rights to watch.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {youtubeVideoId && showSourceOptions && (
              <button type="button" className="btn" onClick={() => setShowSourceOptions(false)}>
                Back to official episode
              </button>
            )}
            <label className="btn btn-primary cursor-pointer">
              <Upload size={14} /> Choose a video
              <input type="file" accept="video/*" className="sr-only" onChange={(event) => pickFile(event.target.files?.[0] ?? null)} />
            </label>
            <button
              className="btn"
              onClick={() => setSource({ kind: "local", url: "/clips/aurora-drift.mp4", label: "Miraveil demo clip" })}
            >
              <Play size={13} /> Try the demo clip
            </button>
            {officialUrl && (
              <a href={officialUrl} target="_blank" rel="noopener noreferrer" className="btn">
                <ExternalLink size={13} /> Open on {officialSite ?? "provider"}
              </a>
            )}
          </div>
          <form
            className="mt-1 flex w-full max-w-md gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!hlsInput.trim()) return;
              const url = authorisedHlsUrl(hlsInput);
              if (!url) {
                setError("Enter an HTTPS HLS manifest ending in .m3u8 (or a same-site HTTP URL) that you are authorised to play.");
                return;
              }
              setError(null);
              setSource({ kind: "hls", url, label: "Authorised HLS stream" });
              setSubtitleName(null);
              setSubtitleUrl(null);
              setSubtitleLanguage("");
            }}
          >
            <input
              className="input"
              placeholder="Paste an authorised HLS (.m3u8) URL"
              value={hlsInput}
              onChange={(event) => setHlsInput(event.target.value)}
            />
            <button className="btn shrink-0" type="submit">Load</button>
          </form>
          {error && <p className="max-w-md text-left text-[0.68rem] text-rose-200" role="alert">{error}</p>}
        </div>
      )}

      {!hasSource && youtubeVideoId && !showSourceOptions && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-black px-3 py-2.5">
          <p className="text-[0.67rem] text-[#a6a6b8]">Official YouTube episode embedded in the player.</p>
          <div className="flex flex-wrap gap-2">
            {officialUrl && (
              <a href={officialUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm">
                <ExternalLink size={12} /> Open on {officialSite ?? "YouTube"}
              </a>
            )}
            <button type="button" className="btn btn-sm" onClick={() => setShowSourceOptions(true)}>
              Load my own video or stream
            </button>
          </div>
        </div>
      )}

      {hasSource && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 bg-gradient-to-b from-black/80 to-transparent p-4 opacity-0 transition-opacity group-hover:opacity-100">
            <div className="pointer-events-auto">
              <p className="text-[0.85rem] font-medium">{animeTitle}</p>
              <p className="text-[0.68rem] text-[#b9b9c9]">{episodeTitle}</p>
            </div>
            {officialUrl && (
              <a
                href={officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="pointer-events-auto chip bg-black/60"
              >
                Official: {officialSite ?? "provider"} <ExternalLink size={10} />
              </a>
            )}
          </div>

          {!playing && (
            <button
              className="absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/50 backdrop-blur transition-transform hover:scale-105"
              onClick={() => void videoRef.current?.play()}
              aria-label="Play"
            >
              <Play size={24} fill="white" />
            </button>
          )}

          {showResume && (
            <div className="absolute bottom-24 left-4 right-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-black/80 p-3 backdrop-blur">
              <p className="text-[0.75rem]">Resume from {fmt(current)}?</p>
              <div className="flex gap-2">
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    setShowResume(false);
                    if (videoRef.current) videoRef.current.currentTime = 0;
                  }}
                >
                  Start over
                </button>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setShowResume(false);
                    void videoRef.current?.play();
                  }}
                >
                  Resume
                </button>
              </div>
            </div>
          )}

          {nextIn !== null && nextHref && (
            <div className="absolute right-4 top-16 flex items-center gap-2 rounded-xl border border-white/15 bg-black/80 p-3 backdrop-blur">
              <span className="text-[0.72rem]">Next episode in {nextIn}s</span>
              <button className="btn btn-sm" onClick={() => setNextIn(null)}>Cancel</button>
            </div>
          )}

          {error && (
            <div className="absolute inset-0 grid place-items-center bg-black/85 p-5 text-center">
              <div className="max-w-md">
                <TriangleAlert size={20} className="mx-auto text-[#fbbf24]" />
                <p className="mt-2 text-[0.9rem] font-medium">Playback problem</p>
                <p className="mt-1.5 text-[0.76rem] leading-relaxed text-[#a6a6b8]">{error}</p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <button
                    className="btn btn-sm"
                    onClick={retryPlayback}
                  >
                    <RotateCcw size={12} /> Retry
                  </button>
                  <label className="btn btn-sm cursor-pointer">
                    <Upload size={12} /> Another file
                    <input type="file" accept="video/*" className="sr-only" onChange={(event) => pickFile(event.target.files?.[0] ?? null)} />
                  </label>
                  {officialUrl && (
                    <a href={officialUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm">
                      <ExternalLink size={12} /> Official link
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/60 to-transparent px-3 pb-2.5 pt-8 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={current}
              onChange={(event) => {
                const video = videoRef.current;
                if (video) video.currentTime = Number(event.target.value);
              }}
              className="w-full cursor-pointer"
              style={{ background: `linear-gradient(90deg, var(--t-accent-2) ${progressPct}%, rgba(255,255,255,0.16) ${progressPct}%)` }}
              aria-label="Seek"
            />

            <div className="mt-1.5 flex items-center gap-1.5">
              <button
                className="icon-btn h-8 w-8 border-0"
                onClick={() => {
                  const video = videoRef.current;
                  if (!video) return;
                  if (video.paused) void video.play();
                  else video.pause();
                }}
                aria-label={playing ? "Pause" : "Play"}
              >
                {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
              </button>
              <button
                className="icon-btn h-8 w-8 border-0"
                onClick={() => {
                  const video = videoRef.current;
                  if (video) video.currentTime = Math.min(duration, video.currentTime + 10);
                }}
                aria-label="Forward 10 seconds"
              >
                <SkipForward size={15} />
              </button>

              {duration > skipOutro && current < skipIntro && current > 15 && (
                <button
                  className="btn btn-sm border-white/25 bg-black/40"
                  onClick={() => {
                    if (videoRef.current) videoRef.current.currentTime = Math.min(skipIntro, duration);
                  }}
                >
                  Skip intro
                </button>
              )}
              {duration > skipOutro && current > duration - skipOutro - 20 && current < duration - 2 && (
                <button
                  className="btn btn-sm border-white/25 bg-black/40"
                  onClick={() => {
                    if (videoRef.current) videoRef.current.currentTime = Math.max(0, duration - 2);
                  }}
                >
                  Skip outro
                </button>
              )}

              <span className="ml-1 hidden text-[0.65rem] tabular-nums text-[#c9c9d8] sm:block">
                {fmt(current)} / {fmt(duration)}
              </span>

              <div className="ml-auto flex items-center gap-1.5">
                <button
                  className="icon-btn h-8 w-8 border-0"
                  onClick={() => {
                    const video = videoRef.current;
                    if (video) video.muted = !video.muted;
                  }}
                  aria-label={muted ? "Unmute" : "Mute"}
                >
                  {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={muted ? 0 : volume}
                  onChange={(event) => {
                    const video = videoRef.current;
                    if (video) {
                      video.volume = Number(event.target.value);
                      video.muted = Number(event.target.value) === 0;
                    }
                  }}
                  className="hidden w-16 sm:block"
                  aria-label="Volume"
                />
                <button className="icon-btn h-8 w-8 border-0" onClick={() => setSettings((open) => !open)} aria-label="Player settings">
                  <Settings size={15} />
                </button>
                <button className="icon-btn h-8 w-8 border-0" onClick={togglePip} aria-label="Picture in picture">
                  <PictureInPicture2 size={15} />
                </button>
                <button className="icon-btn h-8 w-8 border-0" onClick={toggleFullscreen} aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}>
                  {fullscreen ? <Minimize size={15} /> : <Maximize size={15} />}
                </button>
              </div>
            </div>
          </div>

          {settings && (
            <div className="absolute bottom-20 right-3 z-20 w-72 rounded-xl border border-white/15 bg-[#0b0c13]/95 p-3 backdrop-blur">
              <div className="flex items-center justify-between">
                <p className="text-[0.78rem] font-medium">Player settings</p>
                <button className="text-[#8b8b9e] hover:text-white" onClick={() => setSettings(false)} aria-label="Close settings">×</button>
              </div>

              <p className="eyebrow mt-3">Speed</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => (
                  <button
                    key={rate}
                    className={`chip ${speed === rate ? "chip-accent" : ""}`}
                    onClick={() => {
                      setSpeed(rate);
                      if (videoRef.current) videoRef.current.playbackRate = rate;
                    }}
                  >
                    {rate}×
                  </button>
                ))}
              </div>

              {levels.length > 0 && (
                <>
                  <p className="eyebrow mt-3">Quality</p>
                  <select
                    className="select mt-1 w-full"
                    value={level}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      setLevel(value);
                      if (hlsRef.current) hlsRef.current.currentLevel = value;
                    }}
                  >
                    <option value={-1}>Auto</option>
                    {levels.map((item) => (
                      <option key={item.index} value={item.index}>{item.label}</option>
                    ))}
                  </select>
                </>
              )}

              <p className="eyebrow mt-3">Subtitles</p>
              <select
                className="select mt-1 w-full"
                value={subtitleLanguage}
                onChange={(event) => setSubtitleLanguage(event.target.value as "" | "en" | "ja" | "other")}
                aria-label="Subtitle language"
                data-testid="subtitle-language"
              >
                <option value="">Choose subtitle language</option>
                <option value="en">English</option>
                <option value="ja">Japanese</option>
                <option value="other">Other</option>
              </select>
              <label className="btn btn-sm mt-1 w-full cursor-pointer">
                <Captions size={13} /> {subtitleName ? subtitleName.slice(0, 24) : "Load .vtt or .srt"}
                <input type="file" accept=".vtt,.srt,text/vtt" className="sr-only" onChange={(event) => void pickSubtitle(event.target.files?.[0] ?? null)} />
              </label>
              {subtitleUrl && (
                <button
                  className="mt-1 w-full text-left text-[0.65rem] text-[#8b8b9e] hover:text-white"
                  onClick={() => {
                    setSubtitleName(null);
                    setSubtitleUrl(null);
                    setSubtitleLanguage("");
                  }}
                >
                  Turn subtitles off
                </button>
              )}

              <div className="mt-3 grid grid-cols-2 gap-2">
                <label className="text-[0.65rem]">
                  Skip intro (s)
                  <input
                    type="number"
                    min={0}
                    max={600}
                    className="input mt-1 py-1"
                    value={skipIntro}
                    onChange={(event) => setSkipIntro(Math.max(0, Number(event.target.value) || 0))}
                  />
                </label>
                <label className="text-[0.65rem]">
                  Skip outro (s)
                  <input
                    type="number"
                    min={0}
                    max={600}
                    className="input mt-1 py-1"
                    value={skipOutro}
                    onChange={(event) => setSkipOutro(Math.max(0, Number(event.target.value) || 0))}
                  />
                </label>
              </div>

              <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-2 text-[0.63rem] text-[#8b8b9e]">
                <Gauge size={12} /> {source?.label ?? "No source"} · {level === -1 ? "Auto quality" : "Manual quality"}
              </div>
              <p className="mt-1 text-[0.6rem] text-[#61627a]">
                Audio tracks come from the file or stream. Official subtitles are not copied. Miraveil never labels SUB as DUB.
              </p>
            </div>
          )}

          <div className="mt-1 hidden items-center gap-2 px-3 pb-2 text-[0.6rem] text-[#61627a] sm:flex">
            <span>Space play</span><span>← → 5s</span><span>J/L 10s</span><span>F fullscreen</span><span>M mute</span><span>P PiP</span>
          </div>
        </>
      )}

      {notice && (
        <div className="absolute bottom-3 left-3 z-30 flex items-center gap-2 rounded-lg border border-white/15 bg-black/85 px-3 py-2 text-[0.7rem] backdrop-blur">
          {notice}
          <button onClick={() => setNotice(null)} className="text-[#8b8b9e] hover:text-white" aria-label="Dismiss">×</button>
        </div>
      )}

      {hasSource && (
        <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.07] bg-[#07080d] px-3 py-2">
          <label className="btn btn-sm cursor-pointer">
            <Upload size={12} /> Load another file
            <input type="file" accept="video/*" className="sr-only" onChange={(event) => pickFile(event.target.files?.[0] ?? null)} />
          </label>
          {signedIn ? (
            <span className="text-[0.65rem] text-[#71728a]">Progress saves to your account as it plays.</span>
          ) : (
            <span className="text-[0.65rem] text-[#71728a]">
              <Link href={`/login?next=/anime/${animeId}/watch`} className="text-[color:var(--t-accent-2)]">Sign in</Link> to sync progress.
            </span>
          )}
          {officialUrl && (
            <a href={officialUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm ml-auto">
              <ExternalLink size={12} /> Official stream
            </a>
          )}
          {providers.length > 0 && !officialUrl && (
            <a href={providers[0].url} target="_blank" rel="noopener noreferrer" className="btn btn-sm ml-auto">
              <ExternalLink size={12} /> {providers[0].site}
            </a>
          )}
          {source && source.kind === "local" && (
            <button
              className="btn btn-sm"
              onClick={() => {
                const video = videoRef.current;
                if (!video) return;
                const link = document.createElement("a");
                link.href = source.url;
                link.download = source.label;
                link.click();
              }}
            >
              <Download size={12} /> Save file
            </button>
          )}
        </div>
      )}
    </div>
  );
}
