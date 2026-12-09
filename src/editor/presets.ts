import {
  clamp,
  defaultText,
  easeValue,
  projectEnd,
  speedAt,
  uid,
  valueAt,
  type Clip,
  type Project,
} from "./types";

export type PresetKind = "effect" | "speed" | "format" | "text" | "transition";

export type Preset = {
  id: string;
  name: string;
  description: string;
  kind: PresetKind;
  apply: (project: Project, selected: Clip | null, playhead: number) => { project: Project; selectedId?: string };
};

function clone(project: Project): Project {
  return JSON.parse(JSON.stringify(project)) as Project;
}

function withSelected(project: Project, selected: Clip | null, fn: (clip: Clip) => void): Project {
  if (!selected) return project;
  const next = clone(project);
  const clip = next.clips.find((c) => c.id === selected.id);
  if (!clip) return project;
  fn(clip);
  clip.name = clip.name;
  next.updatedAt = new Date().toISOString();
  return next;
}

function addOpacityKeys(clip: Clip, points: { time: number; value: number }[]) {
  clip.keyframes = clip.keyframes.filter((k) => k.property !== "opacity");
  for (const point of points) {
    clip.keyframes.push({
      id: uid("kf_"),
      property: "opacity",
      time: point.time,
      value: point.value,
      easing: "easeInOut",
      bezier: [0.25, 0.1, 0.25, 1],
    });
  }
}

function addTextClip(project: Project, playhead: number, content: string, animation: "fade" | "slideUp" | "pop" | "typewriter"): { project: Project; selectedId: string } {
  const next = clone(project);
  const textTrack = next.tracks.find((t) => t.kind === "text") ?? next.tracks[0];
  const text = defaultText(content);
  text.animation = animation;
  text.fontSize = next.width > next.height ? 88 : 64;
  const clip: Clip = {
    id: uid("clip_"),
    trackId: textTrack.id,
    kind: "text",
    name: content.slice(0, 24) || "Title",
    start: Math.max(0, playhead),
    duration: 4,
    inPoint: 0,
    transform: { x: 0, y: 0, scale: 1, rotation: 0 },
    opacity: 1,
    volume: 1,
    effects: {
      brightness: 1,
      contrast: 1,
      saturation: 1,
      blur: 0,
      glow: 0.15,
      rgbSplit: 0,
      glitch: 0,
      grain: 0,
      vignette: 0,
      shake: 0,
      frameBlend: false,
    },
    text,
    speedStart: 1,
    speedEnd: 1,
    speedEase: "linear",
    keyframes: [],
  };
  next.clips.push(clip);
  next.updatedAt = new Date().toISOString();
  return { project: next, selectedId: clip.id };
}

export const PRESETS: Preset[] = [
  {
    id: "cinematic-grade",
    name: "Cinematic grade",
    description: "Teal shadows, gentle contrast, 35mm grain and a soft vignette.",
    kind: "effect",
    apply: (project, selected) => ({
      project: withSelected(project, selected, (clip) => {
        clip.effects.contrast = 1.12;
        clip.effects.saturation = 0.92;
        clip.effects.brightness = 0.96;
        clip.effects.grain = 0.16;
        clip.effects.vignette = 0.4;
      }),
    }),
  },
  {
    id: "night-drive",
    name: "Night drive",
    description: "Lifted blacks, cyan highlights and a neon bloom.",
    kind: "effect",
    apply: (project, selected) => ({
      project: withSelected(project, selected, (clip) => {
        clip.effects.brightness = 0.9;
        clip.effects.contrast = 1.18;
        clip.effects.saturation = 1.18;
        clip.effects.glow = 0.42;
        clip.effects.rgbSplit = 0.18;
        clip.effects.vignette = 0.22;
      }),
    }),
  },
  {
    id: "glitch-intro",
    name: "Glitch intro",
    description: "RGB split, datamosh slices and a fast fade-in.",
    kind: "effect",
    apply: (project, selected) => {
      const next = withSelected(project, selected, (clip) => {
        clip.effects.rgbSplit = 0.55;
        clip.effects.glitch = 0.5;
        clip.effects.grain = 0.12;
        addOpacityKeys(clip, [
          { time: 0, value: 0 },
          { time: Math.min(0.45, clip.duration), value: 1 },
        ]);
      });
      return { project: next };
    },
  },
  {
    id: "velocity-ramp",
    name: "Velocity ramp",
    description: "3× into 0.25× slow motion with an eased speed curve.",
    kind: "speed",
    apply: (project, selected) => {
      const next = withSelected(project, selected, (clip) => {
        clip.speedStart = 3;
        clip.speedEnd = 0.25;
        clip.speedEase = "easeInOut";
        clip.effects.frameBlend = true;
      });
      return { project: next };
    },
  },
  {
    id: "slow-motion",
    name: "Slow motion",
    description: "0.35× constant speed. Frame blend uses a temporal trail.",
    kind: "speed",
    apply: (project, selected) => ({
      project: withSelected(project, selected, (clip) => {
        clip.speedStart = 0.35;
        clip.speedEnd = 0.35;
        clip.effects.frameBlend = true;
      }),
    }),
  },
  {
    id: "impact-zoom",
    name: "Anime impact",
    description: "Snap zoom, shake and a glow pulse on the selected clip.",
    kind: "effect",
    apply: (project, selected) => {
      const next = withSelected(project, selected, (clip) => {
        clip.effects.shake = 0.55;
        clip.effects.glow = 0.5;
        clip.keyframes = clip.keyframes.filter((k) => k.property !== "scale");
        const base = clip.transform.scale;
        clip.keyframes.push(
          { id: uid("kf_"), property: "scale", time: 0, value: base, easing: "easeOut", bezier: [0.25, 0.1, 0.25, 1] },
          { id: uid("kf_"), property: "scale", time: Math.min(0.12, clip.duration), value: base * 1.12, easing: "easeInOut", bezier: [0.25, 0.1, 0.25, 1] },
          { id: uid("kf_"), property: "scale", time: Math.min(0.5, clip.duration), value: base, easing: "easeInOut", bezier: [0.25, 0.1, 0.25, 1] },
        );
      });
      return { project: next };
    },
  },
  {
    id: "caption-pop",
    name: "Caption pop",
    description: "Adds a bold caption with a pop animation at the playhead.",
    kind: "text",
    apply: (project, _selected, playhead) => {
      const { project: next, selectedId } = addTextClip(project, playhead, "SAY IT LOUD", "pop");
      return { project: next, selectedId };
    },
  },
  {
    id: "title-fade",
    name: "Title fade",
    description: "Adds a clean centred title with a slow fade.",
    kind: "text",
    apply: (project, _selected, playhead) => addTextClip(project, playhead, "AFTER DARK", "fade"),
  },
  {
    id: "fade-in",
    name: "Fade in",
    description: "Opacity keyframes from black over half a second.",
    kind: "transition",
    apply: (project, selected) => ({
      project: withSelected(project, selected, (clip) => {
        addOpacityKeys(clip, [
          { time: 0, value: 0 },
          { time: Math.min(0.6, clip.duration), value: 1 },
        ]);
      }),
    }),
  },
  {
    id: "fade-out",
    name: "Fade out",
    description: "Opacity keyframes to black at the end of the clip.",
    kind: "transition",
    apply: (project, selected) => ({
      project: withSelected(project, selected, (clip) => {
        addOpacityKeys(clip, [
          { time: Math.max(0, clip.duration - 0.6), value: 1 },
          { time: clip.duration, value: 0 },
        ]);
      }),
    }),
  },
  {
    id: "whip-pan",
    name: "Whip pan",
    description: "Fast sideways blur into the next shot. A real keyframed transition, not a crossfade.",
    kind: "transition",
    apply: (project, selected) => ({
      project: withSelected(project, selected, (clip) => {
        clip.keyframes = clip.keyframes.filter((k) => k.property !== "x" && k.property !== "blur" && k.property !== "opacity");
        clip.keyframes.push(
          { id: uid("kf_"), property: "x", time: 0, value: -100, easing: "easeIn", bezier: [0.25, 0.1, 0.25, 1] },
          { id: uid("kf_"), property: "x", time: Math.min(0.35, clip.duration), value: 100, easing: "easeOut", bezier: [0.25, 0.1, 0.25, 1] },
          { id: uid("kf_"), property: "x", time: Math.min(0.6, clip.duration), value: 0, easing: "easeOut", bezier: [0.25, 0.1, 0.25, 1] },
          { id: uid("kf_"), property: "blur", time: 0, value: 18, easing: "easeOut", bezier: [0.25, 0.1, 0.25, 1] },
          { id: uid("kf_"), property: "blur", time: Math.min(0.6, clip.duration), value: 0, easing: "easeOut", bezier: [0.25, 0.1, 0.25, 1] },
          { id: uid("kf_"), property: "opacity", time: 0, value: 0, easing: "easeOut", bezier: [0.25, 0.1, 0.25, 1] },
          { id: uid("kf_"), property: "opacity", time: Math.min(0.18, clip.duration), value: 1, easing: "easeOut", bezier: [0.25, 0.1, 0.25, 1] },
        );
      }),
    }),
  },
  {
    id: "zoom-blur",
    name: "Zoom blur",
    description: "Snap zoom with a blur that clears. Good for a beat drop.",
    kind: "transition",
    apply: (project, selected) => ({
      project: withSelected(project, selected, (clip) => {
        clip.keyframes = clip.keyframes.filter((k) => k.property !== "scale" && k.property !== "blur");
        const base = clip.transform.scale;
        clip.keyframes.push(
          { id: uid("kf_"), property: "scale", time: 0, value: base * 1.35, easing: "easeOut", bezier: [0.25, 0.1, 0.25, 1] },
          { id: uid("kf_"), property: "scale", time: Math.min(0.55, clip.duration), value: base, easing: "easeOut", bezier: [0.25, 0.1, 0.25, 1] },
          { id: uid("kf_"), property: "blur", time: 0, value: 16, easing: "easeOut", bezier: [0.25, 0.1, 0.25, 1] },
          { id: uid("kf_"), property: "blur", time: Math.min(0.55, clip.duration), value: 0, easing: "easeOut", bezier: [0.25, 0.1, 0.25, 1] },
        );
      }),
    }),
  },
  {
    id: "face-glow",
    name: "Face glow",
    description: "Lifts skin brightness and adds a soft bloom. A colour effect, not face tracking.",
    kind: "effect",
    apply: (project, selected) => ({
      project: withSelected(project, selected, (clip) => {
        clip.effects.brightness = 1.08;
        clip.effects.saturation = 1.05;
        clip.effects.glow = 0.35;
      }),
    }),
  },
  {
    id: "body-pop",
    name: "Body pop",
    description: "Adds contrast and colour separation to the subject. A colour effect, not body reshaping.",
    kind: "effect",
    apply: (project, selected) => ({
      project: withSelected(project, selected, (clip) => {
        clip.effects.contrast = 1.12;
        clip.effects.saturation = 1.18;
        clip.effects.vignette = 0.18;
      }),
    }),
  },
  {
    id: "format-wide",
    name: "16:9 widescreen",
    description: "1920 × 1080 at 30 fps.",
    kind: "format",
    apply: (project) => {
      const next = clone(project);
      next.width = 1920;
      next.height = 1080;
      next.fps = 30;
      return { project: next };
    },
  },
  {
    id: "format-vertical",
    name: "9:16 story",
    description: "1080 × 1920 at 30 fps for Shorts, Reels and TikTok.",
    kind: "format",
    apply: (project) => {
      const next = clone(project);
      next.width = 1080;
      next.height = 1920;
      next.fps = 30;
      return { project: next };
    },
  },
  {
    id: "format-square",
    name: "1:1 square",
    description: "1080 × 1080 at 30 fps.",
    kind: "format",
    apply: (project) => {
      const next = clone(project);
      next.width = 1080;
      next.height = 1080;
      next.fps = 30;
      return { project: next };
    },
  },
  {
    id: "format-portrait",
    name: "4:5 portrait",
    description: "1080 × 1350 at 30 fps.",
    kind: "format",
    apply: (project) => {
      const next = clone(project);
      next.width = 1080;
      next.height = 1350;
      next.fps = 30;
      return { project: next };
    },
  },
];

export type Template = {
  id: string;
  name: string;
  description: string;
  width: number;
  height: number;
  build: () => Project;
};

export const TEMPLATES: Template[] = [
  {
    id: "amv-wide",
    name: "AMV widescreen",
    description: "1920 × 1080, cinematic grade on the first clip, title track ready.",
    width: 1920,
    height: 1080,
    build: () => {
      const project: Project = {
        ...emptyProject("AMV widescreen"),
        width: 1920,
        height: 1080,
      };
      const { project: next } = addTextClip(project, 0, "MIRAVEIL / AMV", "fade");
      next.tracks.find((t) => t.kind === "text")!.name = "AMV titles";
      return next;
    },
  },
  {
    id: "story-vertical",
    name: "9:16 story edit",
    description: "1080 × 1920 with a pop caption at the start.",
    width: 1080,
    height: 1920,
    build: () => {
      const project = { ...emptyProject("Story edit"), width: 1080, height: 1920 };
      return addTextClip(project, 0, "WATCH THIS", "pop").project;
    },
  },
  {
    id: "glitch-open",
    name: "Glitch opening",
    description: "16:9 opening title with a glitch intro preset on the title clip.",
    width: 1920,
    height: 1080,
    build: () => {
      const project = emptyProject("Glitch opening");
      const { project: next, selectedId } = addTextClip(project, 0, "SYSTEM ONLINE", "typewriter");
      const selected = next.clips.find((c) => c.id === selectedId) ?? null;
      const preset = PRESETS.find((p) => p.id === "glitch-intro")!;
      return preset.apply(next, selected, 0).project;
    },
  },
];

function emptyProject(name: string): Project {
  const now = new Date().toISOString();
  return {
    id: uid("prj_"),
    name,
    width: 1920,
    height: 1080,
    fps: 30,
    background: "#05050a",
    tracks: [
      { id: "track-video", name: "Video 1", kind: "video", locked: false, muted: false, hidden: false },
      { id: "track-overlay", name: "Overlay", kind: "overlay", locked: false, muted: false, hidden: false },
      { id: "track-text", name: "Titles", kind: "text", locked: false, muted: false, hidden: false },
      { id: "track-audio", name: "Audio", kind: "audio", locked: false, muted: false, hidden: false },
    ],
    clips: [],
    assets: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function transitionLabel(clip: Clip): string {
  const speed = speedAt(clip, clip.duration / 2);
  if (Math.abs(speed - 1) < 0.01) return "1×";
  return `${speed.toFixed(2)}×`;
}

export function clipProgressLabel(clip: Clip, playhead: number): string {
  if (playhead < clip.start) return "before";
  if (playhead > clip.start + clip.duration) return "after";
  return `${Math.round(valueAt(clip, "opacity", playhead - clip.start) * 100)}% opacity`;
}

export function totalDuration(project: Project): number {
  return projectEnd(project);
}

export function rampSummary(clip: Clip): string {
  if (clip.speedStart === 1 && clip.speedEnd === 1) return "Normal speed";
  const start = easeValue(clip.speedEase, 0);
  return `${clip.speedStart.toFixed(2)}× → ${clip.speedEnd.toFixed(2)}× (${start === 0 ? "ramp" : "ramp"})`;
}

export const clampSpeed = (value: number) => clamp(value, 0.05, 8);
