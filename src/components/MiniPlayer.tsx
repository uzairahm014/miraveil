"use client";

import Link from "next/link";
import { Pause, Play, SkipBack, SkipForward, Music2 } from "lucide-react";
import { usePlayer } from "./Providers";

function fmt(seconds: number) {
  if (!Number.isFinite(seconds)) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function MiniPlayer() {
  const { current, playing, toggle, next, prev, progress, duration, volume, setVolume } = usePlayer();
  if (!current) return null;
  const pct = duration > 0 ? Math.min(100, (progress / duration) * 100) : 0;

  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-[70px] z-[60] flex justify-center md:inset-x-auto md:bottom-4 md:left-[264px] md:justify-start">
      <div className="glass pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl p-2.5 pr-3.5">
        <div
          className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl"
          style={{ background: "linear-gradient(135deg, var(--t-accent), var(--t-accent-2))" }}
        >
          <Music2 size={17} className={playing ? "spin-slow" : ""} color="#07070c" />
        </div>
        <div className="min-w-0 flex-1">
          <Link href="/music" className="block truncate text-[0.78rem] font-medium hover:underline">
            {current.title}
          </Link>
          <div className="mt-0.5 flex items-center gap-2">
            <span className="truncate text-[0.63rem] text-[#8b8b9e]">{current.artist}</span>
            <span className="text-[0.6rem] text-[#61627a]">{fmt(progress)} / {fmt(duration || current.duration)}</span>
          </div>
          <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "var(--t-accent-2)" }} />
          </div>
        </div>
        <div className="flex items-center gap-0.5">
          <button className="icon-btn h-8 w-8 border-0" onClick={prev} aria-label="Previous track">
            <SkipBack size={14} />
          </button>
          <button
            className="grid h-9 w-9 place-items-center rounded-full text-[#07070c]"
            style={{ background: "linear-gradient(135deg, var(--t-accent), var(--t-accent-2))" }}
            onClick={toggle}
            aria-label={playing ? "Pause" : "Play"}
          >
            {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
          </button>
          <button className="icon-btn h-8 w-8 border-0" onClick={next} aria-label="Next track">
            <SkipForward size={14} />
          </button>
        </div>
        <input
          className="hidden w-16 lg:block"
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(e) => setVolume(Number(e.target.value))}
          aria-label="Volume"
        />
      </div>
    </div>
  );
}
