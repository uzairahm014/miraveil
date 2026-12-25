import type { CastMember } from "./cast-data";
import type { DistrictId } from "./types";

/**
 * Miraveil Worlds residents. Pure data so the engine, the NPC panel and the
 * server save filter all read the same list without loading Three.js.
 *
 * Every resident has a four-part daily schedule (hours are the player's local
 * clock, from inclusive, to exclusive, wrapping past midnight), a set of chat
 * lines and one daily activity. Relationship points live in the world save
 * under `npcs` and sync to the account through /api/worlds/save.
 */

export type NpcSlot = { from: number; to: number; x: number; z: number; place: string; activity: string };

export type NpcActivity = { label: string; note: string; done: string };

export type NpcDef = {
  id: string;
  district: DistrictId;
  name: string;
  jp: string;
  role: string;
  colour: string;
  /** The gift this resident likes best, from NPC_GIFTS[district]. */
  favourite: string;
  /** Four slots that cover the whole day. */
  schedule: NpcSlot[];
  chat: string[];
  activity: NpcActivity;
  look: CastMember;
};

export type NpcProgress = { points: number; talks: number; met: string; lastTalk: string; lastActivity: string; gifts: number; lastGift: string };

export type NpcPrompt = { id: string; name: string; role: string; colour: string; activity: string; place: string; moving: boolean };

export const NPC_LEVELS: { name: string; min: number }[] = [
  { name: "Stranger", min: 0 },
  { name: "Acquaintance", min: 5 },
  { name: "Friend", min: 15 },
  { name: "Close friend", min: 30 },
  { name: "Best friend", min: 50 },
  { name: "Kindred spirit", min: 80 },
];

/** Relationship level for a point total. */
export function levelFor(points: number): { level: number; name: string; min: number; next: number | null; progress: number } {
  const p = Math.max(0, Math.floor(points));
  let level = 0;
  for (let i = 0; i < NPC_LEVELS.length; i++) if (p >= NPC_LEVELS[i].min) level = i;
  const min = NPC_LEVELS[level].min;
  const next = level + 1 < NPC_LEVELS.length ? NPC_LEVELS[level + 1].min : null;
  const progress = next === null ? 1 : Math.max(0, Math.min(1, (p - min) / (next - min)));
  return { level, name: NPC_LEVELS[level].name, min, next, progress };
}

export function hourInSlot(hour: number, from: number, to: number): boolean {
  return from <= to ? hour >= from && hour < to : hour >= from || hour < to;
}

/** The schedule slot that is active at a local hour (0-23). */
export function slotAt(def: NpcDef, hour: number): NpcSlot {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  return def.schedule.find((s) => hourInSlot(h, s.from, s.to)) ?? def.schedule[0];
}

/** Schedule places that are also walk-in rooms. A resident scheduled in a room is inside that room while you visit. */
export const PLACE_INTERIOR: Record<string, string> = {
  "Midnight Ramen": "neon-ramen",
  "Neon Arcade": "neon-arcade",
  "Sakura Tea House": "sakura-tea",
  "Yukata Gallery": "sakura-gallery",
  "Wardrobe Atelier": "loft-atelier",
  "Sky Lobby": "loft-lobby",
  "Cast Hall": "aether-hall",
  "Veil Arcade": "aether-arcade",
};

/** Interior key for a schedule slot, or null when the resident is outdoors. */
export function interiorForSlot(slot: NpcSlot): string | null {
  return PLACE_INTERIOR[slot.place] ?? null;
}

/** Gifts you can give the residents of each district. Every resident has one favourite. */
export const NPC_GIFTS: Record<DistrictId, string[]> = {
  "neon-downtown": ["Yuzu ramen bowl", "Melon soda", "Arcade token", "Neon postcard"],
  "sakura-district": ["Matcha sweets", "Dango skewer", "Paper charm", "Sakura branch"],
  "rooftop-loft": ["Iced latte", "Pool float ring", "Lo-fi record", "Manga volume"],
  aetherveil: ["Star chart", "Frost charm", "Spicy ramen", "Signal mic", "Tea tin"],
};

export function giftsFor(district: DistrictId): string[] {
  return NPC_GIFTS[district] ?? [];
}

/* ------------------------------------------------------------------ */
/* Looks: every resident has their own cast-style figure                */
/* ------------------------------------------------------------------ */

type LookInput = {
  f: boolean;
  hair: number;
  hairShade: number;
  skin?: number;
  eye: number;
  outfit: number;
  outfit2: number;
  accent: number;
  metal?: number;
  style: CastMember["look"]["hairStyle"];
  coat: CastMember["look"]["coat"];
  legs: CastMember["look"]["legs"];
  sleeves: CastMember["look"]["sleeves"];
  hat?: boolean;
  headset?: boolean;
  flower?: boolean;
  strap?: boolean;
  sword?: "katana" | "twin";
};

function mkLook(slug: string, name: string, role: string, o: LookInput): CastMember {
  return {
    slug,
    name,
    role,
    note: "",
    hair: o.hair,
    hairShade: o.hairShade,
    skin: o.skin ?? 0xf2d6c6,
    eye: o.eye,
    outfit: o.outfit,
    outfit2: o.outfit2,
    accent: o.accent,
    metal: o.metal ?? 0xb9c0d8,
    look: {
      body: o.f ? "f" : "m",
      hairStyle: o.style,
      coat: o.coat,
      legs: o.legs,
      sleeves: o.sleeves,
      ...(o.hat ? { hat: true } : {}),
      ...(o.headset ? { headset: true } : {}),
      ...(o.flower ? { flower: true } : {}),
      ...(o.strap ? { strap: true } : {}),
      ...(o.sword ? { sword: o.sword } : {}),
    },
  };
}

const s = (from: number, to: number, x: number, z: number, place: string, activity: string): NpcSlot => ({ from, to, x, z, place, activity });

/* ------------------------------------------------------------------ */
/* District 01 · Neon Downtown                                          */
/* ------------------------------------------------------------------ */

const NEON_NPCS: NpcDef[] = [
  {
    id: "neon-mika",
    district: "neon-downtown",
    name: "Mika Ono",
    jp: "小野ミカ",
    role: "Midnight Ramen cook",
    colour: "#ffb347",
    favourite: "Yuzu ramen bowl",
    schedule: [
      s(0, 5, 9.0, 10.8, "Midnight Ramen", "Simmering the midnight broth"),
      s(5, 11, -9.0, 32.4, "Skyline Viewpoint", "Watching the sunrise over the ward"),
      s(11, 17, 8.8, 44.5, "Smart Vending", "Restocking the vending machine"),
      s(17, 24, 9.2, 10.2, "Midnight Ramen", "Cooking the evening rush"),
    ],
    chat: [
      "Welcome in. The broth has been going since noon. Want a bowl?",
      "The trick is the yuzu peel. Just a little. Too much and the whole pot turns sharp.",
      "You look like someone who walks the whole ward at night. I do that too, after close.",
    ],
    activity: { label: "Taste-test the new broth", note: "Mika holds a spoon out of the pot and waits for your verdict.", done: "You taste the broth. Mika writes your note on the board behind the counter." },
    look: mkLook("neon-mika", "Mika Ono", "Midnight Ramen cook", { f: true, hair: 0x2b2f4a, hairShade: 0x47507a, eye: 0xffb347, outfit: 0x1c1a26, outfit2: 0xf2e6d0, accent: 0xffb347, style: "bob", coat: "dress", legs: "stockings", sleeves: "wide", flower: true }),
  },
  {
    id: "neon-jun",
    district: "neon-downtown",
    name: "Jun Park",
    jp: "パク・ジュン",
    role: "Neon Arcade champion",
    colour: "#ff4fd8",
    favourite: "Arcade token",
    schedule: [
      s(0, 4, -9.0, -1.8, "Neon Arcade", "Chasing a high score on the cabinets"),
      s(4, 12, -8.6, -45.9, "Loop Line Station", "Waiting for the first train"),
      s(12, 18, 8.9, 44.6, "Smart Vending", "Grabbing a cold melon soda"),
      s(18, 24, -8.4, -2.8, "Neon Arcade", "Hosting High / Low card nights"),
    ],
    chat: [
      "High or Low? Don't think. The cards can smell fear.",
      "I have the third spot on the reflex board. Third! I will get first before the month ends.",
      "The cabinets here are older than both of us. They still run like new.",
    ],
    activity: { label: "Play a round of Neon Reflex", note: "Jun sets the timer and grins. Beat the light.", done: "Jun whistles at your score and taps the board. A new line goes up." },
    look: mkLook("neon-jun", "Jun Park", "Neon Arcade champion", { f: false, hair: 0x141826, hairShade: 0x2a3350, eye: 0x2ee6ff, outfit: 0x161822, outfit2: 0x2b2d44, accent: 0xff4fd8, style: "short", coat: "jacket", legs: "pants", sleeves: "coat", strap: true }),
  },
  {
    id: "neon-aya",
    district: "neon-downtown",
    name: "Aya Fujimoto",
    jp: "藤本アヤ",
    role: "Night photographer",
    colour: "#a78bfa",
    favourite: "Neon postcard",
    schedule: [
      s(0, 6, -9.2, -54.4, "Holo Gallery", "Developing night shots at the gallery"),
      s(6, 12, -9.2, 32.4, "Skyline Viewpoint", "Shooting the morning skyline"),
      s(12, 18, 7.6, 16.6, "Midnight Ramen", "Lunch at Midnight Ramen"),
      s(18, 24, -10.2, 40, "Skyline Viewpoint", "Shooting the neon skyline"),
    ],
    chat: [
      "Stand there. No, a step left. The pink sign lines up with your shoulder like that.",
      "Rain makes every photo better. The street turns into a second city under your feet.",
      "I have a whole wall of the ward at night. One of these days you will be on it.",
    ],
    activity: { label: "Take a photo together", note: "Aya picks the angle and tells you where to stand.", done: "Aya shows you the shot on her camera screen. The city looks brighter in her frame." },
    look: mkLook("neon-aya", "Aya Fujimoto", "Night photographer", { f: true, hair: 0x3b2a52, hairShade: 0x5a3f7a, eye: 0xa78bfa, outfit: 0x1a1826, outfit2: 0xd9d4f0, accent: 0xa78bfa, style: "ponytail", coat: "long", legs: "boots", sleeves: "coat" }),
  },
  {
    id: "neon-ken",
    district: "neon-downtown",
    name: "Kenji Sato",
    jp: "佐藤ケンジ",
    role: "Night courier",
    colour: "#4ade80",
    favourite: "Melon soda",
    schedule: [
      s(0, 8, 8.4, -45.6, "Loop Line Station", "Sorting parcels on the night shift"),
      s(8, 14, 8.9, 44.6, "Smart Vending", "Refilling the vending machine"),
      s(14, 20, 9.3, 10.6, "Midnight Ramen", "Dinner break at Midnight Ramen"),
      s(20, 24, 8.5, -45.6, "Loop Line Station", "Meeting the last train"),
    ],
    chat: [
      "Fourteen deliveries tonight. Thirteen done. The last one is right here, actually.",
      "A courier sees every corner of this ward. The best view is from the bridge at dawn.",
      "If you need to send anything across town, find me. I know every shortcut.",
    ],
    activity: { label: "Help carry a parcel", note: "Kenji hands you a small box and nods to the station steps.", done: "You carry the box. Kenji stamps the slip and pockets the pencil." },
    look: mkLook("neon-ken", "Kenji Sato", "Night courier", { f: false, hair: 0x5a4034, hairShade: 0x7d5b4a, eye: 0x4ade80, outfit: 0x1b211f, outfit2: 0x26332e, accent: 0x4ade80, style: "short", coat: "jacket", legs: "pants", sleeves: "coat" }),
  },
];

/* ------------------------------------------------------------------ */
/* District 02 · Sakura District                                        */
/* ------------------------------------------------------------------ */

const SAKURA_NPCS: NpcDef[] = [
  {
    id: "sakura-hana",
    district: "sakura-district",
    name: "Hana Mizuki",
    jp: "水木ハナ",
    role: "Sakura Tea House owner",
    colour: "#86efac",
    favourite: "Matcha sweets",
    schedule: [
      s(0, 6, 4.8, -2.6, "Sakura Tea House", "Closing the tea house for the night"),
      s(6, 11, 0, 22.8, "Vermilion Bridge", "Carrying spring water from the bridge"),
      s(11, 17, 4.2, -1.6, "Sakura Tea House", "Serving matcha at the tea house"),
      s(17, 24, 4.9, -0.8, "Sakura Tea House", "Hosting evening tea by lantern light"),
    ],
    chat: [
      "Sit, sit. The kettle is not quite ready. Listen to it sing.",
      "The blossoms will fall in a week. In ten days the lane is pink from end to end.",
      "Every bowl of matcha takes a whole minute. That is the point of it.",
    ],
    activity: { label: "Whisk a bowl of matcha", note: "Hana sets a bowl in front of you and shows you the wrist motion.", done: "You whisk the matcha. Hana approves of the foam and pours you the first sip." },
    look: mkLook("sakura-hana", "Hana Mizuki", "Sakura Tea House owner", { f: true, hair: 0x2a2233, hairShade: 0x463a55, eye: 0x86efac, outfit: 0x2f4a3b, outfit2: 0xf5ecd9, accent: 0xf9a8d4, style: "bob", coat: "haori", legs: "stockings", sleeves: "haori", flower: true }),
  },
  {
    id: "sakura-ryo",
    district: "sakura-district",
    name: "Ryo Takeda",
    jp: "武田リョウ",
    role: "Dango vendor",
    colour: "#fda4af",
    favourite: "Dango skewer",
    schedule: [
      s(0, 7, -4.4, 13.2, "Hanami Dango Stall", "Cleaning up the dango stall"),
      s(7, 13, -4.4, 6.8, "Hanami Dango Stall", "Grilling dango skewers on the stall"),
      s(13, 19, 2.5, 24.7, "Vermilion Bridge", "Watching the koi from the bridge"),
      s(19, 24, -4.6, 13.4, "Hanami Dango Stall", "Serving warm dango in the lantern light"),
    ],
    chat: [
      "Three colours on one skewer: pink, white, green. Spring, snow, leaf.",
      "The koi under the bridge are older than my stall. They know when I bring scraps.",
      "Warm dango is half the price of cold dango. That is not a real rule, but it should be.",
    ],
    activity: { label: "Grill a dango skewer", note: "Ryo hands you the skewer and points at the coals.", done: "You turn the skewer over the coals. Ryo nods and brushes on the sweet glaze." },
    look: mkLook("sakura-ryo", "Ryo Takeda", "Dango vendor", { f: false, hair: 0x3a2a24, hairShade: 0x5a4038, eye: 0xfda4af, outfit: 0x3a2b2a, outfit2: 0xf2e2c8, accent: 0xfda4af, style: "short", coat: "jacket", legs: "pants", sleeves: "coat", strap: true }),
  },
  {
    id: "sakura-yui",
    district: "sakura-district",
    name: "Yui Sakamoto",
    jp: "坂本ユイ",
    role: "Shrine maiden",
    colour: "#f9a8d4",
    favourite: "Paper charm",
    schedule: [
      s(0, 6, 1.6, -50.6, "Omikuji Shrine", "Tending the shrine before dawn"),
      s(6, 12, -4.6, -20.6, "Yukata Gallery", "Folding yukata at the gallery"),
      s(12, 18, 4.0, -1.8, "Sakura Tea House", "Tea break at the Sakura Tea House"),
      s(18, 24, -1.8, -50.4, "Omikuji Shrine", "Reading fortunes at the shrine"),
    ],
    chat: [
      "Draw a fortune if you like. The box is right there. Shake it gently.",
      "The shrine cat sleeps behind the offering box. Please do not wake him.",
      "I think the petals fall faster when someone is happy. I have no proof. Only a feeling.",
    ],
    activity: { label: "Help sweep the shrine steps", note: "Yui passes you a bamboo broom and starts on the other side.", done: "You sweep the steps together. Yui bows low and thanks you by name." },
    look: mkLook("sakura-yui", "Yui Sakamoto", "Shrine maiden", { f: true, hair: 0x1c1a24, hairShade: 0x34304a, eye: 0xf9a8d4, outfit: 0xf6f1ee, outfit2: 0xd9482f, accent: 0xf9a8d4, style: "long", coat: "haori", legs: "boots", sleeves: "haori", flower: true }),
  },
  {
    id: "sakura-tomo",
    district: "sakura-district",
    name: "Tomo Ishikawa",
    jp: "石川トモ",
    role: "Rickshaw puller",
    colour: "#fbbf24",
    favourite: "Sakura branch",
    schedule: [
      s(0, 6, 3.6, -37.2, "Rickshaw Stand", "Resting at the rickshaw stand"),
      s(6, 12, 5.6, -35.8, "Rickshaw Stand", "Waiting for fares at the rickshaw stand"),
      s(12, 18, -2.5, 24.7, "Vermilion Bridge", "Taking a break by the bridge"),
      s(18, 24, -3.8, 13.4, "Hanami Dango Stall", "Evening snack at the dango stall"),
    ],
    chat: [
      "Need a ride? The rickshaw stop is on your map. I know every lane by heart.",
      "I run the whole district three times a day. My legs complain. My heart does not.",
      "A passenger once told me the lanterns look like a river from the bridge. They were right.",
    ],
    activity: { label: "Help polish the rickshaw", note: "Tomo hands you a cloth and points at the brass lamps.", done: "You polish the brass until it shines. Tomo tests the wheels and laughs." },
    look: mkLook("sakura-tomo", "Tomo Ishikawa", "Rickshaw puller", { f: false, hair: 0x2c2622, hairShade: 0x473e36, eye: 0xfbbf24, outfit: 0x2a2a3a, outfit2: 0xe8dcc0, accent: 0xfbbf24, style: "short", coat: "jacket", legs: "pants", sleeves: "coat" }),
  },
];

/* ------------------------------------------------------------------ */
/* District 03 · Rooftop Loft                                           */
/* ------------------------------------------------------------------ */

const LOFT_NPCS: NpcDef[] = [
  {
    id: "loft-rei",
    district: "rooftop-loft",
    name: "Rei Amagi",
    jp: "天城レイ",
    role: "Rooftop DJ",
    colour: "#7dd3fc",
    favourite: "Lo-fi record",
    schedule: [
      s(0, 6, 6.2, 17.8, "Poolside Bar", "Packing up the decks at the Poolside Bar"),
      s(6, 12, 0, 31.6, "Skyline Telescope", "Watching the sunrise from the telescope"),
      s(12, 18, 3.4, 15.4, "Pool Deck", "Lifeguard shift on the pool deck"),
      s(18, 24, 8.2, 17.8, "Poolside Bar", "Spinning lo-fi at the Poolside Bar"),
    ],
    chat: [
      "You hear that? That is the city hum in B flat. I just put a beat under it.",
      "The pool lights reflect the whole skyline. Best mirror in the building.",
      "I play the same three chords all night and nobody has complained yet.",
    ],
    activity: { label: "Pick the next record", note: "Rei pushes a crate of records toward you and waits.", done: "You pull a record from the crate. Rei drops the needle and grins at the first bar." },
    look: mkLook("loft-rei", "Rei Amagi", "Rooftop DJ", { f: true, hair: 0x7fd8f0, hairShade: 0x4aa8c8, eye: 0x7dd3fc, skin: 0xf4dccd, outfit: 0x1a1c2e, outfit2: 0xe8eefc, accent: 0x7dd3fc, style: "ponytail", coat: "jacket", legs: "thighhighs", sleeves: "detached", headset: true }),
  },
  {
    id: "loft-mio",
    district: "rooftop-loft",
    name: "Mio Haruna",
    jp: "春名ミオ",
    role: "Loft chef",
    colour: "#86efac",
    favourite: "Iced latte",
    schedule: [
      s(0, 8, 6.6, -28.8, "Loft Kitchen", "Cleaning down the loft kitchen"),
      s(8, 16, 6.8, -28.1, "Loft Kitchen", "Cooking late breakfast in the loft kitchen"),
      s(16, 22, 6.4, 17.2, "Poolside Bar", "Serving snacks at the Poolside Bar"),
      s(22, 24, 6.6, -28.9, "Loft Kitchen", "Prepping midnight snacks in the loft kitchen"),
    ],
    chat: [
      "There is always something warm on the stove. Sit. I will bring you a plate.",
      "Cooking for one is fine. Cooking for two is better. That is science.",
      "The trick to late-night noodles is to keep the broth just under a boil.",
    ],
    activity: { label: "Cook a late-night snack", note: "Mio ties an apron on you and slides the pan over.", done: "You cook the snack together. Mio tastes it first and gives you a thumbs up." },
    look: mkLook("loft-mio", "Mio Haruna", "Loft chef", { f: true, hair: 0x8a5a3c, hairShade: 0xb07c58, eye: 0x86efac, outfit: 0x3a2a2e, outfit2: 0xfbf3e4, accent: 0x86efac, style: "bob", coat: "dress", legs: "stockings", sleeves: "detached" }),
  },
  {
    id: "loft-kai",
    district: "rooftop-loft",
    name: "Kai Nishimura",
    jp: "西村カイ",
    role: "Pool attendant",
    colour: "#67e8f9",
    favourite: "Pool float ring",
    schedule: [
      s(0, 6, 0, 31.2, "Skyline Telescope", "Counting the city lights from the rail"),
      s(6, 12, -1, 15.2, "Pool Deck", "Skimming the pool before the sun is up"),
      s(12, 18, -4.6, 6.8, "Fire Pit Terrace", "Folding towels by the fire pit"),
      s(18, 24, 3.6, 14.0, "Pool Deck", "Watching the pool lights after dark"),
    ],
    chat: [
      "The water is warm tonight. I keep it at twenty-eight degrees, give or take.",
      "See the blue tower far off? My apartment is three floors under the top. Not this one, sadly.",
      "If you drop a coin in the pool, do not jump in after it. I will get the net.",
    ],
    activity: { label: "Skim the pool together", note: "Kai hands you the long net and points at the floating petals.", done: "You skim the pool. Kai checks the filter and gives the water a satisfied nod." },
    look: mkLook("loft-kai", "Kai Nishimura", "Pool attendant", { f: false, hair: 0x1f3a4a, hairShade: 0x35607a, eye: 0x67e8f9, outfit: 0x16303c, outfit2: 0xeaf6fb, accent: 0x67e8f9, style: "short", coat: "jacket", legs: "pants", sleeves: "coat", strap: true }),
  },
  {
    id: "loft-emi",
    district: "rooftop-loft",
    name: "Emi Sorano",
    jp: "空野エミ",
    role: "Neighbour from downstairs",
    colour: "#f472b6",
    favourite: "Manga volume",
    schedule: [
      s(0, 7, 4.4, 0.6, "Sky Lobby", "Napping on the sofa in the Sky Lobby"),
      s(7, 13, -3.4, -19.8, "Wardrobe Atelier", "Trying on outfits at the Wardrobe Atelier"),
      s(13, 19, 0, 31.2, "Skyline Telescope", "Sketching the skyline at the rail"),
      s(19, 24, -4.6, -22.8, "The Loft Lounge", "Hanging out in the Loft Lounge"),
    ],
    chat: [
      "I live two floors down. Your terrace is the best view in the building, so here I am.",
      "I brought snacks. They are on the low table. Help yourself before I eat them all.",
      "Do you ever look at the city and think it is showing off? All those lights, just for us?",
    ],
    activity: { label: "Share a manga volume", note: "Emi pulls a volume from her bag and pats the seat next to her.", done: "You read a chapter together. Emi laughs at the same page as always." },
    look: mkLook("loft-emi", "Emi Sorano", "Neighbour from downstairs", { f: true, hair: 0xd98bb0, hairShade: 0xf3b3d0, eye: 0xf472b6, outfit: 0x2a2438, outfit2: 0xfbe8f2, accent: 0xf472b6, style: "twin", coat: "dress", legs: "stockings", sleeves: "detached" }),
  },
];

/* ------------------------------------------------------------------ */
/* District 04 · Aetherveil (the seven cast members live here)          */
/* ------------------------------------------------------------------ */

const AETHER_NPCS: NpcDef[] = [
  {
    id: "aether-ren",
    district: "aetherveil",
    name: "Ren Aizawa",
    jp: "相沢レン",
    role: "The Veilwalker",
    colour: "#35d6ff",
    favourite: "Star chart",
    schedule: [
      s(0, 5, 0.8, -52.2, "Sky Ring Overlook", "Keeping watch at the Sky Ring Overlook"),
      s(5, 11, -6.0, 18.6, "Cast Hall", "Reading old records in the Cast Hall"),
      s(11, 17, 4.6, 13.2, "Night Market Ramen", "Lunch at Night Market Ramen"),
      s(17, 24, -1.7, -53.4, "Sky Ring Overlook", "Watching the sky ring turn"),
    ],
    chat: [
      "The city floats because nobody down there ever looked up. Keep looking up.",
      "You walk like someone who has not seen the whole terrace yet. Start with the overlook.",
      "There are places in this city that do not show on any map. I can show you one, someday.",
    ],
    activity: { label: "Walk the overlook rail with Ren", note: "Ren steps up beside you and looks out at the sky ring.", done: "You walk the rail together. Ren points out the far tower and says nothing for a while." },
    look: { slug: "ren", name: "Ren Aizawa", role: "The Veilwalker", note: "", hair: 0x1b2030, hairShade: 0x2c3550, skin: 0xf0d2c2, eye: 0x4fa8ff, outfit: 0x101219, outfit2: 0xe8edf7, accent: 0x35d6ff, metal: 0x9aa4c0, look: { body: "m", hairStyle: "short", coat: "long", legs: "pants", sleeves: "coat", flower: true, strap: true } },
  },
  {
    id: "aether-kaguya",
    district: "aetherveil",
    name: "Kaguya Shirogane",
    jp: "白銀カグヤ",
    role: "Frost Oracle",
    colour: "#bfe6ff",
    favourite: "Frost charm",
    schedule: [
      s(0, 6, -6.3, 19.6, "Cast Hall", "Reading frost charts in the Cast Hall"),
      s(6, 12, 5.0, -32.8, "Aetherveil Shrine", "Morning prayers at Aetherveil Shrine"),
      s(12, 18, -6.4, 18.4, "Cast Hall", "Receiving visitors at the Cast Hall"),
      s(18, 24, -3.2, -52.6, "Sky Ring Overlook", "Gazing at the first stars"),
    ],
    chat: [
      "The frost grew into a flower shape on the glass this morning. I kept it for you.",
      "A fortune is not a promise. It is a map of the weather inside you.",
      "You are welcome in the Cast Hall at any hour. The door is never locked.",
    ],
    activity: { label: "Read the frost patterns together", note: "Kaguya holds up a pane of glass with a delicate white bloom on it.", done: "You study the frost. Kaguya traces a shape you both recognise and smiles." },
    look: { slug: "kaguya", name: "Kaguya Shirogane", role: "Frost Oracle", note: "", hair: 0xeef2ff, hairShade: 0xc6d2f2, skin: 0xf6ddd0, eye: 0x6aa8ff, outfit: 0xf2f5ff, outfit2: 0x2a4c9a, accent: 0xffd98a, metal: 0xe8c67a, look: { body: "f", hairStyle: "long", coat: "gown", legs: "boots", sleeves: "wide", flower: true } },
  },
  {
    id: "aether-sumire",
    district: "aetherveil",
    name: "Sumire Yoruha",
    jp: "夜羽スミレ",
    role: "Violet Edge",
    colour: "#a78bfa",
    favourite: "Spicy ramen",
    schedule: [
      s(0, 6, -5.0, -12.4, "Veil Arcade", "Testing builds in Veil Arcade"),
      s(6, 12, 1.2, -52.8, "Sky Ring Overlook", "Morning drills at the Sky Ring Overlook"),
      s(12, 18, 4.9, 13.4, "Night Market Ramen", "Spicy ramen at Night Market Ramen"),
      s(18, 24, -5.2, -13.1, "Veil Arcade", "Challenging all comers at Veil Arcade"),
    ],
    chat: [
      "Fast hands win card games. Steady hands win everything else.",
      "I run the overlook steps every morning. Try it once. You will feel the whole city breathing.",
      "If you beat my reflex time at the arcade, I will buy you ramen. That is a threat.",
    ],
    activity: { label: "Race the arcade timer", note: "Sumire taps the cabinet and crosses her arms with a small smile.", done: "You race the timer. Sumire looks at the score, then at you, and nods once." },
    look: { slug: "sumire", name: "Sumire Yoruha", role: "Violet Edge", note: "", hair: 0x6c4bb6, hairShade: 0x9270e6, skin: 0xf4d8cb, eye: 0xb58cff, outfit: 0x16121f, outfit2: 0x7b4fe0, accent: 0xa78bfa, metal: 0x9a94b8, look: { body: "f", hairStyle: "ponytail", coat: "dress", legs: "thighhighs", sleeves: "detached", sword: "twin" } },
  },
  {
    id: "aether-lilith",
    district: "aetherveil",
    name: "Lilith Astral",
    jp: "リリス・アストラル",
    role: "Veil Arcanist",
    colour: "#c084fc",
    favourite: "Star chart",
    schedule: [
      s(0, 7, 4.6, -32.6, "Aetherveil Shrine", "Reading the night sky at Aetherveil Shrine"),
      s(7, 13, -6.6, 19.4, "Cast Hall", "Sorting charms in the Cast Hall"),
      s(13, 19, 5.6, -1.4, "Aether Vending", "Studying the vending machine runes"),
      s(19, 24, 5.6, -32.4, "Aetherveil Shrine", "Fortune readings at Aetherveil Shrine"),
    ],
    chat: [
      "A vending machine is a small golem. You press the rune, it gives you a drink. Simple magic.",
      "The stars over the sky ring are different every night. I have drawn all of them. Twice.",
      "Would you like a charm? It is mostly paper and good intentions. That is enough.",
    ],
    activity: { label: "Make a paper charm", note: "Lilith folds a strip of paper and hands you a brush.", done: "You paint the charm. Lilith sets it in the little shrine box and winks." },
    look: { slug: "lilith", name: "Lilith Astral", role: "Veil Arcanist", note: "", hair: 0xdcc9ef, hairShade: 0xb79fd6, skin: 0xf7ddcf, eye: 0xc084fc, outfit: 0x1a1426, outfit2: 0xf1e8ff, accent: 0xa855f7, metal: 0xc4b5e2, look: { body: "f", hairStyle: "long", coat: "dress", legs: "stockings", sleeves: "detached", hat: true } },
  },
  {
    id: "aether-hayate",
    district: "aetherveil",
    name: "Hayate Katsuragi",
    jp: "葛城ハヤテ",
    role: "Skyline Driver",
    colour: "#35d6ff",
    favourite: "Spicy ramen",
    schedule: [
      s(0, 6, 5.2, 53.6, "Aetherveil Maglev", "Night shift at the Aetherveil Maglev"),
      s(6, 12, 5.0, 52.8, "Aetherveil Maglev", "Driving the morning maglev"),
      s(12, 18, -4.6, -12.4, "Veil Arcade", "Racing the simulators at Veil Arcade"),
      s(18, 24, 4.8, 13.6, "Night Market Ramen", "Dinner at Night Market Ramen"),
    ],
    chat: [
      "The maglev is the fastest way across the terrace. I should know. I drive it.",
      "You want speed? The ASV-9 by the south rail is quick. The maglev is quicker.",
      "A good driver looks three turns ahead. I have never seen the fourth turn.",
    ],
    activity: { label: "Check the maglev controls", note: "Hayate opens the cab door and lets you look at the glowing panel.", done: "You check the controls with Hayate. The maglev lights dance once and settle." },
    look: { slug: "hayate", name: "Hayate Katsuragi", role: "Skyline Driver", note: "", hair: 0x6f5a4c, hairShade: 0x8f7866, skin: 0xeac8ad, eye: 0x6f8cff, outfit: 0x17181f, outfit2: 0x232533, accent: 0x35d6ff, metal: 0xa8b0c4, look: { body: "m", hairStyle: "short", coat: "jacket", legs: "pants", sleeves: "coat", strap: true } },
  },
  {
    id: "aether-souji",
    district: "aetherveil",
    name: "Souji Byakuya",
    jp: "白夜ソウジ",
    role: "Blade of the Gate",
    colour: "#3f7cff",
    favourite: "Tea tin",
    schedule: [
      s(0, 6, -3.6, -51.8, "Sky Ring Overlook", "Guarding the Sky Ring Overlook"),
      s(6, 12, 5.6, -32.2, "Aetherveil Shrine", "Sweeping the shrine steps"),
      s(12, 18, 4.6, 19.4, "Night Market Ramen", "A quiet lunch at Night Market Ramen"),
      s(18, 24, 1.8, -53.8, "Sky Ring Overlook", "Standing watch over the city"),
    ],
    chat: [
      "Peace is a thing you have to practise. Like a stance. Every day.",
      "The gate is open to anyone who walks up to it with a steady heart.",
      "You have a good stance for a newcomer. Keep your shoulders down.",
    ],
    activity: { label: "Practise a sword stance", note: "Souji draws his blade a hand's width and waits for you to copy him.", done: "You hold the stance. Souji corrects your elbow by an inch and bows." },
    look: { slug: "souji", name: "Souji Byakuya", role: "Blade of the Gate", note: "", hair: 0xdcdfe8, hairShade: 0xb6bdd2, skin: 0xf0d4c3, eye: 0x9dc5ff, outfit: 0x131318, outfit2: 0xf2f0ea, accent: 0x3f7cff, metal: 0xd7b46a, look: { body: "m", hairStyle: "short", coat: "haori", legs: "pants", sleeves: "haori", sword: "katana" } },
  },
  {
    id: "aether-noa",
    district: "aetherveil",
    name: "Noa Midorikawa",
    jp: "緑川ノア",
    role: "Signal Idol",
    colour: "#2fe0d0",
    favourite: "Signal mic",
    schedule: [
      s(0, 7, -5.6, 19.0, "Cast Hall", "Streaming late-night radio from the Cast Hall"),
      s(7, 13, 5.4, -1.8, "Aether Vending", "Filming a vending machine review"),
      s(13, 19, -5.6, -12.0, "Veil Arcade", "Playing Neon Reflex with fans at Veil Arcade"),
      s(19, 24, 4.0, -52.6, "Sky Ring Overlook", "Singing to the skyline at the Sky Ring Overlook"),
    ],
    chat: [
      "You are on the air! Well, my stream is. Say hi to everyone at home!",
      "The signal is strongest at the overlook. I think the whole city tunes in.",
      "I know three songs about the sky and one about vending machines. Want to hear the vending one?",
    ],
    activity: { label: "Join the radio show", note: "Noa holds out a microphone and counts you in.", done: "You say your name on the air. Noa plays a three-note jingle in your honour." },
    look: { slug: "noa", name: "Noa Midorikawa", role: "Signal Idol", note: "", hair: 0x35d6d0, hairShade: 0x1fa8ae, skin: 0xf6dbcd, eye: 0x2fe0d0, outfit: 0x15161d, outfit2: 0xf3f6fa, accent: 0x2fe0d0, metal: 0x9aa4c0, look: { body: "f", hairStyle: "twin", coat: "dress", legs: "thighhighs", sleeves: "detached", headset: true } },
  },
];

export const NPCS_BY_DISTRICT: Record<DistrictId, NpcDef[]> = {
  "neon-downtown": NEON_NPCS,
  "sakura-district": SAKURA_NPCS,
  "rooftop-loft": LOFT_NPCS,
  aetherveil: AETHER_NPCS,
};

export function npcsFor(district: DistrictId): NpcDef[] {
  return NPCS_BY_DISTRICT[district] ?? [];
}

export function npcById(district: DistrictId, id: string): NpcDef | undefined {
  return npcsFor(district).find((n) => n.id === id);
}

export function emptyProgress(): NpcProgress {
  return { points: 0, talks: 0, met: "", lastTalk: "", lastActivity: "", gifts: 0, lastGift: "" };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Keep only real residents of this district and clean numbers and dates.
 * Used by the client merge and by the server save filter.
 */
export function normalizeNpcs(raw: unknown, district: DistrictId): Record<string, NpcProgress> {
  const out: Record<string, NpcProgress> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const rec = raw as Record<string, unknown>;
  for (const def of npcsFor(district)) {
    const entry = rec[def.id];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const e = entry as Record<string, unknown>;
    const int = (v: unknown, max: number) => {
      const n = typeof v === "number" ? Math.floor(v) : 0;
      return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;
    };
    const date = (v: unknown) => (typeof v === "string" && DATE_RE.test(v) ? v : "");
    out[def.id] = {
      points: int(e.points, 100000),
      talks: int(e.talks, 100000),
      met: date(e.met),
      lastTalk: date(e.lastTalk),
      lastActivity: date(e.lastActivity),
      gifts: int(e.gifts, 100000),
      lastGift: date(e.lastGift),
    };
  }
  return out;
}

/** Points for a first talk of the day, joining the daily activity and for a gift. */
export const TALK_POINTS = 1;
export const ACTIVITY_POINTS = 3;
export const GIFT_POINTS = 2;
export const GIFT_FAVOURITE_POINTS = 4;
