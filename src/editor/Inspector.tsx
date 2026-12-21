"use client";

import { useMemo, useState } from "react";
import {
  Film,
  Key,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
} from "lucide-react";
import { PRESETS, type Preset } from "./presets";
import {
  averageSpeed,
  baseValue,
  clamp,
  formatTime,
  KEYFRAME_PROPERTIES,
  sourceTimeAt,
  TEXT_FONTS,
  uid,
  valueAt,
  type Clip,
  type Easing,
  type KeyframeProperty,
  type Project,
  type TransitionType,
} from "./types";

type Tab = "clip" | "effects" | "text" | "keys" | "presets";

const FILTER_KEYS: (keyof Clip["effects"])[] = ["brightness", "contrast", "saturation", "blur", "vignette"];

const EFFECTS: { key: keyof Clip["effects"]; label: string; min: number; max: number; step: number; unit?: string }[] = [
  { key: "brightness", label: "Brightness", min: 0.2, max: 2, step: 0.01 },
  { key: "contrast", label: "Contrast", min: 0.2, max: 2.2, step: 0.01 },
  { key: "saturation", label: "Saturation", min: 0, max: 2.5, step: 0.01 },
  { key: "blur", label: "Gaussian blur", min: 0, max: 40, step: 0.5, unit: "px" },
  { key: "glow", label: "Glow", min: 0, max: 1, step: 0.01 },
  { key: "rgbSplit", label: "RGB split", min: 0, max: 1, step: 0.01 },
  { key: "glitch", label: "Glitch slices", min: 0, max: 1, step: 0.01 },
  { key: "grain", label: "Film grain", min: 0, max: 1, step: 0.01 },
  { key: "vignette", label: "Vignette", min: 0, max: 1, step: 0.01 },
  { key: "shake", label: "Camera shake", min: 0, max: 1, step: 0.01 },
];

const EASINGS: { value: Easing; label: string }[] = [
  { value: "linear", label: "Linear" },
  { value: "easeIn", label: "Ease in" },
  { value: "easeOut", label: "Ease out" },
  { value: "easeInOut", label: "Ease in-out" },
  { value: "bezier", label: "Bezier" },
];

function Slider({
  label,
  value,
  min,
  max,
  step,
  unit = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[0.68rem] text-[#b9b9c9]">{label}</span>
        <span className="font-mono text-[0.62rem] tabular-nums text-[#8b8b9e]">
          {Number(value.toFixed(2))}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-1.5 w-full"
        aria-label={label}
      />
    </div>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  step = 0.1,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-[0.68rem] text-[#8b8b9e]">{label}</span>
      <span className="flex items-center gap-1">
        <input
          type="number"
          value={Number(value.toFixed(3))}
          min={min}
          max={max}
          step={step}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (!Number.isNaN(next)) onChange(next);
          }}
          className="w-[70px] rounded-md border border-white/10 bg-black/30 px-1.5 py-1 text-right font-mono text-[0.66rem] outline-none focus:border-white/25"
        />
        {unit && <span className="text-[0.6rem] text-[#646578]">{unit}</span>}
      </span>
    </label>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-white/[0.06] px-3 py-3.5">
      <p className="eyebrow mb-2.5">{title}</p>
      <div className="space-y-2.5">{children}</div>
    </div>
  );
}

export function Inspector({
  project,
  clip,
  playhead,
  onUpdateClip,
  onCommitProject,
  onAddText,
  onSelectPresetProject,
  onRecordHistory,
}: {
  project: Project;
  clip: Clip | null;
  playhead: number;
  onUpdateClip: (clipId: string, updater: (clip: Clip) => void) => void;
  onCommitProject: (updater: (draft: Project) => Project, history?: boolean) => void;
  onAddText: () => void;
  onSelectPresetProject: (project: Project, selectedId?: string) => void;
  onRecordHistory: (before: Project) => void;
}) {
  const [tab, setTab] = useState<Tab>("clip");
  const [property, setProperty] = useState<KeyframeProperty>("opacity");
  const fonts = useMemo(() => {
    const custom = project.assets
      .filter((asset) => asset.kind === "font" && asset.family)
      .map((asset) => `"${asset.family}", sans-serif`);
    return [...TEXT_FONTS, ...custom];
  }, [project.assets]);

  const effectiveTab: Tab = clip ? tab : "clip";
  const local = clip ? clamp(playhead - clip.start, 0, clip.duration) : 0;

  function applyPreset(preset: Preset) {
    const before = JSON.parse(JSON.stringify(project)) as Project;
    const result = preset.apply(project, clip, playhead);
    onRecordHistory(before);
    onSelectPresetProject(result.project, result.selectedId ?? clip?.id);
  }

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b border-white/[0.07] px-3 py-3">
        <div className="flex items-center justify-between">
          <p className="eyebrow">{clip ? "Clip" : "Project"}</p>
          {clip && <span className="chip !py-0.5 !text-[0.58rem]">{clip.kind}</span>}
        </div>
        <p className="mt-1 truncate text-[0.82rem] font-medium">{clip ? clip.name : project.name}</p>
        <p className="mt-0.5 text-[0.62rem] text-[#77788c]">
          {clip
            ? `${formatTime(clip.start, project.fps)} → ${formatTime(clip.start + clip.duration, project.fps)} · ${clip.duration.toFixed(2)}s`
            : `${project.width}×${project.height} · ${project.fps} fps · ${project.clips.length} clips`}
        </p>
      </div>

      {clip && (
        <div className="flex shrink-0 overflow-x-auto border-b border-white/[0.06] px-1 no-scrollbar">
          {(
            [
              { id: "clip", label: "Clip", icon: Film },
              { id: "effects", label: "Filters", icon: SlidersHorizontal },
              { id: "text", label: "Text", icon: Type },
              { id: "keys", label: "Keys", icon: Key },
              { id: "presets", label: "Presets", icon: Sparkles },
            ] as { id: Tab; label: string; icon: typeof Film }[]
          ).map((item) => {
            const Icon = item.icon;
            const disabled = item.id === "text" && clip.kind !== "text";
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                disabled={disabled}
                className={`flex items-center gap-1 whitespace-nowrap border-b-2 px-2.5 py-2 text-[0.66rem] transition-colors ${
                  effectiveTab === item.id ? "border-cyan-300/80 text-white" : "border-transparent text-[#7c7d90] hover:text-white"
                } ${disabled ? "opacity-30" : ""}`}
              >
                <Icon size={11} /> {item.label}
              </button>
            );
          })}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {!clip && (
          <>
            <Section title="Project">
              <label className="block">
                <span className="text-[0.68rem] text-[#8b8b9e]">Name</span>
                <input
                  value={project.name}
                  onChange={(event) =>
                    onCommitProject((draft) => ({ ...draft, name: event.target.value }), false)
                  }
                  className="input mt-1 py-1.5 text-[0.78rem]"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label="Width"
                  value={project.width}
                  min={160}
                  max={7680}
                  step={2}
                  onChange={(value) =>
                    onCommitProject((draft) => ({ ...draft, width: Math.round(clamp(value, 160, 7680)) }))
                  }
                />
                <NumberField
                  label="Height"
                  value={project.height}
                  min={160}
                  max={7680}
                  step={2}
                  onChange={(value) =>
                    onCommitProject((draft) => ({ ...draft, height: Math.round(clamp(value, 160, 7680)) }))
                  }
                />
              </div>
              <NumberField
                label="Frame rate"
                value={project.fps}
                min={12}
                max={60}
                step={1}
                unit="fps"
                onChange={(value) =>
                  onCommitProject((draft) => ({ ...draft, fps: Math.round(clamp(value, 12, 120)) }))
                }
              />
              <label className="flex items-center justify-between gap-2">
                <span className="text-[0.68rem] text-[#8b8b9e]">Background</span>
                <input
                  type="color"
                  value={project.background}
                  onChange={(event) => onCommitProject((draft) => ({ ...draft, background: event.target.value }))}
                  className="h-7 w-10 rounded border border-white/10 bg-transparent"
                  aria-label="Project background colour"
                />
              </label>
            </Section>

            <Section title={`Tracks (${project.tracks.length})`}>
              <div className="space-y-1">
                {project.tracks.map((track) => {
                  const count = project.clips.filter((clip) => clip.trackId === track.id).length;
                  return (
                    <div key={track.id} className="flex items-center justify-between gap-2 rounded-md border border-white/[0.06] px-2 py-1.5">
                      <span className="min-w-0 truncate text-[0.66rem] text-[#c2c2d1]">
                        {track.name}
                        <span className="ml-1.5 text-[0.58rem] text-[#6d6e82]">{count} clip{count === 1 ? "" : "s"}</span>
                      </span>
                      <button
                        className="grid h-5 w-5 place-items-center rounded text-[#6d6e82] hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-25"
                        disabled={count > 0 || project.tracks.length <= 1}
                        onClick={() =>
                          onCommitProject((draft) => {
                            if (draft.clips.some((clip) => clip.trackId === track.id)) return draft;
                            draft.tracks = draft.tracks.filter((item) => item.id !== track.id);
                            return draft;
                          })
                        }
                        aria-label={`Remove ${track.name}`}
                        title={count > 0 ? "Move or delete its clips first" : "Remove empty track"}
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {([
                  { kind: "video", label: "Video" },
                  { kind: "overlay", label: "Overlay" },
                  { kind: "text", label: "Titles" },
                  { kind: "audio", label: "Audio" },
                ] as const).map((item) => (
                  <button
                    key={item.kind}
                    className="rounded-lg border border-white/10 px-2 py-1.5 text-[0.64rem] text-[#b9b9c9] hover:border-white/25 hover:bg-white/[0.04] disabled:opacity-40"
                    disabled={project.tracks.length >= 12}
                    onClick={() =>
                      onCommitProject((draft) => {
                        if (draft.tracks.length >= 12) return draft;
                        const count = draft.tracks.filter((track) => track.kind === item.kind).length + 1;
                        draft.tracks.push({
                          id: uid("track_"),
                          name: `${item.label} ${count}`,
                          kind: item.kind,
                          locked: false,
                          muted: false,
                          hidden: false,
                        });
                        return draft;
                      })
                    }
                  >
                    + {item.label}
                  </button>
                ))}
              </div>
              <p className="text-[0.6rem] leading-relaxed text-[#646578]">
                Up to 12 layered tracks. New media goes to a free track at the playhead.
              </p>
            </Section>

            <Section title="Format presets">
              <div className="grid grid-cols-2 gap-1.5">
                {PRESETS.filter((preset) => preset.kind === "format").map((preset) => (
                  <button key={preset.id} className="rounded-lg border border-white/10 px-2 py-2 text-left text-[0.65rem] hover:border-white/25 hover:bg-white/[0.04]" onClick={() => applyPreset(preset)}>
                    <span className="block">{preset.name}</span>
                    <span className="mt-0.5 block text-[0.56rem] text-[#77788c]">{preset.description}</span>
                  </button>
                ))}
              </div>
            </Section>

            <Section title="Start">
              <button className="btn btn-sm w-full" onClick={onAddText}>
                <Type size={12} /> Add a text clip
              </button>
              <p className="text-[0.64rem] leading-relaxed text-[#6d6e82]">
                Import media on the left. Drag clips to move them. Drag the edges to trim. Use Split to cut at the playhead.
              </p>
            </Section>

            <Section title="Honest limits">
              <p className="text-[0.64rem] leading-relaxed text-[#6d6e82]">
                Export records the canvas in real time and mixes audio from your clips. Frame blending adds a temporal trail; true
                optical-flow interpolation is not included. Browser codec support decides whether MP4 or WebM is available.
              </p>
            </Section>
          </>
        )}

        {clip && effectiveTab === "clip" && (
          <>
            <Section title="Timing">
              <NumberField label="Start" value={clip.start} min={0} step={0.05} unit="s" onChange={(value) => onUpdateClip(clip.id, (item) => { item.start = Math.max(0, value); })} />
              <NumberField label="Duration" value={clip.duration} min={0.15} step={0.05} unit="s" onChange={(value) => onUpdateClip(clip.id, (item) => { item.duration = Math.max(0.15, value); })} />
              {clip.kind !== "text" && clip.kind !== "sticker" && clip.kind !== "image" && (
                <NumberField label="Source in" value={clip.inPoint} min={0} step={0.05} unit="s" onChange={(value) => onUpdateClip(clip.id, (item) => { item.inPoint = Math.max(0, value); })} />
              )}
            </Section>

            <Section title="Track">
              <label className="flex items-center justify-between gap-2">
                <span className="text-[0.68rem] text-[#8b8b9e]">Lane</span>
                <select
                  className="select !py-1 !text-[0.66rem]"
                  value={clip.trackId}
                  onChange={(event) => onUpdateClip(clip.id, (item) => { item.trackId = event.target.value; })}
                >
                  {project.tracks
                    .filter((track) =>
                      clip.kind === "text"
                        ? track.kind === "text"
                        : clip.kind === "audio"
                          ? track.kind === "audio" || track.kind === "music"
                          : clip.kind === "sticker"
                            ? track.kind === "overlay" || track.kind === "image" || track.kind === "video"
                            : track.kind === "video" || track.kind === "image" || track.kind === "overlay",
                    )
                    .map((track) => (
                      <option key={track.id} value={track.id}>{track.name}</option>
                    ))}
                </select>
              </label>
              <p className="text-[0.6rem] leading-relaxed text-[#646578]">Move this clip to another compatible lane.</p>
            </Section>

            {(clip.kind === "video" || clip.kind === "image") && (
              <Section title="Transition in">
                <label className="flex items-center justify-between gap-2">
                  <span className="text-[0.68rem] text-[#8b8b9e]">Type</span>
                  <select
                    className="select !py-1 !text-[0.66rem]"
                    value={clip.transition?.type ?? "none"}
                    onChange={(event) => onUpdateClip(clip.id, (item) => {
                      if (event.target.value === "none") item.transition = null;
                      else item.transition = { type: event.target.value as TransitionType, duration: item.transition?.duration ?? 0.6 };
                    })}
                  >
                    <option value="none">None</option>
                    <option value="fade">Fade through black</option>
                    <option value="dissolve">Dissolve</option>
                    <option value="slide">Slide</option>
                    <option value="zoom">Zoom push</option>
                    <option value="wipe">Wipe</option>
                    <option value="flash">Flash</option>
                  </select>
                </label>
                {clip.transition && (
                  <Slider
                    label="Duration"
                    value={clip.transition.duration}
                    min={0.2}
                    max={2}
                    step={0.05}
                    unit="s"
                    onChange={(value) => onUpdateClip(clip.id, (item) => { if (item.transition) item.transition.duration = value; })}
                  />
                )}
                <p className="text-[0.62rem] leading-relaxed text-[#6d6e82]">
                  Blends with the clip just before this one on the same lane. Includes dissolve, slide, zoom push, wipe and flash.
                </p>
              </Section>
            )}

            {clip.kind === "sticker" && (
              <Section title="Sticker">
                <label className="flex items-center justify-between gap-2">
                  <span className="text-[0.68rem] text-[#8b8b9e]">Emoji</span>
                  <input
                    value={clip.sticker ?? "✨"}
                    maxLength={8}
                    onChange={(event) => onUpdateClip(clip.id, (item) => { item.sticker = event.target.value || "✨"; item.name = `Sticker ${item.sticker}`; })}
                    className="w-[90px] rounded-md border border-white/10 bg-black/30 px-2 py-1 text-center text-[0.9rem] outline-none focus:border-white/25"
                    aria-label="Sticker emoji"
                  />
                </label>
                <div className="grid grid-cols-6 gap-1">
                  {["✨", "🌙", "💜", "🔥", "⭐", "🎧"].map((emoji) => (
                    <button
                      key={emoji}
                      className="grid h-7 place-items-center rounded-md border border-white/[0.07] bg-black/25 text-[0.9rem] hover:border-white/25"
                      onClick={() => onUpdateClip(clip.id, (item) => { item.sticker = emoji; item.name = `Sticker ${emoji}`; })}
                      aria-label={`Use ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
                <p className="text-[0.62rem] leading-relaxed text-[#6d6e82]">
                  Position, scale, rotation and opacity are in the Transform section above. Add keyframes to move it over time.
                </p>
              </Section>
            )}

            {clip.kind !== "audio" && clip.kind !== "text" && (
              <Section title="Transform">
                <NumberField label="Position X" value={valueAt(clip, "x", local)} min={-200} max={200} unit="%" onChange={(value) => onUpdateClip(clip.id, (item) => { item.transform.x = value; })} />
                <NumberField label="Position Y" value={valueAt(clip, "y", local)} min={-200} max={200} unit="%" onChange={(value) => onUpdateClip(clip.id, (item) => { item.transform.y = value; })} />
                <NumberField label="Scale" value={valueAt(clip, "scale", local)} min={0.05} max={4} step={0.01} unit="×" onChange={(value) => onUpdateClip(clip.id, (item) => { item.transform.scale = value; })} />
                <NumberField label="Rotation" value={valueAt(clip, "rotation", local)} min={-180} max={180} step={0.5} unit="°" onChange={(value) => onUpdateClip(clip.id, (item) => { item.transform.rotation = value; })} />
                <Slider label="Opacity" value={valueAt(clip, "opacity", local)} min={0} max={1} step={0.01} onChange={(value) => onUpdateClip(clip.id, (item) => { item.opacity = value; })} />
              </Section>
            )}

            {(clip.kind === "video" || clip.kind === "audio") && (
              <Section title="Time remapping">
                <NumberField label="Speed start" value={clip.speedStart} min={0.05} max={8} step={0.05} unit="×" onChange={(value) => onUpdateClip(clip.id, (item) => { item.speedStart = clamp(value, 0.05, 8); })} />
                <NumberField label="Speed end" value={clip.speedEnd} min={0.05} max={8} step={0.05} unit="×" onChange={(value) => onUpdateClip(clip.id, (item) => { item.speedEnd = clamp(value, 0.05, 8); })} />
                <label className="flex items-center justify-between gap-2">
                  <span className="text-[0.68rem] text-[#8b8b9e]">Curve</span>
                  <select
                    className="select !py-1 !text-[0.66rem]"
                    value={clip.speedEase}
                    onChange={(event) => onUpdateClip(clip.id, (item) => { item.speedEase = event.target.value as Clip["speedEase"]; })}
                  >
                    <option value="linear">Linear</option>
                    <option value="easeIn">Ease in</option>
                    <option value="easeOut">Ease out</option>
                    <option value="easeInOut">Ease in-out</option>
                  </select>
                </label>
                <div className="rounded-lg border border-white/[0.06] bg-black/20 p-2 text-[0.62rem] leading-relaxed text-[#8b8b9e]">
                  Average {averageSpeed(clip).toFixed(2)}× · uses {(sourceTimeAt(clip, clip.duration) - clip.inPoint).toFixed(2)}s of source.
                  <br />
                  Frame blending is temporal, not optical flow.
                </div>
                <Slider label="Volume" value={valueAt(clip, "volume", local)} min={0} max={1} step={0.01} onChange={(value) => onUpdateClip(clip.id, (item) => { item.volume = value; })} />
              </Section>
            )}

            {clip.kind === "text" && (
              <Section title="Position">
                <NumberField label="Position X" value={valueAt(clip, "x", local)} min={-200} max={200} unit="%" onChange={(value) => onUpdateClip(clip.id, (item) => { item.transform.x = value; })} />
                <NumberField label="Position Y" value={valueAt(clip, "y", local)} min={-200} max={200} unit="%" onChange={(value) => onUpdateClip(clip.id, (item) => { item.transform.y = value; })} />
                <NumberField label="Scale" value={valueAt(clip, "scale", local)} min={0.05} max={4} step={0.01} unit="×" onChange={(value) => onUpdateClip(clip.id, (item) => { item.transform.scale = value; })} />
                <NumberField label="Rotation" value={valueAt(clip, "rotation", local)} min={-180} max={180} step={0.5} unit="°" onChange={(value) => onUpdateClip(clip.id, (item) => { item.transform.rotation = value; })} />
                <Slider label="Opacity" value={valueAt(clip, "opacity", local)} min={0} max={1} step={0.01} onChange={(value) => onUpdateClip(clip.id, (item) => { item.opacity = value; })} />
              </Section>
            )}
          </>
        )}

        {clip && effectiveTab === "effects" && (
          <>
            <Section title="Filters">
              {EFFECTS.filter((effect) => FILTER_KEYS.includes(effect.key)).map((effect) => (
                <Slider
                  key={effect.key}
                  label={effect.label}
                  value={clip.effects[effect.key] as number}
                  min={effect.min}
                  max={effect.max}
                  step={effect.step}
                  unit={effect.unit}
                  onChange={(value) => onUpdateClip(clip.id, (item) => { item.effects[effect.key] = value as never; })}
                />
              ))}
            </Section>
            <Section title="Extra looks">
              {EFFECTS.filter((effect) => !FILTER_KEYS.includes(effect.key)).map((effect) => (
                <Slider
                  key={effect.key}
                  label={effect.label}
                  value={clip.effects[effect.key] as number}
                  min={effect.min}
                  max={effect.max}
                  step={effect.step}
                  unit={effect.unit}
                  onChange={(value) => onUpdateClip(clip.id, (item) => { item.effects[effect.key] = value as never; })}
                />
              ))}
            </Section>
            <Section title="Frame blend">
              <label className="flex items-center justify-between gap-2 text-[0.7rem]">
                <span>Temporal blend on slow motion</span>
                <input
                  type="checkbox"
                  checked={clip.effects.frameBlend}
                  onChange={(event) => onUpdateClip(clip.id, (item) => { item.effects.frameBlend = event.target.checked; })}
                  className="h-4 w-4 accent-cyan-400"
                />
              </label>
              <p className="text-[0.62rem] leading-relaxed text-[#6d6e82]">
                Blends a delayed, blurred copy of the frame. It softens slow motion. It does not estimate motion between frames.
              </p>
            </Section>
            <div className="px-3 py-3">
              <button
                className="btn btn-sm w-full"
                onClick={() =>
                  onUpdateClip(clip.id, (item) => {
                    item.effects = {
                      brightness: 1,
                      contrast: 1,
                      saturation: 1,
                      blur: 0,
                      glow: 0,
                      rgbSplit: 0,
                      glitch: 0,
                      grain: 0,
                      vignette: 0,
                      shake: 0,
                      frameBlend: false,
                    };
                  })
                }
              >
                <RotateCcw size={12} /> Reset effects
              </button>
            </div>
          </>
        )}

        {clip && effectiveTab === "text" && clip.text && (
          <>
            <Section title="Content">
              <textarea
                value={clip.text.content}
                onChange={(event) => onUpdateClip(clip.id, (item) => { if (item.text) item.text.content = event.target.value; })}
                rows={3}
                className="input resize-y text-[0.78rem]"
                placeholder="Type your title"
              />
              <label className="block">
                <span className="text-[0.68rem] text-[#8b8b9e]">Font</span>
                <select
                  className="input mt-1 py-1.5 text-[0.72rem]"
                  value={clip.text.fontFamily}
                  onChange={(event) => onUpdateClip(clip.id, (item) => { if (item.text) item.text.fontFamily = event.target.value; })}
                >
                  {fonts.map((font) => (
                    <option key={font} value={font}>{font.split(",")[0].replaceAll('"', "")}</option>
                  ))}
                </select>
              </label>
              <NumberField label="Size" value={clip.text.fontSize} min={8} max={400} step={1} unit="px" onChange={(value) => onUpdateClip(clip.id, (item) => { if (item.text) item.text.fontSize = value; })} />
              <NumberField label="Weight" value={clip.text.weight} min={100} max={900} step={100} onChange={(value) => onUpdateClip(clip.id, (item) => { if (item.text) item.text.weight = value; })} />
              <NumberField label="Tracking" value={clip.text.tracking} min={-20} max={60} step={1} unit="px" onChange={(value) => onUpdateClip(clip.id, (item) => { if (item.text) item.text.tracking = value; })} />
              <NumberField label="Line height" value={clip.text.lineHeight} min={0.6} max={3} step={0.05} onChange={(value) => onUpdateClip(clip.id, (item) => { if (item.text) item.text.lineHeight = value; })} />
            </Section>
            <Section title="Colour">
              <label className="flex items-center justify-between gap-2">
                <span className="text-[0.68rem] text-[#8b8b9e]">Text colour</span>
                <input type="color" value={clip.text.color} onChange={(event) => onUpdateClip(clip.id, (item) => { if (item.text) item.text.color = event.target.value; })} className="h-7 w-10 rounded border border-white/10 bg-transparent" />
              </label>
              <NumberField label="Outline" value={clip.text.outlineWidth} min={0} max={30} step={0.5} unit="px" onChange={(value) => onUpdateClip(clip.id, (item) => { if (item.text) item.text.outlineWidth = value; })} />
              <label className="flex items-center justify-between gap-2">
                <span className="text-[0.68rem] text-[#8b8b9e]">Outline colour</span>
                <input type="color" value={clip.text.outlineColor} onChange={(event) => onUpdateClip(clip.id, (item) => { if (item.text) item.text.outlineColor = event.target.value; })} className="h-7 w-10 rounded border border-white/10 bg-transparent" />
              </label>
              <Slider label="Shadow" value={clip.text.shadow} min={0} max={1} step={0.01} onChange={(value) => onUpdateClip(clip.id, (item) => { if (item.text) item.text.shadow = value; })} />
              <label className="flex items-center justify-between gap-2">
                <span className="text-[0.68rem] text-[#8b8b9e]">Alignment</span>
                <select className="select !py-1 !text-[0.66rem]" value={clip.text.align} onChange={(event) => onUpdateClip(clip.id, (item) => { if (item.text) item.text.align = event.target.value as "left" | "center" | "right"; })}>
                  <option value="left">Left</option>
                  <option value="center">Centre</option>
                  <option value="right">Right</option>
                </select>
              </label>
            </Section>
            <Section title="Animation preset">
              <select className="input py-1.5 text-[0.72rem]" value={clip.text.animation} onChange={(event) => onUpdateClip(clip.id, (item) => { if (item.text) item.text.animation = event.target.value as NonNullable<Clip["text"]>["animation"]; })}>
                <option value="none">None</option>
                <option value="fade">Fade</option>
                <option value="slideUp">Slide up</option>
                <option value="pop">Pop</option>
                <option value="typewriter">Typewriter</option>
              </select>
              <p className="text-[0.62rem] leading-relaxed text-[#6d6e82]">
                Animations use the clip’s own duration. Typewriter reveals characters as it plays.
              </p>
            </Section>
          </>
        )}

        {clip && effectiveTab === "keys" && (
          <>
            <Section title="Add a keyframe">
              <label className="flex items-center justify-between gap-2">
                <span className="text-[0.68rem] text-[#8b8b9e]">Property</span>
                <select className="select !py-1 !text-[0.64rem]" value={property} onChange={(event) => setProperty(event.target.value as KeyframeProperty)}>
                  {KEYFRAME_PROPERTIES.filter((item) => item.value !== "volume" || clip.kind === "video" || clip.kind === "audio").map((item) => (
                    <option key={item.value} value={item.value}>{item.label}</option>
                  ))}
                </select>
              </label>
              <button
                className="btn btn-sm w-full"
                onClick={() => {
                  const at = clamp(playhead - clip.start, 0, clip.duration);
                  const current = valueAt(clip, property, at);
                  const base = baseValue(clip, property);
                  onUpdateClip(clip.id, (item) => {
                    const existing = item.keyframes.find((key) => key.property === property && Math.abs(key.time - at) < 0.03);
                    if (existing) existing.value = current;
                    else item.keyframes.push({ id: uid("kf_"), property, time: at, value: Number.isFinite(current) ? current : base, easing: "easeInOut", bezier: [0.25, 0.1, 0.25, 1] });
                    if (property === "x") item.transform.x = base;
                    if (property === "y") item.transform.y = base;
                    if (property === "scale") item.transform.scale = base;
                    if (property === "rotation") item.transform.rotation = base;
                    if (property === "opacity") item.opacity = base;
                    if (property === "blur") item.effects.blur = base;
                    if (property === "volume") item.volume = base;
                    if (property === "brightness") item.effects.brightness = base;
                    if (property === "saturation") item.effects.saturation = base;
                    if (property === "glow") item.effects.glow = base;
                  });
                }}
              >
                <Plus size={12} /> Add at playhead ({formatTime(playhead, project.fps)})
              </button>
              <p className="text-[0.62rem] leading-relaxed text-[#6d6e82]">
                The value is taken from what the preview shows now. Add two keys to build an animation.
              </p>
            </Section>

            <Section title={`Keyframes (${clip.keyframes.length})`}>
              {clip.keyframes.length === 0 ? (
                <p className="text-[0.68rem] text-[#77788c]">No keyframes yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {[...clip.keyframes].sort((a, b) => a.time - b.time).map((key) => {
                    const meta = KEYFRAME_PROPERTIES.find((item) => item.value === key.property);
                    return (
                      <div key={key.id} className="rounded-lg border border-white/[0.07] bg-black/20 p-2">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[0.64rem] text-[#cfcfdd]">{meta?.label ?? key.property}</span>
                          <button className="grid h-5 w-5 place-items-center rounded text-[#77788c] hover:bg-rose-500/15 hover:text-rose-300" onClick={() => onUpdateClip(clip.id, (item) => { item.keyframes = item.keyframes.filter((frame) => frame.id !== key.id); })} aria-label="Delete keyframe">
                            <Trash2 size={10} />
                          </button>
                        </div>
                        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                          <NumberField label="Time" value={key.time} min={0} max={clip.duration} step={0.02} unit="s" onChange={(value) => onUpdateClip(clip.id, (item) => { const target = item.keyframes.find((frame) => frame.id === key.id); if (target) target.time = clamp(value, 0, item.duration); })} />
                          <NumberField label="Value" value={key.value} min={meta?.min ?? -100} max={meta?.max ?? 100} step={meta?.step ?? 0.1} onChange={(value) => onUpdateClip(clip.id, (item) => { const target = item.keyframes.find((frame) => frame.id === key.id); if (target) target.value = value; })} />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between">
                          <span className="text-[0.6rem] text-[#77788c]">Easing</span>
                          <select className="select !py-0.5 !text-[0.6rem]" value={key.easing} onChange={(event) => onUpdateClip(clip.id, (item) => { const target = item.keyframes.find((frame) => frame.id === key.id); if (target) target.easing = event.target.value as Easing; })}>
                            {EASINGS.map((easing) => (
                              <option key={easing.value} value={easing.value}>{easing.label}</option>
                            ))}
                          </select>
                        </div>
                        {key.easing === "bezier" && (
                          <div className="mt-1.5 grid grid-cols-4 gap-1">
                            {key.bezier.map((value, index) => (
                              <input
                                key={index}
                                type="number"
                                value={value}
                                step={0.05}
                                min={0}
                                max={1}
                                onChange={(event) => onUpdateClip(clip.id, (item) => {
                                  const target = item.keyframes.find((frame) => frame.id === key.id);
                                  if (target) {
                                    const bezier = [...target.bezier] as [number, number, number, number];
                                    bezier[index] = clamp(Number(event.target.value), 0, 1);
                                    target.bezier = bezier;
                                  }
                                })}
                                className="w-full rounded border border-white/10 bg-black/30 px-1 py-0.5 text-center font-mono text-[0.58rem]"
                                aria-label={`Bezier control ${index + 1}`}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Section>
          </>
        )}

        {clip && effectiveTab === "presets" && (
          <PresetList clip={clip} applyPreset={applyPreset} />
        )}

        {!clip && (
          <div className="px-3 py-3">
            <PresetList clip={null} applyPreset={applyPreset} />
          </div>
        )}
      </div>
    </div>
  );
}

function PresetList({ clip, applyPreset }: { clip: Clip | null; applyPreset: (preset: Preset) => void }) {
  const groups: { kind: Preset["kind"]; title: string }[] = [
    { kind: "effect", title: "Looks" },
    { kind: "speed", title: "Speed" },
    { kind: "text", title: "Text" },
    { kind: "transition", title: "Transitions" },
    { kind: "format", title: "Format" },
  ];
  return (
    <div className="space-y-3.5">
      {groups.map((group) => (
        <div key={group.kind}>
          <p className="eyebrow mb-1.5">{group.title}</p>
          <div className="space-y-1.5">
            {PRESETS.filter((preset) => preset.kind === group.kind).map((preset) => {
              const needsClip = group.kind === "effect" || group.kind === "speed" || group.kind === "transition";
              return (
                <button
                  key={preset.id}
                  disabled={needsClip && !clip}
                  onClick={() => applyPreset(preset)}
                  className="w-full rounded-lg border border-white/[0.08] p-2 text-left transition-colors hover:border-white/20 hover:bg-white/[0.04] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span className="block text-[0.7rem] font-medium">{preset.name}</span>
                  <span className="mt-0.5 block text-[0.6rem] leading-relaxed text-[#7c7d90]">{preset.description}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <p className="text-[0.6rem] leading-relaxed text-[#646578]">
        Presets are editable starting points. “Velocity ramp” uses a speed curve and temporal blending, not optical flow.
      </p>
    </div>
  );
}
