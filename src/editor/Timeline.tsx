"use client";

import { useEffect, useRef, useState } from "react";
import {
  Copy,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Lock,
  LockOpen,
  Magnet,
  Maximize2,
  Music2,
  Scissors,
  Sparkles,
  Trash2,
  Type,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  averageSpeed,
  clamp,
  formatTime,
  projectEnd,
  snapValue,
  sourceTimeAt,
  type Clip,
  type Project,
  type Track,
} from "./types";

type DragMode = "move" | "trim-left" | "trim-right" | "playhead";
type Drag = {
  mode: DragMode;
  clipId?: string;
  startX: number;
  original: Clip | null;
  before: Project;
  moved: boolean;
};

const LABEL_WIDTH = "w-[92px] sm:w-[150px]";

function laneHeight(track: Track): number {
  return track.kind === "audio" || track.kind === "music" ? 44 : 54;
}

/** Only compatible lane moves are allowed; every other lane keeps the clip. */
function canMoveClipToTrack(kind: Clip["kind"], track: Track): boolean {
  if (track.locked) return false;
  if (kind === "image") return track.kind === "image" || track.kind === "overlay";
  if (kind === "audio") return track.kind === "audio" || track.kind === "music";
  if (kind === "sticker") return track.kind === "overlay";
  if (kind === "text") return track.kind === "text";
  return track.kind === "video";
}

function clipStyle(clip: Clip): { background: string; border: string } {
  if (clip.kind === "audio") return { background: "linear-gradient(180deg, rgba(52,211,153,0.24), rgba(52,211,153,0.12))", border: "rgba(52,211,153,0.5)" };
  if (clip.kind === "text") return { background: "linear-gradient(180deg, rgba(232,121,249,0.24), rgba(232,121,249,0.12))", border: "rgba(232,121,249,0.5)" };
  if (clip.kind === "sticker") return { background: "linear-gradient(180deg, rgba(251,191,36,0.24), rgba(251,191,36,0.12))", border: "rgba(251,191,36,0.5)" };
  if (clip.kind === "image") return { background: "linear-gradient(180deg, rgba(34,211,238,0.22), rgba(34,211,238,0.1))", border: "rgba(34,211,238,0.48)" };
  return { background: "linear-gradient(180deg, rgba(139,92,246,0.26), rgba(139,92,246,0.13))", border: "rgba(139,92,246,0.55)" };
}

function TrackIcon({ kind }: { kind: Track["kind"] }) {
  if (kind === "audio" || kind === "music") return <Music2 size={12} />;
  if (kind === "text") return <Type size={12} />;
  if (kind === "image") return <ImageIcon size={12} />;
  if (kind === "overlay") return <Sparkles size={12} />;
  return <Film size={12} />;
}

export function Timeline({
  project,
  selectedClipId,
  playhead,
  pps,
  snap,
  onSelectClip,
  onSeek,
  onApplyProject,
  onCommit,
  onRecordHistory,
  onPps,
  onToggleSnap,
  onSplit,
  onDelete,
  onRippleDelete,
  onAddText,
  onDuplicate,
  onToggleTrack,
}: {
  project: Project;
  selectedClipId: string | null;
  playhead: number;
  pps: number;
  snap: boolean;
  onSelectClip: (id: string | null) => void;
  onSeek: (time: number) => void;
  onApplyProject: (project: Project) => void;
  onCommit: (updater: (draft: Project) => Project, history?: boolean) => void;
  onRecordHistory: (before: Project) => void;
  onPps: (value: number) => void;
  onToggleSnap: () => void;
  onSplit: () => void;
  onDelete: () => void;
  onRippleDelete: () => void;
  onAddText: () => void;
  onDuplicate: () => void;
  onToggleTrack: (trackId: string, key: "locked" | "muted" | "hidden") => void;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const projectRef = useRef(project);
  projectRef.current = project;
  const ppsRef = useRef(pps);
  ppsRef.current = pps;
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const playheadRef = useRef(playhead);
  playheadRef.current = playhead;
  const applyRef = useRef(onApplyProject);
  applyRef.current = onApplyProject;
  const recordRef = useRef(onRecordHistory);
  recordRef.current = onRecordHistory;
  const seekRef = useRef(onSeek);
  seekRef.current = onSeek;

  const [dragging, setDragging] = useState<string | null>(null);
  const [snapLine, setSnapLine] = useState<number | null>(null);
  const [dropTrackId, setDropTrackId] = useState<string | null>(null);

  const end = projectEnd(project);
  const contentWidth = Math.max(640, end * pps + 240);
  const tickInterval = pps >= 100 ? 1 : pps >= 56 ? 2 : pps >= 30 ? 5 : 10;
  const tickCount = Math.ceil((contentWidth / pps) / tickInterval) + 1;

  function seekAt(clientX: number) {
    const rect = contentRef.current?.getBoundingClientRect();
    if (!rect) return;
    const time = (clientX - rect.left) / ppsRef.current;
    seekRef.current(clamp(time, 0, projectEnd(projectRef.current)));
  }

  function beginDrag(mode: DragMode, event: React.PointerEvent, clip?: Clip) {
    event.preventDefault();
    try {
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    } catch {
      /* pointer capture is best effort */
    }
    const current = projectRef.current;
    const before = JSON.parse(JSON.stringify(current)) as Project;
    dragRef.current = {
      mode,
      clipId: clip?.id,
      startX: event.clientX,
      original: clip ? (JSON.parse(JSON.stringify(clip)) as Clip) : null,
      before,
      moved: false,
    };
    setDragging(mode === "playhead" ? "playhead" : clip?.id ?? null);
  }

  useEffect(() => {
    if (!dragging) return;

    const onMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      if (drag.mode === "playhead") {
        seekAt(event.clientX);
        return;
      }
      const clip = drag.original;
      if (!clip) return;
      const delta = (event.clientX - drag.startX) / ppsRef.current;
      if (Math.abs(delta) > 0.01) drag.moved = true;
      const base = drag.before;
      const candidates = [
        0,
        playheadRef.current,
        ...base.clips
          .filter((item) => item.id !== clip.id)
          .flatMap((item) => [item.start, item.start + item.duration]),
      ];
      const threshold = 8 / ppsRef.current;
      let nextStart = clip.start;
      let nextDuration = clip.duration;
      let nextIn = clip.inPoint;
      let line: number | null = null;

      if (drag.mode === "move") {
        const rawStart = Math.max(0, clip.start + delta);
        if (snapRef.current) {
          const startSnap = snapValue(rawStart, candidates, threshold);
          const endSnap = snapValue(rawStart + clip.duration, candidates, threshold);
          const startDistance = Math.abs(startSnap.value - rawStart);
          const endDistance = Math.abs(endSnap.value - (rawStart + clip.duration));
          if (startSnap.snapped !== null && (endSnap.snapped === null || startDistance <= endDistance)) {
            nextStart = startSnap.value;
            line = startSnap.snapped;
          } else if (endSnap.snapped !== null) {
            nextStart = endSnap.value - clip.duration;
            line = endSnap.snapped;
          } else {
            nextStart = rawStart;
          }
        } else {
          nextStart = rawStart;
        }
        nextStart = Math.max(0, nextStart);
      } else if (drag.mode === "trim-left") {
        const speed = Math.max(0.05, averageSpeed(clip));
        const minStart = clip.kind === "video" || clip.kind === "audio" ? clip.start - clip.inPoint / speed : 0;
        const rawStart = clamp(
          clip.start + delta,
          Math.max(0, minStart),
          clip.start + clip.duration - 0.15,
        );
        if (snapRef.current) {
          const snapped = snapValue(rawStart, candidates, threshold);
          nextStart = snapped.snapped !== null ? snapped.value : rawStart;
          line = snapped.snapped;
        } else {
          nextStart = rawStart;
        }
        const change = nextStart - clip.start;
        nextDuration = Math.max(0.15, clip.duration - change);
        nextIn = Math.max(0, clip.inPoint + change * speed);
      } else if (drag.mode === "trim-right") {
        const speed = Math.max(0.05, averageSpeed(clip));
        const asset = base.assets.find((item) => item.id === clip.assetId);
        const sourceLimit =
          (clip.kind === "video" || clip.kind === "audio") && asset?.duration
            ? (asset.duration - clip.inPoint) / speed
            : 3600;
        let rawEnd = clamp(clip.start + clip.duration + delta, clip.start + 0.15, clip.start + Math.max(0.2, sourceLimit));
        if (snapRef.current) {
          const snapped = snapValue(rawEnd, candidates, threshold);
          if (snapped.snapped !== null) {
            rawEnd = snapped.value;
            line = snapped.snapped;
          }
        }
        nextStart = clip.start;
        nextDuration = Math.max(0.15, rawEnd - clip.start);
      }

      let nextTrackId = clip.trackId;
      if (drag.mode === "move") {
        const under = document.elementFromPoint(event.clientX, event.clientY);
        const lane = under instanceof Element ? under.closest<HTMLElement>("[data-track-id]") : null;
        const candidate = lane?.dataset.trackId
          ? base.tracks.find((item) => item.id === lane.dataset.trackId)
          : null;
        if (candidate && canMoveClipToTrack(clip.kind, candidate)) {
          nextTrackId = candidate.id;
        }
        if (nextTrackId !== clip.trackId) drag.moved = true;
        setDropTrackId(nextTrackId !== clip.trackId ? nextTrackId : null);
      }

      const nextProject = JSON.parse(JSON.stringify(base)) as Project;
      const target = nextProject.clips.find((item) => item.id === clip.id);
      if (!target) return;
      target.trackId = nextTrackId;
      target.start = nextStart;
      target.duration = nextDuration;
      target.inPoint = nextIn;
      nextProject.updatedAt = new Date().toISOString();
      applyRef.current(nextProject);
      setSnapLine(line);
    };

    const onUp = (event: PointerEvent) => {
      const drag = dragRef.current;
      // Resolve the release point as well: a vertical lane drag can leave the
      // row under the pointer after the last move event has been delivered.
      if (drag && drag.mode === "move" && drag.original) {
        const under = document.elementFromPoint(event.clientX, event.clientY);
        const lane = under instanceof Element ? under.closest<HTMLElement>("[data-track-id]") : null;
        const candidate = lane?.dataset.trackId
          ? drag.before.tracks.find((item) => item.id === lane.dataset.trackId)
          : null;
        if (candidate && canMoveClipToTrack(drag.original.kind, candidate)) {
          const current = projectRef.current;
          if (current) {
            const nextProject = JSON.parse(JSON.stringify(current)) as Project;
            const target = nextProject.clips.find((item) => item.id === drag.original?.id);
            if (target && target.trackId !== candidate.id) {
              target.trackId = candidate.id;
              nextProject.updatedAt = new Date().toISOString();
              applyRef.current(nextProject);
              drag.moved = true;
            }
          }
        }
      }
      if (drag && drag.moved) recordRef.current(drag.before);
      dragRef.current = null;
      setDragging(null);
      setSnapLine(null);
      setDropTrackId(null);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragging]);

  function fit() {
    const width = scrollRef.current?.clientWidth ?? 900;
    const next = clamp((width - 32) / Math.max(5, end), 16, 280);
    onPps(next);
  }

  return (
    <div className="flex h-[46vh] min-h-[300px] max-h-[430px] shrink-0 flex-col border-t border-white/[0.08] bg-[#07080e] sm:h-[420px]">
      <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-white/[0.06] px-2 py-1.5 sm:px-3">
        <span className="eyebrow mr-1 hidden sm:inline">Timeline</span>
        <span className="mr-1 font-mono text-[0.66rem] tabular-nums text-[#b9b9c9]">{formatTime(playhead, project.fps)}</span>
        <button className="btn btn-sm !px-2" onClick={onSplit} title="Split at playhead (S)">
          <Scissors size={12} /> <span className="hidden sm:inline">Split</span>
        </button>
        <button className="btn btn-sm !px-2" onClick={onDelete} title="Delete clip (Del)">
          <Trash2 size={12} /> <span className="hidden sm:inline">Delete</span>
        </button>
        <button className="btn btn-sm !px-2" onClick={onRippleDelete} title="Ripple delete and close the gap (Shift+Del)">
          <span className="text-[0.68rem]">Ripple</span>
        </button>
        <button className="btn btn-sm !px-2" onClick={onDuplicate} title="Duplicate clip (Ctrl+D)">
          <Copy size={12} /> <span className="hidden sm:inline">Duplicate</span>
        </button>
        <button className="btn btn-sm !px-2" onClick={onAddText}>
          <Type size={12} /> <span className="hidden sm:inline">Text</span>
        </button>
        <span className="mx-1 hidden h-4 w-px bg-white/10 sm:block" />
        <button
          className={`btn btn-sm !px-2 ${snap ? "!border-cyan-300/40 !text-cyan-200" : ""}`}
          onClick={onToggleSnap}
          title="Snapping"
          aria-pressed={snap}
        >
          <Magnet size={12} /> <span className="hidden sm:inline">Snap</span>
        </button>
        <div className="ml-auto flex items-center gap-1">
          <button className="icon-btn h-7 w-7" onClick={() => onPps(clamp(pps / 1.35, 14, 300))} aria-label="Zoom out">
            <ZoomOut size={13} />
          </button>
          <input
            type="range"
            min={14}
            max={300}
            step={1}
            value={pps}
            onChange={(event) => onPps(Number(event.target.value))}
            className="hidden h-1 w-20 md:block"
            aria-label="Timeline zoom"
          />
          <button className="icon-btn h-7 w-7" onClick={() => onPps(clamp(pps * 1.35, 14, 300))} aria-label="Zoom in">
            <ZoomIn size={13} />
          </button>
          <button className="icon-btn h-7 w-7" onClick={fit} aria-label="Fit timeline" title="Fit timeline">
            <Maximize2 size={12} />
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 overflow-y-auto">
        <div className={`${LABEL_WIDTH} shrink-0 border-r border-white/[0.06] bg-[#080910]`}>
          <div className="h-7 border-b border-white/[0.06]" />
          {project.tracks.map((track) => (
            <div
              key={track.id}
              className="flex items-center justify-between gap-1 border-b border-white/[0.05] px-1.5 sm:px-2"
              style={{ height: laneHeight(track) }}
            >
              <div className="min-w-0">
                <p className="flex items-center gap-1 truncate text-[0.66rem] text-[#b9b9c9]">
                  <TrackIcon kind={track.kind} />
                  <span className="hidden truncate sm:inline">{track.name}</span>
                  <span className="sm:hidden">{track.kind}</span>
                </p>
                <p className="hidden text-[0.56rem] text-[#626376] sm:block">
                  {track.kind === "audio"
                    ? "audio"
                    : track.kind === "music"
                      ? "music"
                      : track.kind === "text"
                        ? "titles"
                        : track.kind === "image"
                          ? "images"
                          : track.kind === "video"
                            ? "video"
                            : "layers"}
                </p>
              </div>
              <div className="flex shrink-0 items-center">
                <button
                  className="grid h-5 w-5 place-items-center rounded text-[#7c7d90] hover:bg-white/10 hover:text-white"
                  onClick={() => onToggleTrack(track.id, "locked")}
                  aria-label={track.locked ? "Unlock track" : "Lock track"}
                  title={track.locked ? "Unlock track" : "Lock track"}
                >
                  {track.locked ? <Lock size={10} /> : <LockOpen size={10} />}
                </button>
                {track.kind === "audio" || track.kind === "music" || track.kind === "video" ? (
                  <button
                    className="grid h-5 w-5 place-items-center rounded text-[#7c7d90] hover:bg-white/10 hover:text-white"
                    onClick={() => onToggleTrack(track.id, "muted")}
                    aria-label={track.muted ? "Unmute track" : "Mute track"}
                    title={track.muted ? "Unmute track" : "Mute track"}
                  >
                    {track.muted ? <VolumeX size={10} /> : <Volume2 size={10} />}
                  </button>
                ) : (
                  <button
                    className="grid h-5 w-5 place-items-center rounded text-[#7c7d90] hover:bg-white/10 hover:text-white"
                    onClick={() => onToggleTrack(track.id, "hidden")}
                    aria-label={track.hidden ? "Show track" : "Hide track"}
                    title={track.hidden ? "Show track" : "Hide track"}
                  >
                    {track.hidden ? <EyeOff size={10} /> : <Eye size={10} />}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div ref={scrollRef} className="relative min-w-0 flex-1 overflow-x-auto overflow-y-hidden">
          <div ref={contentRef} className="relative" style={{ width: contentWidth }}>
            <div
              className="relative h-7 cursor-ew-resize select-none border-b border-white/[0.06] bg-[#080910]"
              onPointerDown={(event) => {
                seekAt(event.clientX);
                beginDrag("playhead", event);
              }}
            >
              {Array.from({ length: tickCount }, (_, index) => {
                const time = index * tickInterval;
                if (time * pps > contentWidth) return null;
                return (
                  <div key={time} className="absolute bottom-0 top-0" style={{ left: time * pps }}>
                    <div className="h-2 w-px bg-white/20" />
                    <span className="absolute left-1 top-2 whitespace-nowrap text-[0.56rem] tabular-nums text-[#6f7083]">
                      {formatTime(time, project.fps).slice(0, 5)}
                    </span>
                  </div>
                );
              })}
            </div>

            {project.tracks.map((track) => (
              <div
                key={track.id}
                data-track-id={track.id}
                data-track-kind={track.kind}
                className={`relative border-b border-white/[0.05] ${track.hidden ? "opacity-40" : ""} ${dropTrackId === track.id ? "ring-1 ring-inset ring-cyan-300/50" : ""}`}
                style={{
                  height: laneHeight(track),
                  background:
                    track.kind === "audio" || track.kind === "music"
                      ? "rgba(52,211,153,0.025)"
                      : track.kind === "text"
                        ? "rgba(232,121,249,0.02)"
                        : track.kind === "image"
                          ? "rgba(34,211,238,0.02)"
                          : "rgba(255,255,255,0.012)",
                }}
                onPointerDown={(event) => {
                  if (event.target === event.currentTarget) {
                    seekAt(event.clientX);
                    onSelectClip(null);
                  }
                }}
              >
                {project.clips
                  .filter((clip) => clip.trackId === track.id)
                  .map((clip) => {
                    const style = clipStyle(clip);
                    const speed = averageSpeed(clip);
                    const isSelected = clip.id === selectedClipId;
                    return (
                      <div
                        key={clip.id}
                        className={`absolute top-1 overflow-hidden rounded-md border shadow-sm transition-[border-color,box-shadow] ${
                          track.locked ? "cursor-not-allowed" : "cursor-grab active:cursor-grabbing"
                        } ${isSelected ? "z-10" : ""}`}
                        style={{
                          left: clip.start * pps,
                          width: Math.max(10, clip.duration * pps),
                          height: laneHeight(track) - 8,
                          background: style.background,
                          borderColor: isSelected ? "var(--t-accent-2)" : style.border,
                          boxShadow: isSelected ? "0 0 0 1px var(--t-accent-2), 0 0 18px color-mix(in srgb, var(--t-accent) 35%, transparent)" : undefined,
                        }}
                        onPointerDown={(event) => {
                          if (event.button !== 0) return;
                          event.stopPropagation();
                          onSelectClip(clip.id);
                          if (track.locked) return;
                          beginDrag("move", event, clip);
                        }}
                        title={`${clip.name} · ${clip.duration.toFixed(2)}s${speed !== 1 ? ` · ${speed.toFixed(2)}×` : ""}`}
                      >
                        <div className="pointer-events-none flex h-full flex-col justify-between px-2 py-1">
                          <div className="min-w-0">
                            <p className="truncate text-[0.64rem] font-medium text-white/90">{clip.name}</p>
                            {clip.kind === "text" && clip.text && (
                              <p className="truncate text-[0.56rem] text-white/55">{clip.text.content}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-1 overflow-hidden">
                            {clip.kind === "text" ? (
                              <Type size={9} className="shrink-0 text-white/50" />
                            ) : clip.kind === "sticker" ? (
                              <Sparkles size={9} className="shrink-0 text-white/50" />
                            ) : clip.kind === "audio" ? (
                              <Music2 size={9} className="shrink-0 text-white/50" />
                            ) : clip.kind === "image" ? (
                              <ImageIcon size={9} className="shrink-0 text-white/50" />
                            ) : (
                              <Film size={9} className="shrink-0 text-white/50" />
                            )}
                            {Math.abs(speed - 1) > 0.01 && (
                              <span className="rounded-sm bg-black/35 px-1 text-[0.52rem] tabular-nums text-white/80">{speed.toFixed(2)}×</span>
                            )}
                            {clip.keyframes.length > 0 && (
                              <span className="rounded-sm bg-black/35 px-1 text-[0.52rem] text-white/70">{clip.keyframes.length} key</span>
                            )}
                            {clip.effects.frameBlend && <span className="rounded-sm bg-black/35 px-1 text-[0.52rem] text-white/70">blend</span>}
                          </div>
                        </div>

                        {clip.keyframes.slice(0, 40).map((key) => (
                          <span
                            key={key.id}
                            className="pointer-events-none absolute bottom-0.5 h-1.5 w-1.5 -translate-x-1/2 rotate-45 bg-white/65"
                            style={{ left: `${clamp((key.time / Math.max(0.01, clip.duration)) * 100, 0, 100)}%` }}
                          />
                        ))}

                        {!track.locked && (
                          <>
                            <div
                              className="absolute inset-y-0 left-0 w-1.5 cursor-ew-resize bg-white/10 hover:bg-cyan-300/60"
                              onPointerDown={(event) => {
                                event.stopPropagation();
                                onSelectClip(clip.id);
                                beginDrag("trim-left", event, clip);
                              }}
                              aria-hidden
                            />
                            <div
                              className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize bg-white/10 hover:bg-cyan-300/60"
                              onPointerDown={(event) => {
                                event.stopPropagation();
                                onSelectClip(clip.id);
                                beginDrag("trim-right", event, clip);
                              }}
                              aria-hidden
                            />
                          </>
                        )}
                      </div>
                    );
                  })}
              </div>
            ))}

            {/* Keep the last lane above the horizontal scrollbar so a drop on
                the music lane is not intercepted by the scrollbar. */}
            <div aria-hidden className="h-5" />

            <div className="pointer-events-none absolute bottom-0 top-0 z-20" style={{ left: playhead * pps }}>
              <div className="h-full w-px" style={{ background: "linear-gradient(var(--t-accent-2), var(--t-accent))" }} />
              <div
                className="absolute -left-[5px] top-0 h-2.5 w-2.5 rotate-45 border border-black/40"
                style={{ background: "var(--t-accent-2)" }}
              />
            </div>

            {snapLine !== null && (
              <div className="pointer-events-none absolute bottom-0 top-7 z-20 w-px bg-cyan-300/70" style={{ left: snapLine * pps }} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
