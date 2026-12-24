import type { PoolClient } from "pg";
import { get, run, uid } from "./db";
import { DEFAULT_LAYOUT, DEFAULT_OWNED, ROOM_ITEMS, type RoomPlacement } from "./companionCatalog";

/* ------------------------------------------------------------------ */
/* types                                                               */
/* ------------------------------------------------------------------ */

export const PERSONALITIES = ["calm", "playful", "shy", "bold"] as const;
export const HAIR_STYLES = ["original", "bob", "long", "twin"] as const;
export const ROOMS = ["loft", "garden", "arcade"] as const;
export const RELATIONSHIPS = ["stranger", "friend", "close", "partner"] as const;
export const OUTFITS = ["original", "street", "hoodie", "dress", "uniform"] as const;
export const TOPS = ["original", "tee", "hoodie", "jacket", "cardigan"] as const;
export const BOTTOMS = ["original", "jeans", "skirt", "cargo"] as const;
export const DRESSES = ["original", "dress", "slip"] as const;
export const ACCESSORIES = ["none", "headphones", "glasses", "ribbon"] as const;
export const SHOES = ["none", "original", "sneakers", "boots", "loafers"] as const;

export type Personality = (typeof PERSONALITIES)[number];
export type HairStyle = (typeof HAIR_STYLES)[number];
export type Room = (typeof ROOMS)[number];
export type Relationship = (typeof RELATIONSHIPS)[number];
export type OutfitStyle = (typeof OUTFITS)[number];
export type TopStyle = (typeof TOPS)[number];
export type BottomStyle = (typeof BOTTOMS)[number];
export type DressStyle = (typeof DRESSES)[number];
export type Accessory = (typeof ACCESSORIES)[number];
export type Shoes = (typeof SHOES)[number];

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
  createdAt: string;
};

export type NeedLog = { at: string; text: string };

/** One fact the user asked the companion to keep. Stored with the companion state. */
export type CompanionMemory = { id: string; text: string; createdAt: string };

export type CompanionState = {
  energy: number;
  mood: number;
  hunger: number;
  affection: number;
  lastSeen: string;
  lastInteraction: string | null;
  needsAt: string;
  log: NeedLog[];
  memories: CompanionMemory[];
};

export const MEMORY_LIMIT = 24;
export const MEMORY_TEXT_MAX = 140;

/** Keep only well formed memory entries: unique text, 1-140 chars, newest last, max 24. */
export function sanitizeMemories(raw: unknown): CompanionMemory[] {
  if (!Array.isArray(raw)) return [];
  const out: CompanionMemory[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Record<string, unknown>;
    const text = typeof entry.text === "string" ? entry.text.replace(/\s+/g, " ").trim().slice(0, MEMORY_TEXT_MAX) : "";
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const createdAt = typeof entry.createdAt === "string" && !Number.isNaN(Date.parse(entry.createdAt)) ? entry.createdAt : new Date().toISOString();
    const id = typeof entry.id === "string" && /^[a-z0-9_-]{4,40}$/i.test(entry.id) ? entry.id : uid("mem_");
    out.push({ id, text, createdAt });
  }
  return out.slice(-MEMORY_LIMIT);
}

/** Add a memory unless the same text already exists. Drops the oldest when full. */
export function addMemory(state: CompanionState, text: string, now = new Date()): { state: CompanionState; memory: CompanionMemory | null; duplicate: boolean } {
  const clean = text.replace(/\s+/g, " ").trim().replace(/^["'“‘]+|["'”’]+$/g, "").slice(0, MEMORY_TEXT_MAX);
  if (!clean) return { state, memory: null, duplicate: false };
  const existing = sanitizeMemories(state.memories);
  const found = existing.find((entry) => entry.text.toLowerCase() === clean.toLowerCase());
  if (found) return { state: { ...state, memories: existing }, memory: found, duplicate: true };
  const memory: CompanionMemory = { id: uid("mem_"), text: clean, createdAt: now.toISOString() };
  const memories = [...existing, memory].slice(-MEMORY_LIMIT);
  return { state: { ...state, memories }, memory, duplicate: false };
}

/** Read an explicit "remember that ..." fact from a chat message. */
export function extractRememberedFact(text: string): string | null {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return null;
  const direct = /^(?:please\s+)?remember(?:\s+(?:that|this))?\s*[:,]?\s+(.+)$/i.exec(clean);
  if (direct) {
    const fact = direct[1].trim().replace(/^["'“‘]+|["'”’]+$/g, "").slice(0, MEMORY_TEXT_MAX);
    return fact.length >= 2 ? fact : null;
  }
  const inline = /\bremember\s+that\s+(.+)$/i.exec(clean);
  if (inline) {
    const fact = inline[1].trim().replace(/^["'“‘]+|["'”’]+$/g, "").slice(0, MEMORY_TEXT_MAX);
    return fact.length >= 2 ? fact : null;
  }
  return null;
}

export type Routine = { activity: string; detail: string; icon: "sleep" | "eat" | "study" | "explore" | "work" | "relax" | "wake" };

export type CompanionDto = {
  config: CompanionConfig;
  state: CompanionState;
  routine: Routine;
  awaySummary: string | null;
  hasModel: boolean;
};

const HEX = /^#[0-9a-f]{6}$/i;
const clamp = (value: number, min = 0, max = 100) => Math.min(max, Math.max(min, Math.round(value)));

/* ------------------------------------------------------------------ */
/* defaults                                                            */
/* ------------------------------------------------------------------ */

export function defaultConfig(input?: Partial<CompanionConfig>): CompanionConfig {
  const name = String(input?.name ?? "Yoru").trim().slice(0, 24) || "Yoru";
  return {
    name,
    personality: PERSONALITIES.includes(input?.personality as Personality) ? (input?.personality as Personality) : "calm",
    hair: HAIR_STYLES.includes(input?.hair as HairStyle) ? (input?.hair as HairStyle) : "original",
    hairColor: HEX.test(String(input?.hairColor)) ? String(input?.hairColor) : "#2a2033",
    eyeColor: HEX.test(String(input?.eyeColor)) ? String(input?.eyeColor) : "#8b5cf6",
    outfitColor: HEX.test(String(input?.outfitColor)) ? String(input?.outfitColor) : "#3b2a5a",
    outfitStyle: OUTFITS.includes(input?.outfitStyle as OutfitStyle) ? (input?.outfitStyle as OutfitStyle) : "original",
    top: TOPS.includes(input?.top as TopStyle) ? (input?.top as TopStyle) : "original",
    bottom: BOTTOMS.includes(input?.bottom as BottomStyle) ? (input?.bottom as BottomStyle) : "original",
    dress: DRESSES.includes(input?.dress as DressStyle) ? (input?.dress as DressStyle) : "original",
    accessory: ACCESSORIES.includes(input?.accessory as Accessory) ? (input?.accessory as Accessory) : "none",
    shoes: SHOES.includes(input?.shoes as Shoes) ? (input?.shoes as Shoes) : "original",
    relationship: RELATIONSHIPS.includes(input?.relationship as Relationship)
      ? (input?.relationship as Relationship)
      : "friend",
    room: ROOMS.includes(input?.room as Room) ? (input?.room as Room) : "loft",
    interests: Array.isArray(input?.interests)
      ? input.interests.map((interest) => String(interest).slice(0, 30)).slice(0, 6)
      : ["night drives", "lo-fi", "ramen"],
    ownedItems: Array.isArray(input?.ownedItems)
      ? input.ownedItems.filter((id): id is string => typeof id === "string" && ROOM_ITEMS.some((item) => item.id === id)).slice(0, 40)
      : [...DEFAULT_OWNED],
    roomItems: Array.isArray(input?.roomItems)
      ? input.roomItems
          .filter((entry): entry is RoomPlacement => Boolean(entry) && typeof entry === "object" && typeof (entry as RoomPlacement).itemId === "string")
          .map((entry) => ({
            itemId: entry.itemId,
            x: Math.min(2.2, Math.max(-2.2, Number(entry.x) || 0)),
            z: Math.min(1.0, Math.max(-2.0, Number(entry.z) || 0)),
            rotation: Math.min(Math.PI, Math.max(-Math.PI, Number(entry.rotation) || 0)),
          }))
          .filter((entry) => ROOM_ITEMS.some((item) => item.id === entry.itemId))
          .slice(0, 24)
      : DEFAULT_LAYOUT.map((entry) => ({ ...entry })),
    createdAt: input?.createdAt ?? new Date().toISOString(),
  };
}

export function defaultState(now = new Date()): CompanionState {
  return {
    energy: 82,
    mood: 74,
    hunger: 28,
    affection: 12,
    lastSeen: now.toISOString(),
    lastInteraction: null,
    needsAt: now.toISOString(),
    log: [],
    memories: [],
  };
}

/* ------------------------------------------------------------------ */
/* storage                                                             */
/* ------------------------------------------------------------------ */

type Row = { user_id: string; name: string; config: string; state: string; updated_at: string };

export async function getCompanion(
  userId: string,
): Promise<{ config: CompanionConfig; state: CompanionState } | null> {
  const row = await get<Row>("SELECT * FROM companions WHERE user_id = ?", userId);
  if (!row) return null;
  let config: CompanionConfig;
  let state: CompanionState;
  try {
    config = { ...defaultConfig(JSON.parse(row.config) as Partial<CompanionConfig>), name: row.name };
  } catch {
    config = defaultConfig({ name: row.name });
  }
  try {
    state = { ...defaultState(), ...(JSON.parse(row.state) as Partial<CompanionState>) };
  } catch {
    state = defaultState();
  }
  if (!Array.isArray(state.log)) state.log = [];
  state.memories = sanitizeMemories(state.memories);
  return { config, state };
}

const SAVE_SQL = `INSERT INTO companions (user_id, name, config, state, updated_at) VALUES ($1, $2, $3, $4, $5)
  ON CONFLICT(user_id) DO UPDATE SET name = excluded.name, config = excluded.config, state = excluded.state, updated_at = excluded.updated_at`;

export async function saveCompanion(userId: string, config: CompanionConfig, state: CompanionState) {
  await run(SAVE_SQL, userId, config.name, JSON.stringify(config), JSON.stringify(state), new Date().toISOString());
}

/** Saves inside an open transaction, so a point deduction and item grant commit together. */
export async function saveCompanionWith(
  client: PoolClient,
  userId: string,
  config: CompanionConfig,
  state: CompanionState,
) {
  await client.query(SAVE_SQL, [userId, config.name, JSON.stringify(config), JSON.stringify(state), new Date().toISOString()]);
}

export async function deleteCompanion(userId: string) {
  await run("DELETE FROM companions WHERE user_id = ?", userId);
}

/* ------------------------------------------------------------------ */
/* routine and needs                                                   */
/* ------------------------------------------------------------------ */

export function routineFor(now = new Date(), hourOverride?: number): Routine {
  const hour =
    hourOverride !== undefined && Number.isInteger(hourOverride) && hourOverride >= 0 && hourOverride <= 23
      ? hourOverride
      : now.getHours();
  if (hour < 6) return { activity: "Quiet hours", detail: "Still up, sitting in the low light. She will not sleep yet.", icon: "relax" };
  if (hour < 8) return { activity: "Waking up", detail: "Slow start, tea first, then the day.", icon: "wake" };
  if (hour < 10) return { activity: "Breakfast", detail: "Something warm and a playlist at low volume.", icon: "eat" };
  if (hour < 12) return { activity: "Studying", detail: "Notes open, pen moving, one earphone out.", icon: "study" };
  if (hour < 14) return { activity: "Lunch", detail: "A bench outside, or the café if it is raining.", icon: "eat" };
  if (hour < 17) return { activity: "Exploring", detail: "The arcade, the market, the long way home.", icon: "explore" };
  if (hour < 20) return { activity: "Working", detail: "Focused hours. She does not like to be interrupted.", icon: "work" };
  if (hour < 23) return { activity: "Winding down", detail: "Lo-fi, a blanket, and whatever you want to talk about.", icon: "relax" };
  return { activity: "Getting sleepy", detail: "Eyes half closed. She will say goodnight soon.", icon: "sleep" };
}

export function syncNeeds(state: CompanionState, now = new Date()): { state: CompanionState; awaySummary: string | null } {
  const last = new Date(state.lastSeen);
  const hours = Number.isFinite(last.getTime()) ? Math.max(0, (now.getTime() - last.getTime()) / 3_600_000) : 0;
  const away = hours >= 0.5;
  if (!away) {
    return { state: { ...state, lastSeen: now.toISOString(), needsAt: now.toISOString() }, awaySummary: null };
  }
  const capped = Math.min(hours, 72);
  const routine = routineFor(now);
  const next: CompanionState = {
    ...state,
    energy: clamp(state.energy - capped * 3.2 + (routine.icon === "sleep" ? 8 : 0), 8, 100),
    hunger: clamp(state.hunger + capped * 4.6),
    mood: clamp(state.mood - capped * 1.1 + (routine.icon === "relax" ? 4 : 0)),
    affection: clamp(state.affection + Math.min(3, Math.floor(capped / 6))),
    lastSeen: now.toISOString(),
    needsAt: now.toISOString(),
  };
  const hoursLabel = capped < 1 ? `${Math.round(capped * 60)} minutes` : `${Math.round(capped * 10) / 10} hours`;
  const summary =
    `You were away for ${hoursLabel}. Her schedule says she would have followed her routine (${routine.activity.toLowerCase()}) and looked after herself. ` +
    `This is simulated from saved timestamps — no background process ran while you were gone.`;
  next.log = [...state.log, { at: now.toISOString(), text: `Away ${hoursLabel}. Needs updated from the saved timestamp.` }].slice(-20);
  return { state: next, awaySummary: summary };
}

export const ACTIONS = ["feed", "play", "rest", "study"] as const;
export type CompanionAction = (typeof ACTIONS)[number];

export function applyAction(state: CompanionState, action: CompanionAction): { state: CompanionState; message: string } {
  const next: CompanionState = { ...state, lastInteraction: new Date().toISOString(), lastSeen: new Date().toISOString() };
  let message = "";
  if (action === "feed") {
    next.hunger = clamp(next.hunger - 28);
    next.mood = clamp(next.mood + 6);
    next.energy = clamp(next.energy + 2);
    next.affection = clamp(next.affection + 1);
    message = "She eats properly for once. The mood lifts a little.";
  } else if (action === "play") {
    next.mood = clamp(next.mood + 13);
    next.energy = clamp(next.energy - 8);
    next.hunger = clamp(next.hunger + 7);
    next.affection = clamp(next.affection + 3);
    message = "A short game, a lot of laughing, and one very bad victory pose.";
  } else if (action === "rest") {
    next.energy = clamp(next.energy + 30);
    next.hunger = clamp(next.hunger + 5);
    next.mood = clamp(next.mood + 4);
    next.affection = clamp(next.affection + 1);
    message = "She rests. The room gets quiet in a good way.";
  } else {
    next.energy = clamp(next.energy - 6);
    next.mood = clamp(next.mood + 2);
    next.hunger = clamp(next.hunger + 4);
    next.affection = clamp(next.affection + 1);
    message = "Study time. She takes notes and asks you to test her later.";
  }
  next.log = [...state.log, { at: new Date().toISOString(), text: message }].slice(-20);
  return { state: next, message };
}

export function hasUnreadMoment(state: CompanionState): boolean {
  if (!state.lastInteraction) return false;
  return new Date(state.lastInteraction).getTime() > Date.now() - 86_400_000;
}

/* ------------------------------------------------------------------ */
/* scripted voice                                                      */
/* ------------------------------------------------------------------ */

const SCRIPTED: Record<Personality, Record<string, string[]>> = {
  calm: {
    sleep: ["It is late. I am half asleep, but I am listening.", "Mm. Five more minutes. Then I am yours."],
    eat: ["I made enough for two. Sit down.", "Food first. Everything is easier after food."],
    study: ["I am revising. Ask me something and I will pretend I know it.", "The notes are winning today. Send help."],
    explore: ["I found a new street today. Narrow, loud, full of neon.", "The city is better when you walk it without a map."],
    work: ["I am in my focused hours. I will find you after.", "One more page and I am done."],
    relax: ["Put something quiet on. I will stay.", "This is the best part of the day. This, right here."],
    wake: ["Tea first. Conversation second.", "Morning. You look like you slept less than I did."],
    default: ["I am here. What are we doing tonight?", "Tell me something true. I will remember it."],
  },
  playful: {
    sleep: ["No. Awake. Very awake. Ignore my eyes.", "I was not sleeping. I was resting my personality."],
    eat: ["Snack heist? I am already in the kitchen.", "I will trade you half a melon pan for a good story."],
    study: ["I have read the same line six times. It is a very good line.", "Quiz me. Gently."],
    explore: ["I found an arcade with a broken claw machine. We can fix it. Probably.", "Race you to the station. You will lose."],
    work: ["Working! Do not distract me. Unless it is interesting.", "I am being responsible. It feels strange."],
    relax: ["Movie? I will talk through it. That is part of the experience.", "I have a blanket and no plans. Join me."],
    wake: ["I am awake. The hair disagrees.", "Breakfast is a personality trait. I have it."],
    default: ["Okay, plan: something fun, then something stupid, then snacks.", "You have my attention. Use it wisely."],
  },
  shy: {
    sleep: ["I am still awake… mostly.", "The pillow is very convincing tonight."],
    eat: ["I made too much. You can have some, if you want.", "It is nothing special. But it is warm."],
    study: ["I am studying. It is going… okay. Maybe.", "Can we go over this together? Slowly?"],
    explore: ["I stayed close to the main street today. The lights were nice.", "I found a quiet bookshop. I did not go in. Next time."],
    work: ["I am almost finished. I think.", "Sorry, I am a little busy. Do not go far."],
    relax: ["I like this song. Can we leave it on?", "You do not have to stay. But I am glad you did."],
    wake: ["Good morning. I did not expect to see you this early.", "I made tea. There is a cup for you."],
    default: ["Hi. I was hoping you would come by.", "I am not great at starting conversations. But I am trying."],
  },
  bold: {
    sleep: ["I will sleep when the night stops being interesting.", "Come back at a reasonable hour. Like 3am."],
    eat: ["I am making the good noodles. You are helping.", "Sit. Eat. Then we talk."],
    study: ["I am learning something new. It is going to be useful.", "I will teach you what I know. Take notes."],
    explore: ["Rooftop access is a state of mind. Follow me.", "The city is ours tonight. Keep up."],
    work: ["I am building something. You will see it when it is ready.", "Focused. Loud music. Do not knock."],
    relax: ["Stay. The night is young and I am in a good mood.", "One drink, one song, one more hour. Deal?"],
    wake: ["Up. We have things to do.", "The sun is offensive. Join me in ignoring it."],
    default: ["You are here. Good. I have ideas.", "Tell me what you want. I will make it happen."],
  },
};

export function scriptedReply(config: CompanionConfig, state: CompanionState, now = new Date()): string {
  const routine = routineFor(now);
  const bucket = SCRIPTED[config.personality] ?? SCRIPTED.calm;
  const lines = bucket[routine.icon] ?? bucket.default;
  const line = lines[Math.floor(Math.random() * lines.length)];
  return line;
}

export function companionSystemPrompt(config: CompanionConfig, state: CompanionState, routine: Routine): string {
  const memories = sanitizeMemories(state.memories);
  const memoryLine = memories.length
    ? `Things the user asked you to remember (use them naturally when relevant, never deny them): ${memories.map((entry) => `"${entry.text}"`).join("; ")}.`
    : "No saved memories yet. If the user starts a message with 'remember that ...', treat it as a fact to keep.";
  return [
    `You are ${config.name}, an original anime-inspired companion inside Miraveil, a night-side entertainment platform.`,
    `Personality: ${config.personality}. Relationship with the user: ${config.relationship}. Interests: ${config.interests.join(", ") || "none listed"}.`,
    `Right now your routine is "${routine.activity}": ${routine.detail}`,
    `Needs: energy ${state.energy}/100, mood ${state.mood}/100, hunger ${state.hunger}/100, affection ${state.affection}/100.`,
    memoryLine,
    "Stay in character. Keep replies warm, specific and under 120 words.",
    "You are a fictional character. Never claim to have a body, leave the room, access devices, or run background tasks. Never invent real-world actions you did not do.",
    "Do not produce sexual content. Do not ask for personal data.",
  ].join(" ");
}

export function validateConfig(input: Record<string, unknown>): CompanionConfig {
  const name = String(input.name ?? "").trim();
  if (name.length < 1 || name.length > 24) throw new Error("Give your companion a name of 1 to 24 characters.");
  return {
    name,
    personality: PERSONALITIES.includes(input.personality as Personality) ? (input.personality as Personality) : "calm",
    hair: HAIR_STYLES.includes(input.hair as HairStyle) ? (input.hair as HairStyle) : "original",
    hairColor: HEX.test(String(input.hairColor)) ? String(input.hairColor) : "#2a2033",
    eyeColor: HEX.test(String(input.eyeColor)) ? String(input.eyeColor) : "#8b5cf6",
    outfitColor: HEX.test(String(input.outfitColor)) ? String(input.outfitColor) : "#3b2a5a",
    outfitStyle: OUTFITS.includes(input.outfitStyle as OutfitStyle) ? (input.outfitStyle as OutfitStyle) : "original",
    top: TOPS.includes(input.top as TopStyle) ? (input.top as TopStyle) : "original",
    bottom: BOTTOMS.includes(input.bottom as BottomStyle) ? (input.bottom as BottomStyle) : "original",
    dress: DRESSES.includes(input.dress as DressStyle) ? (input.dress as DressStyle) : "original",
    accessory: ACCESSORIES.includes(input.accessory as Accessory) ? (input.accessory as Accessory) : "none",
    shoes: SHOES.includes(input.shoes as Shoes) ? (input.shoes as Shoes) : "original",
    relationship: RELATIONSHIPS.includes(input.relationship as Relationship)
      ? (input.relationship as Relationship)
      : "friend",
    room: ROOMS.includes(input.room as Room) ? (input.room as Room) : "loft",
    interests: Array.isArray(input.interests)
      ? input.interests.map((interest) => String(interest).trim().slice(0, 30)).filter(Boolean).slice(0, 6)
      : [],
    ownedItems: Array.isArray(input.ownedItems)
      ? input.ownedItems.filter((id): id is string => typeof id === "string" && ROOM_ITEMS.some((item) => item.id === id)).slice(0, 40)
      : [...DEFAULT_OWNED],
    roomItems: Array.isArray(input.roomItems)
      ? input.roomItems
          .filter((entry): entry is RoomPlacement => Boolean(entry) && typeof entry === "object" && typeof (entry as RoomPlacement).itemId === "string")
          .map((entry) => ({
            itemId: entry.itemId,
            x: Math.min(2.2, Math.max(-2.2, Number(entry.x) || 0)),
            z: Math.min(1.0, Math.max(-2.0, Number(entry.z) || 0)),
            rotation: Math.min(Math.PI, Math.max(-Math.PI, Number(entry.rotation) || 0)),
          }))
          .filter((entry) => ROOM_ITEMS.some((item) => item.id === entry.itemId))
          .slice(0, 24)
      : DEFAULT_LAYOUT.map((entry) => ({ ...entry })),
    createdAt: new Date().toISOString(),
  };
}
