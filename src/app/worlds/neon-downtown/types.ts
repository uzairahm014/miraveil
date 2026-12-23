import type { Poi } from "./city";

export type QualityLevel = "low" | "medium" | "high" | "ultra";
export type CameraMode = "third" | "first";

export type WorldSettings = {
  quality: QualityLevel;
  soundOn: boolean;
  volume: number;
  cameraMode: CameraMode;
  reducedMotion: boolean;
};

export type WorldSave = {
  version: 1;
  world: "neon-downtown";
  characterId: string;
  x: number;
  z: number;
  yaw: number;
  shards: number[];
  visited: string[];
  drinks: number;
  arcadeBest: number;
  playtimeSec: number;
  photoCount: number;
  settings: WorldSettings;
  savedAt?: string;
};

export type CharacterOption = {
  id: string;
  name: string;
  file: string;
  thumb: string;
  credit: string;
  licence: string;
  note: string;
};

/**
 * World avatars. All CC0. The VRoid characters use the untouched original files
 * in /models/original so their own outfits, hair and shoes come with them.
 */
export const WORLD_CHARACTERS: CharacterOption[] = [
  { id: "builtin:shibu", name: "Shibu", file: "/models/original/Sendagaya_Shibu.vrm", thumb: "/models/thumbs/shibu.jpg", credit: "VRoid Project", licence: "CC0 1.0", note: "Default runner · full outfit, boots and collar" },
  { id: "builtin:shino", name: "Shino", file: "/models/original/Sendagaya_Shino.vrm", thumb: "/models/thumbs/shino.jpg", credit: "VRoid Project", licence: "CC0 1.0", note: "Quiet, cool stance · full outfit" },
  { id: "builtin:cateye", name: "Cat Eye", file: "/models/CatEye.vrm", thumb: "/models/thumbs/cat-eye.jpg", credit: "Polygonal Mind", licence: "CC0 1.0", note: "Stylised · smallest file, fast load" },
  { id: "builtin:ladykoi", name: "Lady Koi", file: "/models/LadyKoi.vrm", thumb: "/models/thumbs/lady-koi.jpg", credit: "Polygonal Mind", licence: "CC0 1.0", note: "Koi-themed · calm idle" },
  { id: "builtin:coolheart", name: "Cool Heart", file: "/models/CoolHeart.vrm", thumb: "/models/thumbs/cool-heart.jpg", credit: "Polygonal Mind", licence: "CC0 1.0", note: "Heart mascot · playful sway" },
];

export const QUALITY_INFO: Record<QualityLevel, { label: string; note: string; pixelRatio: number; bloom: boolean; bloomStrength: number; shadows: boolean; rain: number }> = {
  low: { label: "Low", note: "Best speed · no bloom, no rain, no shadows", pixelRatio: 0.7, bloom: false, bloomStrength: 0, shadows: false, rain: 0 },
  medium: { label: "Medium", note: "Balanced · bloom, rain, no shadows", pixelRatio: 1.0, bloom: true, bloomStrength: 0.42, shadows: false, rain: 1600 },
  high: { label: "High", note: "Full look · bloom, rain, soft shadows", pixelRatio: 1.35, bloom: true, bloomStrength: 0.54, shadows: true, rain: 3200 },
  ultra: { label: "Ultra", note: "Maximum detail for strong GPUs", pixelRatio: 2.0, bloom: true, bloomStrength: 0.64, shadows: true, rain: 5200 },
};

export const DEFAULT_SETTINGS: WorldSettings = {
  quality: "high",
  soundOn: true,
  volume: 0.5,
  cameraMode: "third",
  reducedMotion: false,
};

export function defaultSave(): WorldSave {
  return {
    version: 1,
    world: "neon-downtown",
    characterId: "builtin:shibu",
    x: 0,
    z: 10,
    yaw: 0,
    shards: [],
    visited: [],
    drinks: 0,
    arcadeBest: 0,
    playtimeSec: 0,
    photoCount: 0,
    settings: { ...DEFAULT_SETTINGS },
  };
}

export type WorldHud = {
  fps: number;
  x: number;
  z: number;
  facing: number;
  speed: number;
  shardCount: number;
  nearPoiId: string | null;
  cinematic: boolean;
};

export type WorldEvent =
  | { type: "loading"; progress: number; label: string }
  | { type: "ready" }
  | { type: "hud"; hud: WorldHud }
  | { type: "toast"; text: string }
  | { type: "poi"; poi: Poi | null }
  | { type: "interact"; poi: Poi }
  | { type: "shard"; id: number; count: number }
  | { type: "camera"; mode: CameraMode }
  | { type: "error"; message: string };
