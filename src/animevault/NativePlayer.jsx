"use client";

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import Hls from "hls.js";
import { Upscale4K } from "./upscale4k";
import {
  AlertTriangle,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

const PREFS_KEY = "mv:player:prefs";
const SPEED_ORDER = [1, 1.25, 1.5, 2, 0.75];
const SHORTCUTS = [
  ["Space / K", "Play or pause"],
  ["← / →", "Back or forward 5 seconds"],
  ["J / L", "Back or forward 10 seconds"],
  ["↑ / ↓", "Volume up or down"],
  ["M", "Mute or unmute"],
  ["C", "Subtitles on or off"],
  ["F", "Fullscreen"],
  ["P", "Picture in picture"],
  ["0 – 9", "Jump to 0% – 90%"],
  ["?", "Show this shortcut list"],
];

function readPrefs() {
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(PREFS_KEY) : null;
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writePrefs(patch) {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(PREFS_KEY, JSON.stringify({ ...readPrefs(), ...patch }));
  } catch {
    /* private mode or storage full: preferences stay for this session only */
  }
}

const NATIVE_CSS = `
  .np-root { position: absolute; inset: 0; background: #000; color: #fff; outline: none; overflow: hidden; user-select: none; }
  .np-root:fullscreen { width: 100vw; height: 100vh; border-radius: 0 !important; }
  .np-video { width: 100%; height: 100%; display: block; background: #000; object-fit: contain; }
  .np-video::cue { background: rgba(4, 5, 12, .78); color: #fff; font-family: Inter, system-ui, sans-serif; font-size: 1.05rem; line-height: 1.35; }
  .np-video-hidden { opacity: 0; pointer-events: none; }
  .np-upscale-canvas { position: absolute; inset: 0; z-index: 1; width: 100%; height: 100%; object-fit: contain; display: block; background: #000; }
  .np-caption { position: absolute; left: 0; right: 0; bottom: 96px; z-index: 3; padding: 0 7%; text-align: center; pointer-events: none; }
  .np-caption span { display: inline-block; padding: 2px 10px; border-radius: 4px; background: rgba(4, 5, 12, .78); color: #fff; font-family: Inter, system-ui, sans-serif; font-size: clamp(.8rem, 2.1vw, 1.3rem); line-height: 1.35; white-space: pre-line; }
  .np-4k-note { position: absolute; left: 50%; top: 58px; z-index: 4; transform: translateX(-50%); padding: 5px 12px; border-radius: 999px; border: 1px solid rgba(248,113,113,.35); background: rgba(20, 8, 12, .86); color: #fecaca; font-size: .68rem; }
  .np-center { position: absolute; inset: 0; display: grid; place-items: center; pointer-events: none; }
  .np-big-play {
    pointer-events: auto; display: grid; place-items: center; width: 78px; height: 78px; border-radius: 999px;
    border: 1px solid rgba(255,255,255,.28); background: rgba(8, 8, 18, .62); color: #fff; cursor: pointer;
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); transition: transform .18s ease, background .18s ease;
    box-shadow: 0 18px 50px rgba(0,0,0,.55), 0 0 0 8px rgba(255,255,255,.05);
  }
  .np-big-play:hover { transform: scale(1.06); background: color-mix(in srgb, var(--theme-accent, #8b5cf6) 70%, rgba(8,8,18,.8)); }
  .np-big-play svg { margin-left: 4px; }
  .np-spinner { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 14px 20px; border-radius: 16px; background: rgba(6,7,14,.62); backdrop-filter: blur(12px); font-size: .72rem; color: #d5d5e6; }
  .np-error { pointer-events: auto; max-width: 360px; text-align: center; padding: 18px 20px; border-radius: 18px; border: 1px solid rgba(248,113,113,.35); background: rgba(20, 8, 12, .86); backdrop-filter: blur(14px); }
  .np-error p { margin: 0; font-size: .8rem; line-height: 1.5; color: #fecaca; }
  .np-error button { margin-top: 12px; padding: 8px 16px; border-radius: 999px; border: 0; background: #fff; color: #08080f; font-size: .74rem; font-weight: 600; cursor: pointer; }
  .np-topbar { position: absolute; top: 0; left: 0; right: 0; z-index: 4; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 16px; background: linear-gradient(to bottom, rgba(0,0,0,.62), transparent); transition: opacity .22s ease; pointer-events: none; }
  .np-chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; border: 1px solid rgba(255,255,255,.16); background: rgba(6,7,14,.55); font-family: var(--font-display, Sora, sans-serif); font-size: .58rem; letter-spacing: .14em; text-transform: uppercase; color: #e9e9f5; backdrop-filter: blur(10px); }
  .np-chip i { width: 6px; height: 6px; border-radius: 999px; background: #34d399; box-shadow: 0 0 10px #34d399; }
  .np-controls { position: absolute; left: 0; right: 0; bottom: 0; z-index: 5; padding: 34px 14px 12px; background: linear-gradient(to top, rgba(0,0,0,.9) 12%, rgba(0,0,0,.42) 60%, transparent); transition: opacity .22s ease, transform .22s ease; }
  .np-root[data-idle="true"] .np-controls { opacity: 0; transform: translateY(6px); pointer-events: none; }
  .np-root[data-idle="true"] .np-topbar { opacity: 0; }
  .np-root[data-idle="true"] { cursor: none; }
  .np-seek-row { display: flex; align-items: center; gap: 10px; }
  .np-time { font-family: var(--font-display, Sora, monospace); font-size: .68rem; color: #d9d9e8; min-width: 42px; }
  .np-seek { flex: 1; height: 18px; margin: 0; cursor: pointer; accent-color: transparent; background: transparent; -webkit-appearance: none; appearance: none; }
  .np-seek::-webkit-slider-runnable-track { height: 5px; border-radius: 999px; background: linear-gradient(90deg, var(--theme-accent, #8b5cf6) 0%, var(--theme-accent-2, #22d3ee) var(--fill, 0%), rgba(255,255,255,.2) var(--fill, 0%)); }
  .np-seek::-moz-range-track { height: 5px; border-radius: 999px; background: rgba(255,255,255,.2); }
  .np-seek::-moz-range-progress { height: 5px; border-radius: 999px; background: linear-gradient(90deg, var(--theme-accent, #8b5cf6), var(--theme-accent-2, #22d3ee)); }
  .np-seek::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 14px; height: 14px; margin-top: -4.5px; border-radius: 999px; background: #fff; border: 0; box-shadow: 0 0 0 4px color-mix(in srgb, var(--theme-accent, #8b5cf6) 35%, transparent); }
  .np-seek::-moz-range-thumb { width: 14px; height: 14px; border: 0; border-radius: 999px; background: #fff; }
  .np-buttons { display: flex; align-items: center; gap: 6px; margin-top: 6px; flex-wrap: wrap; }
  .np-btn { display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-width: 34px; height: 34px; padding: 0 9px; border-radius: 10px; border: 1px solid transparent; background: transparent; color: #e9e9f5; font-family: var(--font-display, Sora, sans-serif); font-size: .64rem; font-weight: 600; cursor: pointer; transition: background .15s ease, border-color .15s ease, color .15s ease; }
  .np-btn:hover { background: rgba(255,255,255,.1); border-color: rgba(255,255,255,.16); color: #fff; }
  .np-btn:disabled { opacity: .35; cursor: not-allowed; }
  .np-btn-main { background: #fff; color: #08080f; border-radius: 999px; width: 38px; height: 38px; }
  .np-btn-main:hover { background: #fff; color: #08080f; filter: brightness(.92); }
  .np-btn-active { border-color: var(--theme-accent, #8b5cf6); color: var(--theme-accent-2, #22d3ee); background: color-mix(in srgb, var(--theme-accent) 16%, transparent); }
  .np-spacer { flex: 1; }
  .np-volume { width: 78px; height: 4px; accent-color: var(--theme-accent-2, #22d3ee); cursor: pointer; }
  .np-buffer { position: absolute; inset: 0; display: grid; place-items: center; pointer-events: none; z-index: 3; }
  .np-help { position: absolute; inset: 0; z-index: 9; display: grid; place-items: center; padding: 16px; background: rgba(4, 5, 12, .8); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .np-help-card { width: min(430px, 100%); max-height: 100%; overflow-y: auto; padding: 16px 18px 14px; border-radius: 18px; border: 1px solid rgba(255,255,255,.14); background: linear-gradient(160deg, #17182a, #0a0b14); box-shadow: 0 30px 80px rgba(0,0,0,.6); }
  .np-help-card:focus { outline: none; }
  .np-help-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
  .np-help-head strong { font-family: var(--font-display, Sora, sans-serif); font-size: .84rem; font-weight: 600; color: #f5f5fb; }
  .np-help-close { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 9px; border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.04); color: #d5d5e6; cursor: pointer; }
  .np-help-close:hover { color: #fff; background: rgba(255,255,255,.1); }
  .np-help-grid { display: grid; gap: 6px; }
  .np-help-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 6px 0; border-bottom: 1px solid rgba(255,255,255,.06); font-size: .72rem; color: #c9c9dc; }
  .np-help-row:last-child { border-bottom: 0; }
  .np-help-keys { flex: 0 0 auto; padding: 3px 8px; border-radius: 7px; border: 1px solid rgba(255,255,255,.14); background: rgba(255,255,255,.05); font-family: var(--font-display, Sora, monospace); font-size: .64rem; color: #f1f1f8; white-space: nowrap; }
  .np-help-note { margin: 10px 0 0; font-size: .64rem; line-height: 1.5; color: #8d8fa8; }
  @media (max-width: 640px) { .np-volume { display: none; } .np-btn { min-width: 32px; padding: 0 7px; } .np-topbar { padding: 10px 12px; } .np-controls { padding: 28px 10px 8px; } }
`;

/** Blob playlists have no usable base URL, so proxy paths must be absolute. */
function absolutePlaylist(text) {
  if (typeof window === "undefined") return text;
  const origin = window.location.origin;
  return text
    .replace(/URI="(\/api\/stream\/hls\?[^"]+)"/g, (_m, path) => `URI="${origin}${path}"`)
    .replace(/^(\/api\/stream\/hls\?[^\r\n]+)$/gm, (_m, path) => `${origin}${path}`);
}

function formatTime(seconds) {
  const value = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const hrs = Math.floor(value / 3600);
  const mins = Math.floor((value % 3600) / 60);
  const secs = value % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

/** Seconds of a standard TV anime opening that the Skip intro control jumps past. */
export const INTRO_END_SEC = 88;

const NativePlayer = forwardRef(function NativePlayer(
  { source, title, startAt = 0, onProgress, onEnded, onError, onState },
  ref,
) {
  const rootRef = useRef(null);
  const helpRef = useRef(null);
  const wasHelpOpen = useRef(false);
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const hideTimer = useRef(null);
  const lastReport = useRef(0);
  const startedAtRef = useRef(false);
  const callbacks = useRef({ onProgress, onEnded, onError, onState });
  callbacks.current = { onProgress, onEnded, onError, onState };

  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(() => {
    const value = readPrefs().volume;
    return typeof value === "number" ? Math.min(1, Math.max(0, value)) : 1;
  });
  const [muted, setMuted] = useState(() => Boolean(readPrefs().muted));
  const [speed, setSpeed] = useState(() => {
    const value = readPrefs().speed;
    return SPEED_ORDER.includes(value) ? value : 1;
  });
  const [ccOn, setCcOn] = useState(() => readPrefs().ccOn !== false);
  const [quality, setQuality] = useState(() => {
    const value = readPrefs().quality;
    return value === "auto" || typeof value === "number" ? value : "auto";
  });
  const [levels, setLevels] = useState([]);
  const [autoHeight, setAutoHeight] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  const qualityRef = useRef(quality);
  qualityRef.current = quality;
  const [idle, setIdle] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [error, setError] = useState("");
  const [tracks, setTracks] = useState([]);
  const [upscale, setUpscale] = useState(() => readPrefs().upscale === true);
  const [upInfo, setUpInfo] = useState(null);
  const [upError, setUpError] = useState("");
  const [caption, setCaption] = useState("");
  const canvasRef = useRef(null);
  const upscaleRef = useRef(null);

  const hlsUrl = source?.hlsUrl || "";
  const sourceRef = source?.ref || "playapi";

  // Keep the viewer's volume, speed, captions, quality and 4K mode between episodes.
  useEffect(() => {
    writePrefs({ volume, muted, speed, ccOn, quality, upscale });
  }, [volume, muted, speed, ccOn, quality, upscale]);

  // Real-time 4K upscale: ask the backend for the pipeline, then draw the video
  // through the GPU shader onto a 3840 x 2160 canvas while it plays.
  useEffect(() => {
    setUpError("");
    if (!upscale) {
      upscaleRef.current?.dispose();
      upscaleRef.current = null;
      setUpInfo(null);
      setCaption("");
      return;
    }
    let dead = false;
    let capTimer = 0;
    (async () => {
      let profile = null;
      try {
        const res = await fetch(`/api/stream/upscale?ref=${encodeURIComponent(sourceRef)}`, { cache: "no-store" });
        if (res.ok) profile = await res.json();
      } catch {
        /* the local defaults still work */
      }
      if (dead) return;
      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (!canvas || !video) return;
      const width = Number(profile?.target?.width) || 3840;
      const height = Number(profile?.target?.height) || 2160;
      const up = new Upscale4K(canvas, video, {
        width,
        height,
        sharpen: typeof profile?.sharpen === "number" ? profile.sharpen : 0.65,
        onStats: (stats) => {
          if (!dead) setUpInfo(stats);
        },
        onError: (message) => {
          if (!dead) {
            setUpError(message || "The 4K upscaler stopped on this device.");
            setUpscale(false);
          }
        },
      });
      upscaleRef.current = up;
      if (!up.start()) {
        upscaleRef.current = null;
        return;
      }
      setUpInfo({ width, height, fps: 0, pending: true });
    })();
    capTimer = window.setInterval(() => {
      const video = videoRef.current;
      const list = video?.textTracks;
      let text = "";
      if (list) {
        for (let i = 0; i < list.length; i++) {
          const track = list[i];
          if (track.mode === "showing" && track.activeCues && track.activeCues.length) {
            text += Array.from(track.activeCues)
              .map((cue) => cue.text || "")
              .join("\n");
            text += "\n";
          }
        }
      }
      setCaption(text.trim());
    }, 150);
    return () => {
      dead = true;
      window.clearInterval(capTimer);
      upscaleRef.current?.dispose();
      upscaleRef.current = null;
    };
  }, [upscale, hlsUrl, sourceRef]);

  const bumpControls = useCallback(() => {
    setIdle(false);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    const video = videoRef.current;
    if (video && !video.paused) {
      hideTimer.current = setTimeout(() => setIdle(true), 2800);
    }
  }, []);

  // Move keyboard focus into the shortcut dialog and back to the player.
  useEffect(() => {
    if (helpOpen) helpRef.current?.focus();
    else if (wasHelpOpen.current) rootRef.current?.focus();
    wasHelpOpen.current = helpOpen;
  }, [helpOpen]);

  // Attach HLS.js / native HLS when the episode source changes.
  useEffect(() => {
    const video = videoRef.current;
    setReady(false);
    setPlaying(false);
    setWaiting(false);
    setError("");
    setCurrent(0);
    setDuration(0);
    setTracks([]);
    setLevels([]);
    setAutoHeight(0);
    startedAtRef.current = false;
    if (!video || !hlsUrl) return;

    const playlistUrl = `/api/stream/hls?url=${encodeURIComponent(hlsUrl)}&ref=${encodeURIComponent(sourceRef)}&pl=1`;
    // ACDN's protected master playlist travels with the source response, already rewritten
    // to this proxy. Play it from a blob so the protected master URL is not fetched twice.
    let masterBlobUrl = "";
    let loadUrl = playlistUrl;
    if (Hls.isSupported() && typeof source?.masterPlaylist === "string" && source.masterPlaylist.includes("#EXTM3U")) {
      masterBlobUrl = URL.createObjectURL(new Blob([absolutePlaylist(source.masterPlaylist)], { type: "application/vnd.apple.mpegurl" }));
      loadUrl = masterBlobUrl;
    }
    let hls = null;
    let recoveries = 0;
    const fail = (message) => {
      setError(message);
      setWaiting(false);
      callbacks.current.onError?.("native");
    };

    if (Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        backBufferLength: 60,
        maxBufferLength: 30,
        maxMaxBufferLength: 90,
        manifestLoadingTimeOut: 20000,
        levelLoadingTimeOut: 20000,
        fragLoadingTimeOut: 35000,
      });
      hlsRef.current = hls;
      hls.attachMedia(video);
      hls.on(Hls.Events.MEDIA_ATTACHED, () => {
        hls.loadSource(loadUrl);
      });
      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        const heights = Array.from(
          new Set(
            (data?.levels || [])
              .map((level) => Math.round(Number(level.height) || 0))
              .filter((height) => height > 0),
          ),
        ).sort((a, b) => b - a);
        setLevels(heights);
        const saved = qualityRef.current;
        if (typeof saved === "number" && !heights.includes(saved)) setQuality("auto");
        // Streams with several renditions (for example ACDN 240p-1080p) should open on
        // the best picture, then let hls.js adapt down if the connection is slow.
        const list = data?.levels || [];
        if (list.length && (saved === "auto" || typeof saved !== "number" || !heights.includes(saved))) {
          const startIdx = list.reduce((best, level, index) => {
            const h = Number(level.height) || 0;
            const bestH = Number(list[best]?.height) || 0;
            return h > bestH ? index : best;
          }, 0);
          hls.startLevel = startIdx;
          hls.nextLoadLevel = startIdx;
        }
      });
      // Streams with separate audio renditions (for example ACDN) list every
      // language. Pick the audio track that matches SUB (Japanese) or DUB (English).
      const pickAudioTrack = () => {
        const want = source?.audioTrack;
        if (!want || !hls) return;
        const list = hls.audioTracks || [];
        if (!list.length) return;
        const index = list.findIndex((track) => {
          const lang = String(track?.lang || "").toLowerCase();
          const name = String(track?.name || "").toLowerCase();
          if (want === "eng") return lang.startsWith("en") || /english|dub/.test(name);
          return lang.startsWith("ja") || /japan/.test(name);
        });
        if (index >= 0 && hls.audioTrack !== index) hls.audioTrack = index;
      };
      hls.on(Hls.Events.MANIFEST_PARSED, pickAudioTrack);
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, pickAudioTrack);
      hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
        const level = hls.levels?.[data?.level];
        const height = Math.round(Number(level?.height) || 0);
        if (height > 0) setAutoHeight(height);
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data?.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && recoveries < 2) {
          recoveries += 1;
          const details = String(data.details || "");
          const manifestProblem = /manifest|level|playlist/i.test(details) || !hls.levels?.length;
          // A failed manifest or rendition playlist needs loadSource() to fetch it again;
          // a failed segment just needs startLoad(). Both wait a moment before retrying.
          window.setTimeout(() => {
            if (!hls || hlsRef.current !== hls) return;
            if (manifestProblem) hls.loadSource(loadUrl);
            else hls.startLoad();
          }, 350 * recoveries);
          return;
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && recoveries < 2) {
          recoveries += 1;
          hls.recoverMediaError();
          return;
        }
        fail("The HD stream stopped loading. Try another server.");
      });
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = playlistUrl;
      video.load();
    } else {
      fail("This browser cannot play HLS video.");
      return;
    }

    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      if (masterBlobUrl) URL.revokeObjectURL(masterBlobUrl);
      if (hls) hls.destroy();
      if (hlsRef.current === hls) hlsRef.current = null;
      try {
        video.pause();
        video.removeAttribute("src");
        video.load();
      } catch {
        /* noop */
      }
    };
  }, [hlsUrl, sourceRef, source?.audioTrack, source?.masterPlaylist]);

  // Apply a chosen quality to the live HLS instance. "auto" lets hls.js pick.
  useEffect(() => {
    const hls = hlsRef.current;
    if (!hls) return;
    if (quality === "auto") {
      hls.currentLevel = -1;
      return;
    }
    const index = hls.levels?.findIndex(
      (level) => Math.round(Number(level.height) || 0) === quality,
    );
    hls.currentLevel = typeof index === "number" && index >= 0 ? index : -1;
  }, [quality, levels]);

  // Fetch the subtitle files through our proxy and turn them into local tracks.
  useEffect(() => {
    const subs = Array.isArray(source?.subtitles) ? source.subtitles.slice(0, 5) : [];
    if (!hlsUrl || subs.length === 0) {
      setTracks([]);
      return;
    }
    let dead = false;
    const urls = [];
    (async () => {
      const loaded = [];
      for (const sub of subs) {
        if (!sub || typeof sub.file !== "string") continue;
        try {
          const res = await fetch(`/api/stream/hls?url=${encodeURIComponent(sub.file)}&ref=${encodeURIComponent(sourceRef)}&raw=1`);
          if (!res.ok) continue;
          const text = await res.text();
          if (!text.includes("WEBVTT")) continue;
          const blobUrl = URL.createObjectURL(new Blob([text], { type: "text/vtt" }));
          urls.push(blobUrl);
          loaded.push({
            url: blobUrl,
            label: sub.label || `Subtitle ${loaded.length + 1}`,
            default: Boolean(sub.default) || loaded.length === 0,
          });
        } catch {
          /* skip a broken subtitle, video still plays */
        }
      }
      if (!dead) setTracks(loaded);
      else urls.forEach((url) => URL.revokeObjectURL(url));
    })();
    return () => {
      dead = true;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [hlsUrl, source?.subtitles, sourceRef]);

  // Show the first subtitle track by default, or turn them all off.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const list = video.textTracks;
    if (!list) return;
    for (let i = 0; i < list.length; i++) {
      list[i].mode = ccOn && (i === 0 || tracks[i]?.default) ? "showing" : "disabled";
    }
  }, [tracks, ccOn]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = muted;
    video.playbackRate = speed;
  }, [volume, muted, speed]);

  useEffect(() => {
    const onFsChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  function togglePlay() {
    const video = videoRef.current;
    if (!video || error) return;
    bumpControls();
    if (video.paused) {
      video.play().catch(() => {
        /* autoplay blocked: show the big play button again */
      });
    } else {
      video.pause();
    }
  }

  function seekBy(delta) {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration)) return;
    const next = Math.max(0, Math.min(video.duration - 0.2, video.currentTime + delta));
    video.currentTime = next;
    setCurrent(next);
    bumpControls();
  }

  function seekTo(value) {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = value;
    setCurrent(value);
    bumpControls();
  }

  async function toggleFullscreen() {
    const root = rootRef.current;
    const video = videoRef.current;
    if (!root) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }
      if (root.requestFullscreen) {
        await root.requestFullscreen();
      } else if (video?.webkitEnterFullscreen) {
        video.webkitEnterFullscreen();
      }
    } catch {
      /* fullscreen was refused by the browser */
    }
  }

  async function togglePiP() {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (document.pictureInPictureEnabled && video.requestPictureInPicture) await video.requestPictureInPicture();
    } catch {
      /* picture in picture not available */
    }
  }

  function nudgeVolume(delta) {
    const video = videoRef.current;
    const base = video ? video.volume : volume;
    const next = Math.min(1, Math.max(0, Math.round((base + delta) * 100) / 100));
    setVolume(next);
    setMuted(next === 0);
  }

  function cycleQuality() {
    if (!levels.length) return;
    const order = ["auto", ...levels];
    const index = order.indexOf(quality);
    setQuality(order[(index + 1) % order.length]);
    bumpControls();
  }

  /** Skip the opening: jump to the end of a standard opening when still inside it. */
  function skipIntro() {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration) || video.duration <= 110) return;
    if (video.currentTime < INTRO_END_SEC) {
      seekTo(INTRO_END_SEC);
    } else {
      bumpControls();
    }
  }

  function toggleCC() {
    if (!tracks.length) return;
    setCcOn((value) => !value);
    bumpControls();
  }

  // Live state for external control bars rendered outside this player.
  useEffect(() => {
    callbacks.current.onState?.({
      ready,
      playing,
      waiting,
      current,
      duration,
      volume,
      muted,
      ccOn,
      hasTracks: tracks.length > 0,
      quality,
      qualityLabel: quality === "auto" ? (autoHeight ? `Auto ${autoHeight}p` : "Auto") : `${quality}p`,
      hasLevels: levels.length > 0,
      upscale,
      fullscreen,
      error,
      introEnd: INTRO_END_SEC,
    });
  }, [
    ready,
    playing,
    waiting,
    current,
    duration,
    volume,
    muted,
    ccOn,
    tracks.length,
    quality,
    levels.length,
    autoHeight,
    upscale,
    fullscreen,
    error,
  ]);

  useImperativeHandle(ref, () => ({
    togglePlay,
    seekBy,
    seekTo,
    skipIntro,
    toggleMute: () => setMuted((value) => !value),
    toggleCC,
    cycleQuality,
    toggleUpscale: () => setUpscale((value) => !value),
    toggleFullscreen,
    togglePiP,
  }));

  function onKeyDown(event) {
    const target = event.target;
    const tag = target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
    // Leave browser and operating-system shortcuts (Ctrl/Cmd+F, +P, +M…) alone.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "?" || (event.key === "/" && event.shiftKey)) {
      event.preventDefault();
      setIdle(false);
      setHelpOpen((value) => !value);
      return;
    }
    if (event.key === "Escape") {
      if (helpOpen) {
        event.preventDefault();
        setHelpOpen(false);
      }
      return;
    }
    if (helpOpen) return;
    // A focused button or link keeps its normal Space/Enter behaviour.
    if (tag === "BUTTON" || tag === "A") return;
    switch (event.key.toLowerCase()) {
      case " ":
      case "k":
        event.preventDefault();
        togglePlay();
        break;
      case "arrowleft":
        event.preventDefault();
        seekBy(-5);
        break;
      case "j":
        event.preventDefault();
        seekBy(-10);
        break;
      case "arrowright":
        event.preventDefault();
        seekBy(5);
        break;
      case "l":
        event.preventDefault();
        seekBy(10);
        break;
      case "arrowup":
        event.preventDefault();
        nudgeVolume(0.05);
        break;
      case "arrowdown":
        event.preventDefault();
        nudgeVolume(-0.05);
        break;
      case "m":
        setMuted((value) => !value);
        break;
      case "c":
        if (tracks.length > 0) setCcOn((value) => !value);
        break;
      case "f":
        void toggleFullscreen();
        break;
      case "p":
        void togglePiP();
        break;
      default:
        if (/^[0-9]$/.test(event.key) && duration > 0) {
          event.preventDefault();
          seekTo(duration * (Number(event.key) / 10));
        }
        break;
    }
  }

  const progress = duration > 0 ? Math.max(0, Math.min(100, (current / duration) * 100)) : 0;
  const qualityLabel = quality === "auto" ? (autoHeight ? `Auto ${autoHeight}p` : "Auto") : `${quality}p`;

  return (
    <div
      ref={rootRef}
      className="np-root"
      tabIndex={0}
      data-idle={idle && playing ? "true" : "false"}
      onMouseMove={bumpControls}
      onTouchStart={bumpControls}
      onKeyDown={onKeyDown}
      aria-label={`Video player for ${title || "episode"}`}
    >
      <style>{NATIVE_CSS}</style>
      <video
        ref={videoRef}
        className={`np-video${upscale ? " np-video-hidden" : ""}`}
        playsInline
        preload="metadata"
        onClick={() => {
          rootRef.current?.focus?.({ preventScroll: true });
          togglePlay();
        }}
        onDoubleClick={() => void toggleFullscreen()}
        onLoadedMetadata={(event) => {
          const video = event.currentTarget;
          setDuration(Number.isFinite(video.duration) ? video.duration : 0);
          if (!startedAtRef.current && startAt > 0 && Number.isFinite(video.duration) && startAt < video.duration - 5) {
            try {
              video.currentTime = startAt;
            } catch {
              /* ignore a bad resume point */
            }
          }
          startedAtRef.current = true;
        }}
        onDurationChange={(event) => {
          const value = event.currentTarget.duration;
          if (Number.isFinite(value)) setDuration(value);
        }}
        onCanPlay={(event) => {
          setReady(true);
          const video = event.currentTarget;
          video.play().catch(() => {
            /* user can press the big play button */
          });
        }}
        onPlay={() => {
          setPlaying(true);
          setWaiting(false);
          bumpControls();
        }}
        onPause={() => {
          setPlaying(false);
          setIdle(false);
          if (hideTimer.current) clearTimeout(hideTimer.current);
        }}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => setWaiting(false)}
        onTimeUpdate={(event) => {
          const video = event.currentTarget;
          setCurrent(video.currentTime);
          const now = Date.now();
          if (now - lastReport.current > 1000) {
            lastReport.current = now;
            callbacks.current.onProgress?.(video.currentTime, video.duration);
          }
        }}
        onEnded={() => {
          setPlaying(false);
          setWaiting(false);
          setIdle(false);
          callbacks.current.onProgress?.(duration, duration);
          callbacks.current.onEnded?.();
        }}
        onError={() => {
          if (!hlsUrl) return;
          setError("The HD stream could not be loaded. Try another server.");
          callbacks.current.onError?.("native");
        }}
      >
        {tracks.map((track, index) => (
          <track
            key={track.url}
            kind="subtitles"
            label={track.label}
            srcLang={index === 0 ? "en" : undefined}
            src={track.url}
            default={track.default}
          />
        ))}
      </video>

      <canvas
        ref={canvasRef}
        className="np-upscale-canvas"
        style={{ display: upscale ? "block" : "none" }}
        data-testid="np-upscale-canvas"
        onClick={() => {
          rootRef.current?.focus?.({ preventScroll: true });
          togglePlay();
        }}
        onDoubleClick={() => void toggleFullscreen()}
        aria-label="4K upscaled video"
      />
      {upscale && caption ? (
        <div className="np-caption" data-testid="np-upscale-caption">
          <span>{caption}</span>
        </div>
      ) : null}
      {upError ? <div className="np-4k-note" role="alert">{upError}</div> : null}

      <div className="np-topbar">
        {upscale ? (
          <span className="np-chip" data-testid="np-4k-status">
            <i /> 4K upscale · {upInfo?.width ?? 3840}×{upInfo?.height ?? 2160}{upInfo?.fps ? ` · ${upInfo.fps} fps` : ""}
          </span>
        ) : (
          <span className="np-chip">
            <i /> HD stream · no ads
          </span>
        )}
        <span className="np-chip">{title || "Miraveil player"}</span>
      </div>

      {error ? (
        <div className="np-center">
          <div className="np-error" role="alert">
            <AlertTriangle size={20} style={{ margin: "0 auto 8px", color: "#fca5a5" }} />
            <p>{error}</p>
            <button type="button" onClick={() => callbacks.current.onError?.("native")}>
              Try another server
            </button>
          </div>
        </div>
      ) : !ready ? (
        <div className="np-center">
          <div className="np-spinner">
            <Loader2 size={22} className="animate-spin" />
            Loading HD stream…
          </div>
        </div>
      ) : !playing ? (
        <div className="np-center">
          <button type="button" className="np-big-play" onClick={togglePlay} aria-label="Play episode">
            <Play size={30} fill="currentColor" />
          </button>
        </div>
      ) : null}

      {waiting && ready && !error && (
        <div className="np-buffer">
          <div className="np-spinner">
            <Loader2 size={20} className="animate-spin" />
            Buffering…
          </div>
        </div>
      )}

      <div className="np-controls" onClick={(event) => event.stopPropagation()}>
        <div className="np-seek-row">
          <span className="np-time">{formatTime(current)}</span>
          <input
            type="range"
            className="np-seek"
            min="0"
            max={duration || 0}
            step="0.1"
            value={Math.min(current, duration || 0)}
            onChange={(event) => seekTo(Number(event.target.value))}
            style={{ "--fill": `${progress}%` }}
            aria-label="Seek"
          />
          <span className="np-time" style={{ textAlign: "right" }}>{formatTime(duration)}</span>
        </div>
        <div className="np-buttons">
          <button type="button" className="np-btn np-btn-main" onClick={togglePlay} aria-label={playing ? "Pause" : "Play"}>
            {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
          </button>
          <button type="button" className="np-btn" onClick={() => seekBy(-10)} aria-label="Back 10 seconds" title="Back 10 seconds">
            <RotateCcw size={15} /> 10
          </button>
          <button type="button" className="np-btn" onClick={() => seekBy(10)} aria-label="Forward 10 seconds" title="Forward 10 seconds">
            <RotateCw size={15} /> 10
          </button>
          <button
            type="button"
            className="np-btn"
            onClick={() => setMuted((value) => !value)}
            aria-label={muted ? "Unmute" : "Mute"}
            title={muted ? "Unmute" : "Mute"}
          >
            {muted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <input
            type="range"
            className="np-volume"
            min="0"
            max="1"
            step="0.05"
            value={muted ? 0 : volume}
            onChange={(event) => {
              const next = Number(event.target.value);
              setVolume(next);
              setMuted(next === 0);
            }}
            aria-label="Volume"
          />
          <button
            type="button"
            className="np-btn"
            onClick={() => {
              const next = SPEED_ORDER[(SPEED_ORDER.indexOf(speed) + 1) % SPEED_ORDER.length];
              setSpeed(next);
            }}
            title="Playback speed"
            aria-label={`Playback speed ${speed}x`}
          >
            {speed}x
          </button>
          {levels.length > 0 && (
            <button
              type="button"
              className={`np-btn ${quality !== "auto" ? "np-btn-active" : ""}`}
              onClick={cycleQuality}
              title="Video quality"
              aria-label={`Video quality: ${qualityLabel}. Press to change.`}
            >
              {qualityLabel}
            </button>
          )}
          <button
            type="button"
            className={`np-btn ${upscale ? "np-btn-active" : ""}`}
            onClick={() => {
              setUpscale((value) => !value);
              bumpControls();
            }}
            aria-pressed={upscale}
            title="Real-time 4K upscale on your GPU"
            data-testid="np-4k"
          >
            4K
          </button>
          {tracks.length > 0 && (
            <button
              type="button"
              className={`np-btn ${ccOn ? "np-btn-active" : ""}`}
              onClick={() => setCcOn((value) => !value)}
              aria-pressed={ccOn}
              title="Subtitles"
            >
              CC
            </button>
          )}
          <span className="np-spacer" />
          {typeof document !== "undefined" && document.pictureInPictureEnabled && (
            <button type="button" className="np-btn" onClick={() => void togglePiP()} aria-label="Picture in picture" title="Picture in picture">
              PiP
            </button>
          )}
          <button
            type="button"
            className="np-btn"
            onClick={() => {
              setIdle(false);
              setHelpOpen((value) => !value);
            }}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
          >
            ?
          </button>
          <button
            type="button"
            className="np-btn"
            onClick={() => void toggleFullscreen()}
            aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
            title={fullscreen ? "Exit fullscreen" : "Fullscreen"}
          >
            {fullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
          </button>
        </div>
      </div>

      {helpOpen && (
        <div
          className="np-help"
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard shortcuts"
          onClick={(event) => {
            if (event.target === event.currentTarget) setHelpOpen(false);
          }}
        >
          <div className="np-help-card" ref={helpRef} tabIndex={-1}>
            <div className="np-help-head">
              <strong>Keyboard shortcuts</strong>
              <button
                type="button"
                className="np-help-close"
                onClick={() => setHelpOpen(false)}
                aria-label="Close keyboard shortcuts"
              >
                <X size={16} />
              </button>
            </div>
            <div className="np-help-grid">
              {SHORTCUTS.map(([keys, label]) => (
                <div key={label} className="np-help-row">
                  <span className="np-help-keys">{keys}</span>
                  <span>{label}</span>
                </div>
              ))}
            </div>
            <p className="np-help-note">Click the video first so the player has focus.</p>
          </div>
        </div>
      )}
    </div>
  );
});

export default NativePlayer;
