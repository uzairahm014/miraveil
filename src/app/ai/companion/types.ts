import { DEFAULT_LAYOUT, DEFAULT_OWNED } from "@/lib/companionCatalog";

export type Personality = "calm" | "playful" | "shy" | "bold";
export type HairStyle = "original" | "bob" | "long" | "twin";
export type Room = "loft" | "garden" | "arcade";
export type Relationship = "stranger" | "friend" | "close" | "partner";
export type OutfitStyle = "original" | "street" | "hoodie" | "dress" | "uniform";
export type TopStyle = "original" | "tee" | "hoodie" | "jacket" | "cardigan";
export type BottomStyle = "original" | "jeans" | "skirt" | "cargo";
export type DressStyle = "original" | "dress" | "slip";
export type Accessory = "none" | "headphones" | "glasses" | "ribbon";
export type Shoes = "none" | "original" | "sneakers" | "boots" | "loafers";
export type RoomPlacement = { itemId: string; x: number; z: number; rotation: number };

export type CompanionConfig = {
  name: string;
  personality: Personality;
  hair: HairStyle;
  hairColor: string;
  eyeColor: string;
  outfitColor: string;
  outfitStyle: OutfitStyle;
  top: TopStyle;
  bottom: BottomStyle;
  dress: DressStyle;
  accessory: Accessory;
  shoes: Shoes;
  relationship: Relationship;
  room: Room;
  interests: string[];
  ownedItems: string[];
  roomItems: RoomPlacement[];
  createdAt?: string;
};

export type CompanionMemory = { id: string; text: string; createdAt: string };

export type CompanionState = {
  energy: number;
  mood: number;
  hunger: number;
  affection: number;
  lastSeen: string;
  lastInteraction: string | null;
  needsAt: string;
  log: { at: string; text: string }[];
  memories: CompanionMemory[];
};

export type Routine = {
  activity: string;
  detail: string;
  icon: "sleep" | "eat" | "study" | "explore" | "work" | "relax" | "wake";
};

export type CompanionDto = {
  config: CompanionConfig;
  state: CompanionState;
  routine: Routine;
  awaySummary: string | null;
};

export type ApiData = {
  companion: CompanionDto | null;
  hasModel: boolean;
  account?: { plan: string; imageQuotaPerDay: number; points: number };
};

export type ChatLine = {
  id: string;
  role: "user" | "assistant";
  content: string;
  source?: "model" | "scripted";
  notice?: string | null;
};

export const PERSONALITY_META: { id: Personality; label: string; detail: string }[] = [
  { id: "calm", label: "Calm", detail: "Steady, quiet, a good listener." },
  { id: "playful", label: "Playful", detail: "Bright, teasing, always a plan." },
  { id: "shy", label: "Shy", detail: "Soft, careful, warms up slowly." },
  { id: "bold", label: "Bold", detail: "Direct, daring, takes the lead." },
];

export const HAIR_META: { id: HairStyle; label: string }[] = [
  { id: "original", label: "Natural" },
  { id: "bob", label: "Bob" },
  { id: "long", label: "Long" },
  { id: "twin", label: "Twin tails" },
];

export const RELATIONSHIP_META: { id: Relationship; label: string; detail: string }[] = [
  { id: "stranger", label: "New", detail: "Still learning each other." },
  { id: "friend", label: "Friend", detail: "Comfortable and warm." },
  { id: "close", label: "Close", detail: "The late-night calls kind of close." },
  { id: "partner", label: "Partner", detail: "Together, if you both choose it." },
];

export const OUTFIT_META: { id: OutfitStyle; label: string }[] = [
  { id: "original", label: "Natural" },
  { id: "street", label: "Street" },
  { id: "hoodie", label: "Hoodie" },
  { id: "dress", label: "Dress" },
  { id: "uniform", label: "Uniform" },
];

export const TOP_META: { id: TopStyle; label: string }[] = [
  { id: "original", label: "Natural" },
  { id: "tee", label: "Fitted tee" },
  { id: "hoodie", label: "Oversized hoodie" },
  { id: "jacket", label: "Cropped jacket" },
  { id: "cardigan", label: "Long cardigan" },
];

export const BOTTOM_META: { id: BottomStyle; label: string }[] = [
  { id: "original", label: "Natural" },
  { id: "jeans", label: "Jeans" },
  { id: "skirt", label: "Pleated skirt" },
  { id: "cargo", label: "Cargo trousers" },
];

export const DRESS_META: { id: DressStyle; label: string }[] = [
  { id: "original", label: "None" },
  { id: "dress", label: "Soft dress" },
  { id: "slip", label: "Satin slip dress" },
];

export const SHOES_META: { id: Shoes; label: string }[] = [
  { id: "none", label: "Barefoot" },
  { id: "original", label: "Original" },
  { id: "sneakers", label: "Sneakers" },
  { id: "boots", label: "Lace boots" },
  { id: "loafers", label: "Leather loafers" },
];

export const ACCESSORY_META: { id: Accessory; label: string }[] = [
  { id: "none", label: "None" },
  { id: "headphones", label: "Headphones" },
  { id: "glasses", label: "Glasses" },
  { id: "ribbon", label: "Ribbon" },
];

export const ROOM_META: { id: Room; label: string; detail: string }[] = [
  { id: "loft", label: "City loft", detail: "Night skyline, one lamp, a plant." },
  { id: "garden", label: "Night garden", detail: "String lights and leaves." },
  { id: "arcade", label: "Arcade room", detail: "Neon, cabinets and hum." },
];

export const DEFAULT_CONFIG: CompanionConfig = {
  name: "Yoru",
  personality: "calm",
  hair: "original",
  hairColor: "#2a2033",
  eyeColor: "#8b5cf6",
  outfitColor: "#3b2a5a",
  outfitStyle: "original",
  top: "original",
  bottom: "original",
  dress: "original",
  accessory: "none",
  shoes: "original",
  relationship: "friend",
  room: "loft",
  interests: ["night drives", "lo-fi", "ramen"],
  ownedItems: [...DEFAULT_OWNED],
  roomItems: DEFAULT_LAYOUT.map((entry) => ({ ...entry })),
};

export const DEFAULT_STATE: CompanionState = {
  energy: 82,
  mood: 74,
  hunger: 28,
  affection: 12,
  lastSeen: new Date().toISOString(),
  lastInteraction: null,
  needsAt: new Date().toISOString(),
  log: [],
  memories: [],
};
