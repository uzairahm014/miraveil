// Shared editor model. Pure functions only: safe to import from the client and from tests.

export type ClipKind = "video" | "image" | "audio" | "text" | "sticker";
export type TrackKind = "video" | "image" | "overlay" | "text" | "audio" | "music";
export type Easing = "linear" | "easeIn" | "easeOut" | "easeInOut" | "bezier";
export type TransitionType = "fade" | "dissolve" | "slide" | "zoom" | "wipe" | "flash";
export type ClipTransition = { type: TransitionType; duration: number };

export type KeyframeProperty =
  | "x"
  | "y"
  | "scale"
  | "rotation"
  | "opacity"
  | "blur"
  | "volume"
  | "brightness"
  | "saturation"
  | "glow";

export type Keyframe = {
  id: string;
  property: KeyframeProperty;
  /** Seconds from the start of the clip. */
  time: number;
  value: number;
  easing: Easing;
  bezier: [number, number, number, number];
};

export type Effects = {
  brightness: number;
  contrast: number;
  saturation: number;
  blur: number;
  glow: number;
  rgbSplit: number;
  glitch: number;
  grain: number;
  vignette: number;
  shake: number;
  frameBlend: boolean;
};

export type TextSpec = {
  content: string;
  fontFamily: string;
  fontSize: number;
  weight: number;
  color: string;
  align: "left" | "center" | "right";
  tracking: number;
  lineHeight: number;
  outlineWidth: number;
  outlineColor: string;
  shadow: number;
  animation: "none" | "fade" | "slideUp" | "pop" | "typewriter";
};

export type Clip = {
  id: string;
  trackId: string;
  kind: ClipKind;
  name: string;
  assetId?: string;
  /** Seconds on the timeline. */
  start: number;
  duration: number;
  /** Seconds into the source file. */
  inPoint: number;
  transform: { x: number; y: number; scale: number; rotation: number };
  opacity: number;
  volume: number;
  effects: Effects;
  text?: TextSpec;
  /** Emoji sticker content for a sticker clip. */
  sticker?: string;
  /** Visual transition at the start, blended with the previous clip on the track. */
  transition?: ClipTransition | null;
  /** Time remapping: a two point speed curve. 1 = normal speed. */
  speedStart: number;
  speedEnd: number;
  speedEase: "linear" | "easeIn" | "easeOut" | "easeInOut";
  keyframes: Keyframe[];
  colour?: string;
};

export type Track = {
  id: string;
  name: string;
  kind: TrackKind;
  locked: boolean;
  muted: boolean;
  hidden: boolean;
};

export type AssetKind = "video" | "image" | "audio" | "font";

export type Asset = {
  id: string;
  /** Private stored-file id. Set when the project is saved to an account. */
  uploadId?: string;
  name: string;
  kind: AssetKind;
  mime: string;
  size: number;
  duration?: number;
  width?: number;
  height?: number;
  family?: string;
};

export type Project = {
  id: string;
  name: string;
  width: number;
  height: number;
  fps: number;
  background: string;
  tracks: Track[];
  clips: Clip[];
  assets: Asset[];
  createdAt: string;
  updatedAt: string;
};

export type ProjectSummary = {
  id: string;
  name: string;
  thumb: string | null;
  updatedAt: string;
  local?: boolean;
};

export const TEXT_FONTS = [
  "Sora, Segoe UI, sans-serif",
  "Inter, Segoe UI, sans-serif",
  "Georgia, serif",
  "Courier New, monospace",
  "Impact, Haettenschweiler, sans-serif",
  "Trebuchet MS, sans-serif",
];

export const KEYFRAME_PROPERTIES: { value: KeyframeProperty; label: string; min: number; max: number; step: number; unit: string }[] = [
  { value: "x", label: "Position X", min: -100, max: 100, step: 0.5, unit: "%" },
  { value: "y", label: "Position Y", min: -100, max: 100, step: 0.5, unit: "%" },
  { value: "scale", label: "Scale", min: 0.05, max: 4, step: 0.01, unit: "×" },
  { value: "rotation", label: "Rotation", min: -180, max: 180, step: 0.5, unit: "°" },
  { value: "opacity", label: "Opacity", min: 0, max: 1, step: 0.01, unit: "" },
  { value: "blur", label: "Blur", min: 0, max: 40, step: 0.5, unit: "px" },
  { value: "volume", label: "Volume", min: 0, max: 1, step: 0.01, unit: "" },
  { value: "brightness", label: "Brightness", min: 0.1, max: 2, step: 0.01, unit: "" },
  { value: "saturation", label: "Saturation", min: 0, max: 2.5, step: 0.01, unit: "" },
  { value: "glow", label: "Glow", min: 0, max: 1, step: 0.01, unit: "" },
];

export function uid(prefix = ""): string {
  const rand = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().replaceAll("-", "").slice(0, 12)
    : Math.random().toString(36).slice(2, 14);
  return `${prefix}${rand}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function defaultEffects(): Effects {
  return {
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
}

export function defaultText(content = "YOUR TEXT"): TextSpec {
  return {
    content,
    fontFamily: "Sora, Segoe UI, sans-serif",
    fontSize: 72,
    weight: 700,
    color: "#ffffff",
    align: "center",
    tracking: 0,
    lineHeight: 1.15,
    outlineWidth: 0,
    outlineColor: "#05050a",
    shadow: 0.35,
    animation: "fade",
  };
}

export function defaultTracks(): Track[] {
  return [
    { id: "track-video", name: "Video 1", kind: "video", locked: false, muted: false, hidden: false },
    { id: "track-image", name: "Images", kind: "image", locked: false, muted: false, hidden: false },
    { id: "track-overlay", name: "Stickers", kind: "overlay", locked: false, muted: false, hidden: false },
    { id: "track-text", name: "Titles", kind: "text", locked: false, muted: false, hidden: false },
    { id: "track-audio", name: "Audio", kind: "audio", locked: false, muted: false, hidden: false },
    { id: "track-music", name: "Music", kind: "music", locked: false, muted: false, hidden: false },
  ];
}

/**
 * Adds the separate image and music lanes to older projects, and puts every
 * lane in a stable order. Existing clips keep their track ids.
 */
export function withStandardTracks(project: Project): Project {
  const order: TrackKind[] = ["video", "image", "overlay", "text", "audio", "music"];
  const tracks = [...project.tracks].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  for (const required of defaultTracks()) {
    if (tracks.some((track) => track.kind === required.kind)) continue;
    tracks.push({ ...required, id: uid("track_") });
  }
  tracks.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  if (tracks.length === project.tracks.length && tracks.every((track, index) => track.id === project.tracks[index].id)) {
    return project;
  }
  return { ...project, tracks };
}

export function makeProject(name = "Untitled edit"): Project {
  const now = new Date().toISOString();
  return {
    id: uid("prj_"),
    name,
    width: 1920,
    height: 1080,
    fps: 30,
    background: "#05050a",
    tracks: defaultTracks(),
    clips: [],
    assets: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function projectEnd(project: Project): number {
  const end = project.clips.reduce((max, clip) => Math.max(max, clip.start + clip.duration), 0);
  return Math.max(12, Math.ceil(end + 2));
}

export function makeClip(kind: ClipKind, asset: Asset | null, trackId: string, start: number): Clip {
  const duration =
    kind === "text" || kind === "sticker" ? 4 : kind === "image" ? 5 : clamp(asset?.duration ?? 6, 0.2, 3600);
  return {
    id: uid("clip_"),
    trackId,
    kind,
    name: kind === "text" ? "Title" : kind === "sticker" ? "Sticker" : (asset?.name ?? "Clip"),
    assetId: asset?.id,
    start: Math.max(0, start),
    duration,
    inPoint: 0,
    transform: { x: 0, y: 0, scale: 1, rotation: 0 },
    opacity: 1,
    volume: 1,
    effects: defaultEffects(),
    text: kind === "text" ? defaultText() : undefined,
    sticker: kind === "sticker" ? "✨" : undefined,
    transition: null,
    speedStart: 1,
    speedEnd: 1,
    speedEase: "linear",
    keyframes: [],
    colour: kind === "text" ? undefined : "#0b0c12",
  };
}

export function bezierEase(x1: number, y1: number, x2: number, y2: number, x: number): number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  let low = 0;
  let high = 1;
  let t = clamp(x, 0, 1);
  for (let i = 0; i < 24; i++) {
    const current = sampleX(t);
    if (Math.abs(current - x) < 1e-4) break;
    if (current < x) low = t;
    else high = t;
    t = (low + high) / 2;
  }
  return sampleY(t);
}

export function easeValue(easing: Easing, x: number, bezier: [number, number, number, number] = [0.25, 0.1, 0.25, 1]): number {
  const t = clamp(x, 0, 1);
  switch (easing) {
    case "linear":
      return t;
    case "easeIn":
      return t * t;
    case "easeOut":
      return 1 - (1 - t) * (1 - t);
    case "easeInOut":
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    case "bezier":
      return bezierEase(bezier[0], bezier[1], bezier[2], bezier[3], t);
    default:
      return t;
  }
}

export function baseValue(clip: Clip, property: KeyframeProperty): number {
  switch (property) {
    case "x":
      return clip.transform.x;
    case "y":
      return clip.transform.y;
    case "scale":
      return clip.transform.scale;
    case "rotation":
      return clip.transform.rotation;
    case "opacity":
      return clip.opacity;
    case "blur":
      return clip.effects.blur;
    case "volume":
      return clip.volume;
    case "brightness":
      return clip.effects.brightness;
    case "saturation":
      return clip.effects.saturation;
    case "glow":
      return clip.effects.glow;
    default:
      return 0;
  }
}

/** Applies the property keyframes at a clip-local time. */
export function valueAt(clip: Clip, property: KeyframeProperty, localTime: number): number {
  const base = baseValue(clip, property);
  const frames = clip.keyframes
    .filter((k) => k.property === property)
    .sort((a, b) => a.time - b.time);
  if (frames.length === 0) return base;
  if (localTime <= frames[0].time) return frames[0].value;
  if (localTime >= frames[frames.length - 1].time) return frames[frames.length - 1].value;
  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i];
    const b = frames[i + 1];
    if (localTime >= a.time && localTime <= b.time) {
      const span = b.time - a.time || 1;
      const eased = easeValue(a.easing, (localTime - a.time) / span, a.bezier);
      return a.value + (b.value - a.value) * eased;
    }
  }
  return base;
}

/** Speed multiplier at a clip-local time, with a two-point ramp. */
export function speedAt(clip: Clip, localTime: number): number {
  if (clip.kind === "text" || clip.kind === "image") return 1;
  const x = clip.duration > 0 ? clamp(localTime / clip.duration, 0, 1) : 0;
  const mix = easeValue(clip.speedEase, x);
  return clamp(clip.speedStart + (clip.speedEnd - clip.speedStart) * mix, 0.05, 8);
}

/** Source file time for a clip-local timeline time, integrating the speed curve. */
export function sourceTimeAt(clip: Clip, localTime: number): number {
  if (clip.kind === "text" || clip.kind === "image") return clip.inPoint;
  const d = clamp(localTime, 0, clip.duration);
  if (d <= 0) return clip.inPoint;
  const steps = 24;
  let acc = 0;
  for (let i = 0; i < steps; i++) {
    acc += speedAt(clip, ((i + 0.5) / steps) * d);
  }
  return clip.inPoint + (acc / steps) * d;
}

export function averageSpeed(clip: Clip): number {
  return clip.duration > 0 ? (sourceTimeAt(clip, clip.duration) - clip.inPoint) / clip.duration : 1;
}

export function clipsAt(project: Project, time: number): Clip[] {
  return project.clips.filter((clip) => time >= clip.start && time < clip.start + clip.duration);
}

export function makeStickerClip(emoji: string, trackId: string, start: number): Clip {
  const clip = makeClip("sticker", null, trackId, start);
  clip.sticker = emoji || "✨";
  clip.name = `Sticker ${clip.sticker}`;
  return clip;
}

export function trackOrder(project: Project): Track[] {
  // video, image, overlay, text and stickers render in layers; audio and music are handled separately.
  const order: TrackKind[] = ["video", "image", "overlay", "text", "audio", "music"];
  return [...project.tracks].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

export function formatTime(seconds: number, fps = 30): string {
  const safe = Math.max(0, seconds);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  const f = Math.floor((safe % 1) * fps);
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}.${f.toString().padStart(2, "0")}`;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export function snapValue(value: number, candidates: number[], threshold: number): { value: number; snapped: number | null } {
  let best: number | null = null;
  let bestDistance = threshold;
  for (const candidate of candidates) {
    const distance = Math.abs(candidate - value);
    if (distance <= bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best === null ? { value, snapped: null } : { value: best, snapped: best };
}
