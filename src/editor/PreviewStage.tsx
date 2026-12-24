"use client";

import { useRef, useState, type RefObject } from "react";
import { Expand, Grid3X3, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { formatTime, projectEnd, type Project } from "./types";

export function PreviewStage({
  canvasRef,
  project,
  playhead,
  end,
  playing,
  guides,
  onToggleGuides,
  onTogglePlay,
  onSeek,
  onStep,
}: {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  project: Project;
  playhead: number;
  end: number;
  playing: boolean;
  guides: boolean;
  onToggleGuides: () => void;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onStep: (delta: number) => void;
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);

  async function fullscreen() {
    setFullscreenError(null);
    try {
      await stageRef.current?.requestFullscreen();
    } catch {
      setFullscreenError("Fullscreen was refused by this browser.");
    }
  }

  const empty = project.clips.length === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between px-4 pt-2.5">
        <div className="flex items-center gap-2">
          <span className="eyebrow">Preview</span>
          <span className="chip !py-0.5 !text-[0.6rem]">{project.width}×{project.height}</span>
          <span className="hidden text-[0.62rem] text-[#686a7d] sm:inline">{project.fps} fps</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            className={`icon-btn h-7 w-7 ${guides ? "!border-cyan-300/40 !text-cyan-200" : ""}`}
            onClick={onToggleGuides}
            aria-label="Toggle safe guides"
            title="Rule of thirds and title-safe guides"
          >
            <Grid3X3 size={13} />
          </button>
          <button className="icon-btn h-7 w-7" onClick={fullscreen} aria-label="Fullscreen preview" title="Fullscreen preview">
            <Expand size={13} />
          </button>
        </div>
      </div>

      <div
        ref={stageRef}
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-3 py-3 fullscreen:bg-black"
      >
        <div className="relative max-h-full max-w-full">
          <canvas
            ref={canvasRef}
            className="block max-h-full max-w-full rounded-lg bg-black shadow-[0_28px_80px_rgba(0,0,0,0.55)]"
            style={{ aspectRatio: `${project.width} / ${project.height}` }}
            aria-label="Video preview"
          />
          {empty && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-lg border border-white/[0.08] bg-[#08090f]/70 px-4 text-center">
              <p className="text-[0.8rem] text-[#c2c2d1]">An empty night.</p>
              <p className="max-w-[260px] text-[0.68rem] leading-relaxed text-[#7b7c90]">
                Use Import in the Media panel to load a video, audio file or image. It plays here and lands on the timeline.
              </p>
            </div>
          )}
        </div>
      </div>

      {fullscreenError && <p className="px-4 text-[0.68rem] text-rose-300">{fullscreenError}</p>}

      <div className="shrink-0 border-t border-white/[0.06] px-3 py-2.5">
        <div className="flex items-center gap-2.5">
          <span className="w-[86px] shrink-0 font-mono text-[0.68rem] tabular-nums text-[#d5d5e2]">{formatTime(playhead, project.fps)}</span>
          <input
            type="range"
            min={0}
            max={Math.max(0.1, end)}
            step={1 / project.fps}
            value={Math.min(playhead, end)}
            onChange={(event) => onSeek(Number(event.target.value))}
            className="h-1 min-w-0 flex-1"
            aria-label="Scrub timeline"
          />
          <span className="w-[74px] shrink-0 text-right font-mono text-[0.62rem] tabular-nums text-[#77788c]">{formatTime(end, project.fps)}</span>
        </div>

        <div className="mt-1 flex items-center justify-center gap-2">
          <button className="icon-btn h-8 w-8" onClick={() => onStep(-1 / project.fps)} aria-label="Previous frame">
            <SkipBack size={14} />
          </button>
          <button
            className="grid h-10 w-10 place-items-center rounded-full text-[#07070c] transition-transform hover:scale-105"
            style={{ background: "linear-gradient(135deg, var(--t-accent), var(--t-accent-2))" }}
            onClick={onTogglePlay}
            aria-label={playing ? "Pause" : "Play"}
          >
            {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" className="ml-0.5" />}
          </button>
          <button className="icon-btn h-8 w-8" onClick={() => onStep(1 / project.fps)} aria-label="Next frame">
            <SkipForward size={14} />
          </button>
        </div>
        <p className="mt-1 hidden text-center text-[0.6rem] text-[#5f6074] sm:block">
          Space play · S split · Del remove · Shift+Del close gap · ⌘Z undo · arrows seek
        </p>
      </div>
    </div>
  );
}
