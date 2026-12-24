import type * as THREE from "three";
import { buildNeonCity } from "./city-neon";
import { buildSakuraCity } from "./city-sakura";
import { buildLoftCity } from "./city-loft";
import { buildAetherveilCity } from "./city-aetherveil";
import type { CityBuildOpts, CityHandle } from "./city-types";
import type { DistrictId } from "./types";
import { WORLD_BOUNDS } from "@/lib/worlds-meta";

export type TeleportDef = { x: number; z: number; toast: string };
export type StopDef = { key: string; name: string; note: string };

/** Everything that differs between districts. Shared code reads only this. */
export type DistrictDef = {
  id: DistrictId;
  districtNo: string;
  name: string;
  jp: string;
  storageKey: string;
  /** Photo shown behind the intro card, from /public/worlds. */
  backdrop: string;
  eyebrow: string;
  timeline: string;
  intro: string;
  loadingLabel: string;
  loadingSub: string;
  welcome: string;
  canvasLabel: string;
  shardNoun: string;
  shardComplete: string;
  shardCount: number;
  photoEyebrow: string;
  photoAlt: string;
  photoFilePrefix: string;
  avatarNote: string;
  introNote: string;
  bounds: {
    xMax: number;
    zMin: number;
    zMax: number;
    sidewalkX: number;
    sidewalkLift: number;
    camZMin: number;
    camZMax: number;
  };
  spawn: { x: number; z: number };
  center: { x: number; z: number };
  resetLabel: string;
  resetToast: string;
  teleports: Record<string, TeleportDef>;
  stops: StopDef[];
  cinematic: { cam: [number, number, number]; look: [number, number, number]; key: [number, number, number]; sway: number };
  palette: {
    bg: number;
    fog: number;
    fogDensity: number;
    exposure: number;
    bloomStrength: number;
    bloomRadius: number;
    bloomThreshold: number;
    keyLight: number;
    keyLightIntensity: number;
  };
  gradeTint: [number, number, number];
  ambience: "rain" | "sakura" | "loft";
  ambienceNote: string;
  map: { xScale: number; zScale: number; zCenter: number; xHalf: number; zHalf: number; footLeft: string; streetTop: string };
  buildCity: (scene: THREE.Scene, opts: CityBuildOpts) => CityHandle;
};

const NEON_DEF: DistrictDef = {
  id: "neon-downtown",
  districtNo: "District 01",
  name: "Neon Downtown",
  jp: "ネオン・ダウンタウン",
  storageKey: "miraveil.worlds.neon-downtown.v1",
  backdrop: "/worlds/neon-downtown.jpg",
  eyebrow: "Miraveil Worlds · District 01 · Playable",
  timeline: "Rain · 23:40",
  intro:
    "A rain-soaked Japanese night district built in real-time 3D. Walk the neon street as your own anime runner, recover six hidden neon shards, visit the ramen counter, arcade, station, viewpoint, vending, holo gallery and the night market annex, step inside Midnight Ramen and the Neon Arcade, talk to four residents with daily schedules and build a friendship with each one, then take a photo of the skyline.",
  loadingLabel: "Building Neon Downtown…",
  loadingSub: "Neon Downtown · ネオン・ダウンタウン",
  welcome: "Welcome to Neon Downtown. Follow the street lights.",
  canvasLabel: "Neon Downtown interactive 3D district",
  shardNoun: "neon shard",
  shardComplete: "All 6 neon shards recovered. Neon Downtown complete.",
  shardCount: 6,
  photoEyebrow: "Neon Downtown · Photo mode",
  photoAlt: "Screenshot of Neon Downtown",
  photoFilePrefix: "miraveil-neon-downtown",
  avatarNote: "change it at the Holo Gallery in-world.",
  introNote: "Runs on your device with Three.js, WebGL and CC0 VRM avatars.",
  bounds: { ...WORLD_BOUNDS["neon-downtown"], sidewalkX: 7.05, sidewalkLift: 0.26, camZMin: -108, camZMax: 118 },
  spawn: { x: 0, z: 10 },
  center: { x: 0, z: 6 },
  resetLabel: "Return to crossing",
  resetToast: "Returned to Center Crossing",
  teleports: {
    north: { x: 0, z: -86, toast: "Loop Line arrived: station stop" },
    center: { x: 0, z: 6, toast: "Loop Line arrived: station stop" },
    south: { x: 0, z: 88, toast: "Loop Line arrived: station stop" },
    // Just off the ramen planter, inside the Midnight Ramen prompt ring.
    ramen: { x: 7.4, z: 13.4, toast: "Arrived at Midnight Ramen" },
  },
  stops: [
    { key: "south", name: "South Gate", note: "Smart Vending · Skyline Viewpoint" },
    { key: "center", name: "Center Crossing", note: "Midnight Ramen · Neon Arcade" },
    { key: "ramen", name: "Midnight Ramen", note: "Step off at the ramen counter" },
    { key: "north", name: "North Gate", note: "Loop Line Station · Holo Gallery" },
  ],
  cinematic: { cam: [0, 15.5, 42], look: [0, 8.5, -44], key: [0, 13, 34], sway: 2.4 },
  palette: {
    bg: 0x05030d,
    fog: 0x0a0720,
    fogDensity: 0.0068,
    exposure: 0.98,
    bloomStrength: 0.54,
    bloomRadius: 0.58,
    bloomThreshold: 0.84,
    keyLight: 0xd9e6ff,
    keyLightIntensity: 16,
  },
  gradeTint: [1, 1, 1],
  ambience: "rain",
  ambienceNote: "Rain, low city hum and a slow synth pad",
  map: { xScale: 3.1, zScale: 1.08, zCenter: 0, xHalf: 11.4, zHalf: 108, footLeft: "SOUTH", streetTop: "N" },
  buildCity: buildNeonCity,
};

const SAKURA_DEF: DistrictDef = {
  id: "sakura-district",
  districtNo: "District 02",
  name: "Sakura District",
  jp: "桜地区",
  storageKey: "miraveil.worlds.sakura-district.v1",
  backdrop: "/worlds/sakura-district.jpg",
  eyebrow: "Miraveil Worlds · District 02 · Playable",
  timeline: "Dusk · 18:20",
  intro:
    "A warm spring dusk under the cherry trees. Walk the lantern lane as your own anime runner, cross the vermilion bridge over the koi stream, recover six hidden sakura petals, visit the dango stall, tea house, yukata gallery, rickshaw stand and the omikuji shrine, step inside the tea room and the Yukata Gallery, talk to four residents with daily schedules and build a friendship with each one, then take a photo of the blossoms.",
  loadingLabel: "Planting the cherry trees…",
  loadingSub: "Sakura District · 桜地区",
  welcome: "Welcome to Sakura District. Follow the lanterns to the shrine.",
  canvasLabel: "Sakura District interactive 3D district",
  shardNoun: "sakura petal",
  shardComplete: "All 6 sakura petals recovered. Sakura District complete.",
  shardCount: 6,
  photoEyebrow: "Sakura District · Photo mode",
  photoAlt: "Screenshot of Sakura District",
  photoFilePrefix: "miraveil-sakura-district",
  avatarNote: "change it at the Yukata Gallery in-world.",
  introNote: "Runs on your device with Three.js, WebGL and CC0 VRM avatars.",
  bounds: { ...WORLD_BOUNDS["sakura-district"], sidewalkX: 6.3, sidewalkLift: 0.22, camZMin: -64, camZMax: 80 },
  spawn: { x: 0, z: 38 },
  center: { x: 0, z: 32 },
  resetLabel: "Return to the bridge lane",
  resetToast: "Returned to the bridge lane",
  teleports: {
    south: { x: 0, z: 52, toast: "Rickshaw arrived: South Gate" },
    bridge: { x: 0, z: 31.2, toast: "Rickshaw arrived: Vermilion Bridge" },
    tea: { x: 3.4, z: -6, toast: "Rickshaw arrived: Sakura Tea House" },
    shrine: { x: 0, z: -44.2, toast: "Rickshaw arrived: Omikuji Shrine" },
  },
  stops: [
    { key: "south", name: "South Gate", note: "Dango stall · lantern lane" },
    { key: "bridge", name: "Vermilion Bridge", note: "Koi stream · photo spot" },
    { key: "tea", name: "Sakura Tea House", note: "Step off at the tea house" },
    { key: "shrine", name: "Omikuji Shrine", note: "Fortunes at the north shrine" },
  ],
  cinematic: { cam: [0, 11.5, 34], look: [0, 4.6, -40], key: [0, 10, 26], sway: 2.0 },
  palette: {
    bg: 0x2a1b3d,
    fog: 0x7a4a63,
    fogDensity: 0.0072,
    exposure: 1.02,
    bloomStrength: 0.36,
    bloomRadius: 0.62,
    bloomThreshold: 0.78,
    keyLight: 0xffd9c2,
    keyLightIntensity: 11,
  },
  gradeTint: [1.05, 0.99, 0.97],
  ambience: "sakura",
  ambienceNote: "Dusk breeze, wind chimes and a soft koto-like melody",
  map: { xScale: 3.11, zScale: 1.68, zCenter: 4, xHalf: 10.6, zHalf: 66, footLeft: "SOUTH GATE", streetTop: "N" },
  buildCity: buildSakuraCity,
};

const LOFT_DEF: DistrictDef = {
  id: "rooftop-loft",
  districtNo: "District 03",
  name: "Rooftop Loft",
  jp: "屋上ロフト",
  storageKey: "miraveil.worlds.rooftop-loft.v1",
  backdrop: "/worlds/rooftop-loft.jpg",
  eyebrow: "Miraveil Worlds · District 03 · Playable",
  timeline: "Night · 00:10",
  intro:
    "Your own loft above the city. Walk the terrace past the pool and poolside bar, step inside the open loft to hang out in the lounge, cook a late-night snack, change your avatar at the wardrobe corner and place real furniture that stays where you put it. Walk into the Wardrobe Atelier and the Sky Lobby, talk to four residents with daily schedules and build a friendship with each one, recover six rooftop stars, then take a photo of the skyline.",
  loadingLabel: "Opening the rooftop loft…",
  loadingSub: "Rooftop Loft · 屋上ロフト",
  welcome: "Welcome to your rooftop loft. The city is yours tonight.",
  canvasLabel: "Rooftop Loft interactive 3D apartment and terrace",
  shardNoun: "rooftop star",
  shardComplete: "All 6 rooftop stars recovered. Rooftop Loft complete.",
  shardCount: 6,
  photoEyebrow: "Rooftop Loft · Photo mode",
  photoAlt: "Screenshot of Rooftop Loft",
  photoFilePrefix: "miraveil-rooftop-loft",
  avatarNote: "change it at the Wardrobe Corner in-world.",
  introNote: "Runs on your device with Three.js, WebGL and CC0 VRM avatars. Placed furniture is saved to your account.",
  bounds: { ...WORLD_BOUNDS["rooftop-loft"], sidewalkX: 99, sidewalkLift: 0, camZMin: -44, camZMax: 50 },
  spawn: { x: 0, z: 16 },
  center: { x: 0, z: 12 },
  resetLabel: "Return to the pool deck",
  resetToast: "Returned to the pool deck",
  teleports: {
    terrace: { x: 0, z: 6, toast: "Returned to the terrace" },
    pool: { x: 1.7, z: 14, toast: "Pool deck" },
    loft: { x: 0, z: -22, toast: "Inside the loft" },
    bar: { x: 6.5, z: 20.4, toast: "Poolside Bar" },
    view: { x: 0, z: 33.2, toast: "Skyline Telescope" },
  },
  stops: [
    { key: "terrace", name: "Fire Pit Terrace", note: "Pool deck · string lights" },
    { key: "pool", name: "Pool Deck", note: "Loungers · poolside" },
    { key: "loft", name: "The Loft", note: "Lounge · kitchen · decor studio" },
    { key: "view", name: "Skyline Telescope", note: "Photo spot at the south rail" },
  ],
  cinematic: { cam: [0, 12.5, 44], look: [0, 5, -34], key: [0, 10, 26], sway: 2.4 },
  palette: {
    bg: 0x05040f,
    fog: 0x181235,
    fogDensity: 0.0042,
    exposure: 1.03,
    bloomStrength: 0.5,
    bloomRadius: 0.58,
    bloomThreshold: 0.82,
    keyLight: 0xffe6c7,
    keyLightIntensity: 15,
  },
  gradeTint: [1.02, 1.0, 1.0],
  ambience: "loft",
  ambienceNote: "City hum, a soft lo-fi chord pad and slow chimes",
  map: { xScale: 3.9, zScale: 1.85, zCenter: 0, xHalf: 11.4, zHalf: 40, footLeft: "TERRACE", streetTop: "ロフト" },
  buildCity: buildLoftCity,
};

const AETHERVEIL_DEF: DistrictDef = {
  id: "aetherveil",
  districtNo: "District 04",
  name: "Aetherveil",
  jp: "アエターヴェイル",
  storageKey: "miraveil.worlds.aetherveil.v1",
  backdrop: "/worlds/aetherveil.jpg",
  eyebrow: "Miraveil Worlds · District 04 · Playable",
  timeline: "Dusk · 18:40",
  intro:
    "A rooftop sky terrace above the floating-ring city of Aetherveil. Walk the dusk terrace as one of the seven Aetherveil cast or a CC0 avatar, pass the ASV-9 supercar and the dropships, visit the Cast Hall, Night Market Ramen, Aether Vending, Veil Arcade, Aetherveil Shrine and the Sky Ring Overlook, step inside the Cast Hall and Veil Arcade, meet the seven cast members at their daily spots, recover six aether shards, then take a photo of the skyline.",
  loadingLabel: "Raising the Aetherveil skyline…",
  loadingSub: "Aetherveil · アエターヴェイル",
  welcome: "Welcome to Aetherveil. The cast is waiting on the terrace.",
  canvasLabel: "Aetherveil interactive 3D rooftop district",
  shardNoun: "aether shard",
  shardComplete: "All 6 aether shards recovered. Aetherveil complete.",
  shardCount: 6,
  photoEyebrow: "Aetherveil · Photo mode",
  photoAlt: "Screenshot of Aetherveil",
  photoFilePrefix: "miraveil-aetherveil",
  avatarNote: "change it at the Cast Hall in-world.",
  introNote:
    "Runs on your device with Three.js, WebGL and the seven original Aetherveil cast figures. The concept art is the supplied Aetherveil gallery.",
  bounds: { ...WORLD_BOUNDS.aetherveil, sidewalkX: 99, sidewalkLift: 0, camZMin: -90, camZMax: 104 },
  spawn: { x: 0, z: 46 },
  center: { x: 0, z: 40 },
  resetLabel: "Return to the terrace",
  resetToast: "Returned to the Aetherveil terrace",
  teleports: {
    south: { x: 0, z: 80, toast: "Maglev arrived: South Gate" },
    cast: { x: 0, z: 25.5, toast: "Arrived at Cast Hall" },
    arcade: { x: 0.4, z: -13, toast: "Arrived at Veil Arcade" },
    overlook: { x: 0, z: -53.6, toast: "Arrived at Sky Ring Overlook" },
  },
  stops: [
    { key: "south", name: "South Gate", note: "Maglev kiosk · South terrace" },
    { key: "cast", name: "Cast Hall", note: "Meet the cast · change avatar" },
    { key: "arcade", name: "Veil Arcade", note: "Cards and Neon Reflex" },
    { key: "overlook", name: "Sky Ring Overlook", note: "Photo spot above the city" },
  ],
  cinematic: { cam: [0, 9.0, 62], look: [10, 2.4, -14], key: [0, 10, 42], sway: 2.2 },
  palette: {
    bg: 0x100b28,
    fog: 0x2a1a4a,
    fogDensity: 0.0026,
    exposure: 1.0,
    bloomStrength: 0.5,
    bloomRadius: 0.6,
    bloomThreshold: 0.82,
    keyLight: 0xffe2c4,
    keyLightIntensity: 14,
  },
  gradeTint: [1.02, 0.99, 1.03],
  ambience: "loft",
  ambienceNote: "Skyline hum, a warm synth pad and slow chimes",
  map: { xScale: 3.6, zScale: 1.42, zCenter: 4, xHalf: 9.6, zHalf: 88, footLeft: "SOUTH · TERRACE", streetTop: "N · SKY RING" },
  buildCity: buildAetherveilCity,
};

export const DISTRICTS: Record<DistrictId, DistrictDef> = {
  "neon-downtown": NEON_DEF,
  "sakura-district": SAKURA_DEF,
  "rooftop-loft": LOFT_DEF,
  aetherveil: AETHERVEIL_DEF,
};

export const DISTRICT_IDS: DistrictId[] = ["neon-downtown", "sakura-district", "rooftop-loft", "aetherveil"];

export function getDistrict(id: string): DistrictDef {
  return DISTRICTS[id as DistrictId] ?? NEON_DEF;
}
