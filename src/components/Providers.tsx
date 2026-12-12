"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import tracksData from "@/data/music.json";
import ThemeCanvas from "@/components/themes/ThemeCanvas";
import { isSceneId, type SceneId } from "@/lib/scene-themes";

/* ---------------------------------- theme --------------------------------- */

export type ThemeConfig = {
  id: string;
  name: string;
  accent: string;
  accent2: string;
  bg: string;
  wallpaper?: string | null;
  wallpaperKind?: "image" | "video" | null;
  opacity?: number;
  scene?: string | null;
  roomScene?: string | null;
};

export const THEME_PRESETS: ThemeConfig[] = [
  { id: "midnight", name: "Midnight", accent: "#8b5cf6", accent2: "#22d3ee", bg: "#05050a" },
  { id: "neon-tokyo", name: "Neon Tokyo", accent: "#f472b6", accent2: "#22d3ee", bg: "#07050b" },
  { id: "electric", name: "Electric Blue", accent: "#4f7cff", accent2: "#67e8f9", bg: "#04060d" },
  { id: "ember", name: "Ember", accent: "#fb7185", accent2: "#fbbf24", bg: "#0a0607" },
  { id: "grove", name: "Night Grove", accent: "#34d399", accent2: "#a3e635", bg: "#040907" },
  { id: "monochrome", name: "Monochrome", accent: "#e5e7eb", accent2: "#94a3b8", bg: "#060607" },
  { id: "sakura", name: "Sakura Static", accent: "#f9a8d4", accent2: "#c4b5fd", bg: "#0b060b" },
  { id: "abyss", name: "Abyss", accent: "#22d3ee", accent2: "#818cf8", bg: "#02070a" },
];

type ThemeContextValue = {
  theme: ThemeConfig;
  presets: ThemeConfig[];
  setTheme: (theme: ThemeConfig) => void;
  setPreset: (id: string) => void;
  reset: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyVars(theme: ThemeConfig) {
  const root = document.documentElement;
  root.style.setProperty("--t-accent", theme.accent);
  root.style.setProperty("--t-accent-2", theme.accent2);
  root.style.setProperty("--t-bg", theme.bg);
  root.style.setProperty(
    "--t-wallpaper",
    theme.wallpaper && theme.wallpaperKind !== "video" ? `url("${theme.wallpaper}")` : "none",
  );
  root.style.setProperty("--t-wallpaper-opacity", String(theme.opacity ?? 0.28));
  root.dataset.theme = theme.id;
}

function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeConfig>(THEME_PRESETS[0]);
  const [videoBroken, setVideoBroken] = useState(false);
  const themeTouched = useRef(false);
  const pathname = usePathname();
  const wanted = pathname?.startsWith("/ai/companion") ? theme.roomScene : theme.scene;
  const activeScene: SceneId | null = isSceneId(wanted) ? wanted : null;

  useEffect(() => {
    setVideoBroken(false);
  }, [theme.wallpaper]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("miraveil.theme");
      if (saved) {
        const parsed = JSON.parse(saved) as ThemeConfig;
        if (parsed && parsed.accent) {
          setThemeState(parsed);
          applyVars(parsed);
        }
      }
    } catch {
      /* ignore corrupt local theme */
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/theme")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { theme?: ThemeConfig | null } | null) => {
        if (!active || themeTouched.current || !data?.theme?.accent) return;
        setThemeState(data.theme);
        applyVars(data.theme);
        try {
          localStorage.setItem("miraveil.theme", JSON.stringify(data.theme));
        } catch {
          /* storage can be full or blocked */
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const persist = useCallback((next: ThemeConfig) => {
    try {
      localStorage.setItem("miraveil.theme", JSON.stringify(next));
    } catch {
      /* storage can be full or blocked */
    }
    fetch("/api/theme", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(next),
    }).catch(() => undefined);
  }, []);

  const setTheme = useCallback(
    (next: ThemeConfig) => {
      themeTouched.current = true;
      setThemeState(next);
      applyVars(next);
      persist(next);
    },
    [persist],
  );

  const setPreset = useCallback(
    (id: string) => {
      const preset = THEME_PRESETS.find((p) => p.id === id) ?? THEME_PRESETS[0];
      setTheme({ ...preset, wallpaper: theme.wallpaper, wallpaperKind: theme.wallpaperKind, opacity: theme.opacity });
    },
    [setTheme, theme.wallpaper, theme.wallpaperKind, theme.opacity],
  );

  const reset = useCallback(() => {
    themeTouched.current = true;
    setThemeState(THEME_PRESETS[0]);
    applyVars(THEME_PRESETS[0]);
    localStorage.removeItem("miraveil.theme");
  }, []);

  const value = useMemo(
    () => ({ theme, presets: THEME_PRESETS, setTheme, setPreset, reset }),
    [theme, setTheme, setPreset, reset],
  );

  return (
    <ThemeContext.Provider value={value}>
      <div className="wallpaper-layer" aria-hidden>
        {activeScene ? <ThemeCanvas variant={activeScene} className="absolute inset-0 h-full w-full" /> : null}
        {!activeScene && theme.wallpaper && theme.wallpaperKind === "video" && !videoBroken ? (
          <video
            key={theme.wallpaper}
            src={theme.wallpaper}
            autoPlay
            muted
            loop
            playsInline
            onError={() => setVideoBroken(true)}
          />
        ) : null}
      </div>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside Providers");
  return ctx;
}

/* ---------------------------------- music --------------------------------- */

export type Track = {
  id: string;
  title: string;
  artist: string;
  src: string;
  duration: number;
  bpm: number;
  mood: string;
  license: string;
};

const TRACKS = tracksData as Track[];

type PlayerValue = {
  tracks: Track[];
  current: Track | null;
  playing: boolean;
  volume: number;
  repeat: boolean;
  shuffle: boolean;
  queue: Track[];
  enqueue: (track: Track) => void;
  removeQueued: (index: number) => void;
  clearQueue: () => void;
  play: (track: Track) => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (seconds: number) => void;
  setVolume: (v: number) => void;
  setRepeat: (v: boolean) => void;
  setShuffle: (v: boolean) => void;
  progress: number;
  duration: number;
  expanded: boolean;
  setExpanded: (v: boolean) => void;
};

const PlayerContext = createContext<PlayerValue | null>(null);

function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const nextRef = useRef<() => void>(() => {});
  const repeatRef = useRef(false);
  const [current, setCurrent] = useState<Track | null>(null);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolumeState] = useState(0.7);
  const [repeat, setRepeat] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [queue, setQueue] = useState<Track[]>([]);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "metadata";
    audio.volume = volume;
    audioRef.current = audio;
    const onTime = () => setProgress(audio.currentTime);
    const onMeta = () => setDuration(audio.duration || 0);
    const onEnd = () => {
      if (repeatRef.current) {
        audio.currentTime = 0;
        void audio.play();
      } else {
        nextRef.current();
      }
    };
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("ended", onEnd);
    return () => {
      audio.pause();
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("ended", onEnd);
      audioRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const play = useCallback(
    (track: Track) => {
      const audio = audioRef.current;
      if (!audio) return;
      if (current?.id === track.id) {
        if (audio.paused) void audio.play();
        else audio.pause();
        setPlaying(!audio.paused);
        return;
      }
      audio.src = track.src;
      audio.currentTime = 0;
      void audio.play().catch(() => setPlaying(false));
      setCurrent(track);
      setPlaying(true);
    },
    [current?.id],
  );

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!current) {
      play(TRACKS[0]);
      return;
    }
    if (audio.paused) {
      void audio.play();
      setPlaying(true);
    } else {
      audio.pause();
      setPlaying(false);
    }
  }, [current, play]);

  const step = useCallback(
    (dir: 1 | -1) => {
      if (!current) return;
      const index = TRACKS.findIndex((t) => t.id === current.id);
      const nextIndex = shuffle
        ? Math.floor(Math.random() * TRACKS.length)
        : (index + dir + TRACKS.length) % TRACKS.length;
      play(TRACKS[nextIndex]);
    },
    [current, play, shuffle],
  );

  const next = useCallback(() => {
    if (queue.length) {
      const [queued, ...rest] = queue;
      setQueue(rest);
      play(queued);
      return;
    }
    step(1);
  }, [queue, play, step]);
  const prev = useCallback(() => step(-1), [step]);
  useEffect(() => {
    nextRef.current = next;
  }, [next]);
  useEffect(() => {
    repeatRef.current = repeat;
  }, [repeat]);
  const enqueue = useCallback((track: Track) => {
    setQueue((existing) => [...existing, track]);
  }, []);
  const removeQueued = useCallback((index: number) => {
    setQueue((existing) => existing.filter((_, position) => position !== index));
  }, []);
  const clearQueue = useCallback(() => setQueue([]), []);

  const seek = useCallback((seconds: number) => {
    if (audioRef.current) audioRef.current.currentTime = seconds;
  }, []);

  const setVolume = useCallback((v: number) => {
    setVolumeState(v);
    if (audioRef.current) audioRef.current.volume = v;
    try {
      localStorage.setItem("miraveil.volume", String(v));
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const saved = Number(localStorage.getItem("miraveil.volume") ?? "0.7");
    if (Number.isFinite(saved)) {
      setVolumeState(saved);
      if (audioRef.current) audioRef.current.volume = saved;
    }
  }, []);

  const value = useMemo(
    () => ({
      tracks: TRACKS,
      current,
      playing,
      volume,
      repeat,
      shuffle,
      queue,
      enqueue,
      removeQueued,
      clearQueue,
      play,
      toggle,
      next,
      prev,
      seek,
      setVolume,
      setRepeat,
      setShuffle,
      progress,
      duration,
      expanded,
      setExpanded,
    }),
    [current, playing, volume, repeat, shuffle, queue, enqueue, removeQueued, clearQueue, play, toggle, next, prev, seek, setVolume, progress, duration, expanded],
  );

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used inside Providers");
  return ctx;
}

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <PlayerProvider>{children}</PlayerProvider>
    </ThemeProvider>
  );
}

export function themeStyle(theme: ThemeConfig): CSSProperties {
  return {
    ["--t-accent" as string]: theme.accent,
    ["--t-accent-2" as string]: theme.accent2,
  } as CSSProperties;
}
