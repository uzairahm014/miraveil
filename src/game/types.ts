export type ZoneId = "street" | "cafe" | "lobby" | "konbini";

export type Quality = "low" | "medium" | "high";

export type GameSettings = {
  quality: Quality;
  sensitivity: number;
  mute: boolean;
  showFps: boolean;
  rain: "auto" | "on" | "off";
};

export type Inventory = Record<string, number>;

export type GameSave = {
  version: 1;
  player: { x: number; z: number; yaw: number; stamina: number };
  appearance: CharacterAppearance;
  zone: ZoneId;
  minutes: number;
  day: number;
  money: number;
  inventory: Inventory;
  questStage: number;
  relationships: Record<string, number>;
  talkedOn: Record<string, number>;
  flags: { catMet: boolean; catFollowing: boolean; rodeMetro: boolean };
  settings: GameSettings;
  savedAt: string;
};

export const HAIR_STYLES = ["short", "bob", "ponytail", "bun", "long", "spiky", "twin", "wolf"] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];

export type CharacterAppearance = {
  skin: number;
  hair: number;
  eye?: number;
  jacket: number;
  pants: number;
  accent: number;
  hairStyle: HairStyle;
  height: number;
  glasses?: boolean;
  apron?: boolean;
  cap?: boolean;
  headphones?: boolean;
  scarf?: boolean;
};

export type ScheduleEntry = {
  from: number;
  to: number;
  zone: ZoneId;
  x: number;
  z: number;
  activity: string;
};

export type DialogueAction =
  | "acceptQuest"
  | "deliverParcel"
  | "buyFish"
  | "buyEnergy"
  | "buyNoodle"
  | "buyCoffee"
  | "buyGift"
  | "feedCat"
  | "petCat"
  | "rest"
  | "nothing";

export type DialogueOption = {
  label: string;
  reply: string;
  action?: DialogueAction;
  close?: boolean;
};

export type Talk = {
  text: string;
  options: DialogueOption[];
};

export type NpcDef = {
  id: string;
  name: string;
  role: string;
  accent: number;
  look: CharacterAppearance;
  schedule: ScheduleEntry[];
  talk: (save: GameSave) => Talk;
};

export type ShopItem = {
  id: string;
  name: string;
  price: number;
  description: string;
  action: DialogueAction;
};

export type DialogueView = {
  npcId: string;
  name: string;
  role: string;
  text: string;
  options: { label: string }[];
  reply: boolean;
};

export type HudSnapshot = {
  zone: ZoneId;
  clock: string;
  day: number;
  raining: boolean;
  weatherLabel: string;
  fps: number;
  money: number;
  stamina: number;
  questTitle: string;
  questText: string;
  questStage: number;
  inventory: { id: string; name: string; count: number }[];
  prompt: string;
  catFollowing: boolean;
  catNearby: boolean;
  dialogue: DialogueView | null;
  toast: string | null;
  paused: boolean;
  started: boolean;
  muted: boolean;
  player: { x: number; z: number; yaw: number };
  appearance: CharacterAppearance;
  npcs: { id: string; name: string; x: number; z: number; quest: boolean }[];
  markers: { id: string; x: number; z: number; label: string }[];
  quality: Quality;
  settings: GameSettings;
  signedIn: boolean;
};
