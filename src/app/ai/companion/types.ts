export type Personality = "calm" | "playful" | "shy" | "bold";
export type HairStyle = "bob" | "long" | "twin";
export type Room = "loft" | "garden" | "arcade";

export type CompanionConfig = {
  name: string;
  personality: Personality;
  hair: HairStyle;
  hairColor: string;
  eyeColor: string;
  outfitColor: string;
  room: Room;
  interests: string[];
  createdAt?: string;
};

export type CompanionState = {
  energy: number;
  mood: number;
  hunger: number;
  affection: number;
  lastSeen: string;
  lastInteraction: string | null;
  needsAt: string;
  log: { at: string; text: string }[];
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
  account?: { plan: string; imageQuotaPerDay: number };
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
  { id: "bob", label: "Bob" },
  { id: "long", label: "Long" },
  { id: "twin", label: "Twin tails" },
];

export const ROOM_META: { id: Room; label: string; detail: string }[] = [
  { id: "loft", label: "City loft", detail: "Night skyline, one lamp, a plant." },
  { id: "garden", label: "Night garden", detail: "String lights and leaves." },
  { id: "arcade", label: "Arcade room", detail: "Neon, cabinets and hum." },
];

export const DEFAULT_CONFIG: CompanionConfig = {
  name: "Yoru",
  personality: "calm",
  hair: "bob",
  hairColor: "#2a2033",
  eyeColor: "#8b5cf6",
  outfitColor: "#3b2a5a",
  room: "loft",
  interests: ["night drives", "lo-fi", "ramen"],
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
};
