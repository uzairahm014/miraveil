import {
  clamp,
  defaultEffects,
  defaultText,
  makeProject,
  uid,
  type Clip,
  type Easing,
  type Effects,
  type Keyframe,
  type KeyframeProperty,
  type Project,
  type TextSpec,
  type Track,
} from "./types";

const KEYFRAME_PROPERTIES = new Set<KeyframeProperty>([
  "x",
  "y",
  "scale",
  "rotation",
  "opacity",
  "blur",
  "volume",
  "brightness",
  "saturation",
  "glow",
]);

const EASINGS = new Set<Easing>(["linear", "easeIn", "easeOut", "easeInOut", "bezier"]);

export const TEMPLATE_FORMAT = "miraveil-template";

export function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || "miraveil-template";
}

/**
 * A portable template keeps the format, tracks and title clips. Imported media
 * stays on the original device and is never embedded in the JSON.
 */
export function textOnlyTemplate(source: Project, name: string): Project {
  const textTracks = source.tracks.filter((track) => track.kind === "text");
  const fallbackTrack = textTracks[0]?.id ?? source.tracks[0]?.id ?? "track-text";
  return {
    ...source,
    id: `tpl_${uid()}`,
    name: `${name} template`.slice(0, 80),
    assets: [],
    clips: source.clips
      .filter((clip) => clip.kind === "text")
      .map((clip) => ({
        ...clip,
        id: uid("clip_"),
        trackId: textTracks.some((track) => track.id === clip.trackId) ? clip.trackId : fallbackTrack,
        assetId: undefined,
      })),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function templateEnvelope(source: Project, name: string) {
  return {
    format: TEMPLATE_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    note: "Timeline settings, tracks and text clips. Imported media is not included.",
    project: textOnlyTemplate(source, name),
  };
}

/** Accepts a Miraveil template envelope or a raw project object. */
export function projectFromTemplateFile(value: unknown, fallbackName: string): Project | null {
  if (!value || typeof value !== "object") return null;
  const envelope = value as { project?: unknown; format?: unknown };
  const raw = (envelope.project && typeof envelope.project === "object" ? envelope.project : value) as Partial<Project> & {
    [key: string]: unknown;
  };
  if (!raw || !Array.isArray(raw.clips) || !Array.isArray(raw.tracks)) return null;

  const base = makeProject(
    fallbackName.replace(/\.(miraveil\.)?json$/i, "").slice(0, 80) || "Imported template",
  );
  if (typeof raw.name === "string" && raw.name.trim()) base.name = raw.name.trim().slice(0, 80);
  if (Number.isFinite(Number(raw.width))) base.width = Math.min(7680, Math.max(160, Math.round(Number(raw.width))));
  if (Number.isFinite(Number(raw.height))) base.height = Math.min(7680, Math.max(160, Math.round(Number(raw.height))));
  if (Number.isFinite(Number(raw.fps))) base.fps = Math.min(120, Math.max(12, Math.round(Number(raw.fps))));
  if (typeof raw.background === "string" && /^#[0-9a-f]{6}$/i.test(raw.background)) base.background = raw.background;

  const kinds = new Set(["video", "overlay", "text", "audio"]);
  const seenTracks = new Set<string>();
  const tracks = (raw.tracks as unknown[])
    .filter((track): track is Track => {
      if (!track || typeof track !== "object") return false;
      const item = track as Partial<Track>;
      return Boolean(item.id && item.name && item.kind && kinds.has(item.kind));
    })
    .filter((track) => {
      const id = String(track.id).slice(0, 40);
      if (seenTracks.has(id)) return false;
      seenTracks.add(id);
      return true;
    })
    .slice(0, 12)
    .map((track) => ({
      id: String(track.id).slice(0, 40),
      name: String(track.name).slice(0, 40),
      kind: track.kind,
      locked: Boolean(track.locked),
      muted: Boolean(track.muted),
      hidden: Boolean(track.hidden),
    }));
  if (tracks.length > 0) base.tracks = tracks;

  const trackIds = new Set(base.tracks.map((track) => track.id));
  const textTrack = base.tracks.find((track) => track.kind === "text")?.id ?? base.tracks[0].id;
  const clips = (raw.clips as unknown[])
    .filter((clip): clip is Clip => {
      if (!clip || typeof clip !== "object") return false;
      const item = clip as Partial<Clip>;
      return item.kind === "text" && typeof item.duration === "number" && Number.isFinite(item.duration);
    })
    .slice(0, 120)
    .map((clip) => normalizeTextClip(clip, trackIds.has(clip.trackId) ? clip.trackId : textTrack));
  base.clips = clips;
  base.updatedAt = new Date().toISOString();
  return base;
}

/** Rebuilds a fully valid text clip so a hand-edited template cannot crash the renderer. */
function normalizeTextClip(clip: Partial<Clip>, trackId: string): Clip {
  const effects = defaultEffects();
  const rawEffects = (clip.effects ?? {}) as Partial<Effects>;
  for (const key of [
    "brightness",
    "contrast",
    "saturation",
    "blur",
    "glow",
    "rgbSplit",
    "glitch",
    "grain",
    "vignette",
    "shake",
  ] as const) {
    const value = Number(rawEffects[key]);
    if (Number.isFinite(value)) effects[key] = Math.max(0, value);
  }
  effects.frameBlend = Boolean(rawEffects.frameBlend);

  const text = defaultText("YOUR TEXT");
  const rawText = (clip.text ?? {}) as Partial<TextSpec>;
  if (typeof rawText.content === "string") text.content = rawText.content.slice(0, 2000);
  if (typeof rawText.fontFamily === "string") text.fontFamily = rawText.fontFamily.slice(0, 160);
  if (Number.isFinite(Number(rawText.fontSize))) text.fontSize = clamp(Number(rawText.fontSize), 8, 400);
  if (Number.isFinite(Number(rawText.weight))) text.weight = clamp(Number(rawText.weight), 100, 900);
  if (typeof rawText.color === "string" && /^#[0-9a-f]{6}$/i.test(rawText.color)) text.color = rawText.color;
  if (rawText.align === "left" || rawText.align === "center" || rawText.align === "right") text.align = rawText.align;
  if (Number.isFinite(Number(rawText.tracking))) text.tracking = clamp(Number(rawText.tracking), -20, 60);
  if (Number.isFinite(Number(rawText.lineHeight))) text.lineHeight = clamp(Number(rawText.lineHeight), 0.6, 3);
  if (Number.isFinite(Number(rawText.outlineWidth))) text.outlineWidth = clamp(Number(rawText.outlineWidth), 0, 30);
  if (typeof rawText.outlineColor === "string" && /^#[0-9a-f]{6}$/i.test(rawText.outlineColor)) {
    text.outlineColor = rawText.outlineColor;
  }
  if (Number.isFinite(Number(rawText.shadow))) text.shadow = clamp(Number(rawText.shadow), 0, 1);
  if (["none", "fade", "slideUp", "pop", "typewriter"].includes(String(rawText.animation))) {
    text.animation = rawText.animation as TextSpec["animation"];
  }

  const transform = {
    x: clamp(Number(clip.transform?.x) || 0, -400, 400),
    y: clamp(Number(clip.transform?.y) || 0, -400, 400),
    scale: clamp(Number(clip.transform?.scale) || 1, 0.05, 4),
    rotation: clamp(Number(clip.transform?.rotation) || 0, -180, 180),
  };

  const keyframes: Keyframe[] = (Array.isArray(clip.keyframes) ? clip.keyframes : [])
    .flatMap((key): Keyframe[] => {
      if (!key || typeof key !== "object") return [];
      const property = String(key.property ?? "") as KeyframeProperty;
      if (!KEYFRAME_PROPERTIES.has(property)) return [];
      const value = Number(key.value);
      const time = Number(key.time);
      if (!Number.isFinite(value) || !Number.isFinite(time)) return [];
      const easing = EASINGS.has(key.easing) ? key.easing : "linear";
      const bezier: [number, number, number, number] =
        Array.isArray(key.bezier) && key.bezier.length === 4
          ? ([0, 1, 2, 3].map((index) => clamp(Number(key.bezier[index]) || 0, 0, 1)) as [number, number, number, number])
          : [0.25, 0.1, 0.25, 1];
      return [
        {
          id: uid("kf_"),
          property,
          time: clamp(time, 0, 3600),
          value,
          easing,
          bezier,
        },
      ];
    })
    .slice(0, 200);

  return {
    id: uid("clip_"),
    trackId,
    kind: "text",
    name: (typeof clip.name === "string" ? clip.name : text.content).slice(0, 80) || "Title",
    start: Math.max(0, Number(clip.start) || 0),
    duration: Math.max(0.15, Math.min(3600, Number(clip.duration) || 4)),
    inPoint: 0,
    transform,
    opacity: clamp(Number(clip.opacity ?? 1), 0, 1),
    volume: 1,
    effects,
    text,
    speedStart: 1,
    speedEnd: 1,
    speedEase: "linear",
    keyframes,
    colour: typeof clip.colour === "string" && /^#[0-9a-f]{6}$/i.test(clip.colour) ? clip.colour : undefined,
  };
}
