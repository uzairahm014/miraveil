import type { Poi } from "./city-types";
import type { FurniturePlacement } from "./furniture";
import { AETHERVEIL_CAST } from "./cast-data";
import type { NpcProgress, NpcPrompt } from "./npc-data";

export type QualityLevel = "low" | "medium" | "high" | "ultra";
export type CameraMode = "third" | "first";
export type DistrictId = "neon-downtown" | "sakura-district" | "rooftop-loft" | "aetherveil";

export type WorldSettings = {
  quality: QualityLevel;
  soundOn: boolean;
  volume: number;
  cameraMode: CameraMode;
  reducedMotion: boolean;
};

export type MissionEvent = "shard" | "visit" | "order" | "arcade" | "reflex" | "photo" | "fortune" | "hangout" | "decor" | "npc";

/** Daily missions state. Resets when the local date changes. */
export type DailySave = {
  date: string;
  progress: Record<string, number>;
  claimed: boolean;
};

export type WorldSave = {
  version: 1;
  world: DistrictId;
  characterId: string;
  x: number;
  z: number;
  yaw: number;
  shards: number[];
  visited: string[];
  /** Orders placed at the ramen counter, vending machine, tea house or dango stall. */
  drinks: number;
  arcadeBest: number;
  /** Best Neon Reflex reaction time in milliseconds. 0 means no completed run yet. */
  reflexBest: number;
  fortunes: number;
  fortuneLuck: string;
  /** Aura badges claimed from completed daily missions. Shown on the leaderboard. */
  badges: number;
  daily: DailySave;
  playtimeSec: number;
  photoCount: number;
  /** Rooftop Loft only: placed furniture inside the loft. */
  furniture: FurniturePlacement[];
  /** Rooftop Loft only: how many times you hung out at the loft lounge. */
  hangouts: number;
  /** Relationship progress with the residents of this district, keyed by resident id. */
  npcs: Record<string, NpcProgress>;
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
  /** "procedural" figures are built in the browser from the Aetherveil cast data. */
  kind?: "vrm" | "procedural";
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
  // Aetherveil original cast: seven figures built in the browser from the
  // supplied Aetherveil art direction (see cast-data.ts and cast.ts).
  ...AETHERVEIL_CAST.map((member) => ({
    id: `aether:${member.slug}`,
    name: member.name,
    file: `cast:${member.slug}`,
    thumb: `/worlds/cast/${member.slug}.jpg`,
    credit: "Miraveil original cast",
    licence: "Original",
    note: `${member.role} · ${member.note}`,
    kind: "procedural" as const,
  })),
];

export const QUALITY_INFO: Record<QualityLevel, { label: string; note: string; pixelRatio: number; bloom: boolean; bloomStrength: number; shadows: boolean; rain: number }> = {
  low: { label: "Low", note: "Best speed · no bloom, no weather effect, no shadows", pixelRatio: 0.7, bloom: false, bloomStrength: 0, shadows: false, rain: 0 },
  medium: { label: "Medium", note: "Balanced · bloom, weather effect, no shadows", pixelRatio: 1.0, bloom: true, bloomStrength: 0.42, shadows: false, rain: 1600 },
  high: { label: "High", note: "Full look · bloom, weather effect, soft shadows", pixelRatio: 1.35, bloom: true, bloomStrength: 0.54, shadows: true, rain: 3200 },
  ultra: { label: "Ultra", note: "Maximum detail for strong GPUs", pixelRatio: 2.0, bloom: true, bloomStrength: 0.64, shadows: true, rain: 5200 },
};

export const DEFAULT_SETTINGS: WorldSettings = {
  quality: "high",
  soundOn: true,
  volume: 0.5,
  cameraMode: "third",
  reducedMotion: false,
};

export function defaultSave(world: DistrictId = "neon-downtown", spawn: { x: number; z: number } = { x: 0, z: 10 }): WorldSave {
  return {
    version: 1,
    world,
    characterId: "builtin:shibu",
    x: spawn.x,
    z: spawn.z,
    yaw: 0,
    shards: [],
    visited: [],
    drinks: 0,
    arcadeBest: 0,
    reflexBest: 0,
    fortunes: 0,
    fortuneLuck: "",
    badges: 0,
    daily: { date: "", progress: {}, claimed: false },
    playtimeSec: 0,
    photoCount: 0,
    furniture: [],
    hangouts: 0,
    npcs: {},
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
  /** Name of the walk-in interior the player is in, or null on the street. */
  interior: string | null;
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
  | { type: "npc"; npc: NpcPrompt | null }
  | { type: "talk"; npcId: string }
  | { type: "interior"; name: string | null }
  | { type: "error"; message: string };
