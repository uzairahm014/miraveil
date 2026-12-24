import { HAIR_STYLES, avatarById, type CharacterAppearance, type GameSave, type GameSettings, type HairStyle, type Inventory, type Quality, type ZoneId } from "./types";
import { NPCS, ZONES, questText, scheduleAt, weatherAt } from "./data";

export const START_MINUTES = 20 * 60 + 30;
export const DAY_LENGTH_MINUTES = 1440;
export const QUEST_REWARD = 120;

export const DEFAULT_SETTINGS: GameSettings = {
  quality: "medium",
  sensitivity: 1,
  mute: false,
  showFps: true,
  rain: "auto",
};

export const DEFAULT_APPEARANCE: CharacterAppearance = {
  // New players start in the CC0 anime avatar "Shibu". The colour-customisable
  // Nightfall runner is still one tap away in the look editor.
  avatarId: "builtin:shibu",
  skin: 0xe8b894,
  hair: 0x171b2a,
  eye: 0x7c5cff,
  jacket: 0x2a3350,
  pants: 0x141824,
  accent: 0x22d3ee,
  hairStyle: "short",
  height: 1.76,
  headphones: true,
  glasses: false,
  cap: false,
  apron: false,
  scarf: false,
};

export function hexToNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 0xffffff) return Math.floor(value);
  if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) return parseInt(value.slice(1), 16);
  return null;
}

export function sanitiseAppearance(input: unknown): CharacterAppearance {
  const raw = (input && typeof input === "object" ? input : {}) as Partial<CharacterAppearance>;
  const base = DEFAULT_APPEARANCE;
  const colour = (value: unknown, fallback: number) => hexToNumber(value) ?? fallback;
  return {
    avatarId: typeof raw.avatarId === "string" && avatarById(raw.avatarId) ? raw.avatarId : "",
    skin: colour(raw.skin, base.skin),
    hair: colour(raw.hair, base.hair),
    eye: colour(raw.eye, base.eye ?? 0x7c5cff),
    jacket: colour(raw.jacket, base.jacket),
    pants: colour(raw.pants, base.pants),
    accent: colour(raw.accent, base.accent),
    hairStyle: HAIR_STYLES.includes(raw.hairStyle as HairStyle) ? (raw.hairStyle as HairStyle) : base.hairStyle,
    height: num(raw.height, base.height, 1.5, 2.0),
    glasses: Boolean(raw.glasses),
    apron: Boolean(raw.apron),
    cap: Boolean(raw.cap),
    headphones: Boolean(raw.headphones),
    scarf: Boolean(raw.scarf),
  };
}

export function newSave(): GameSave {
  return {
    version: 1,
    player: { x: ZONES.street.spawn.x, z: ZONES.street.spawn.z, yaw: ZONES.street.spawn.yaw, stamina: 100 },
    appearance: sanitiseAppearance(DEFAULT_APPEARANCE),
    zone: "street",
    minutes: START_MINUTES,
    day: 1,
    money: 35,
    inventory: { phone: 1, ticket: 1 },
    questStage: 0,
    relationships: {},
    talkedOn: {},
    flags: { catMet: false, catFollowing: false, rodeMetro: false },
    settings: { ...DEFAULT_SETTINGS },
    savedAt: new Date().toISOString(),
  };
}

const QUALITIES: Quality[] = ["low", "medium", "high"];
const ZONE_IDS: ZoneId[] = ["street", "cafe", "lobby", "konbini"];

function num(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, n));
}

function inventoryOf(value: unknown): Inventory {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Inventory = Object.create(null) as Inventory;
  for (const [key, count] of Object.entries(value as Record<string, unknown>)) {
    if (!/^[a-z0-9_-]{1,24}$/i.test(key)) continue;
    if (typeof count === "number" && Number.isFinite(count) && count > 0) out[key] = Math.min(999, Math.floor(count));
  }
  return out;
}

/** Default runner look saved before 2.9.1 moves to the CC0 "Shibu" anime avatar; customised runners stay. */
function migrateAppearance(input: unknown): CharacterAppearance {
  const look = sanitiseAppearance(input);
  if (look.avatarId) return look;
  const raw = (input && typeof input === "object" ? input : {}) as Partial<CharacterAppearance>;
  const untouched =
    raw.hairStyle === undefined ||
    (raw.skin === DEFAULT_APPEARANCE.skin &&
      raw.hair === DEFAULT_APPEARANCE.hair &&
      raw.eye === DEFAULT_APPEARANCE.eye &&
      raw.jacket === DEFAULT_APPEARANCE.jacket &&
      raw.pants === DEFAULT_APPEARANCE.pants &&
      raw.accent === DEFAULT_APPEARANCE.accent &&
      raw.hairStyle === DEFAULT_APPEARANCE.hairStyle &&
      raw.headphones === true &&
      !raw.glasses &&
      !raw.cap &&
      !raw.apron &&
      !raw.scarf);
  return untouched ? { ...look, avatarId: DEFAULT_APPEARANCE.avatarId } : look;
}

export function sanitiseSave(input: unknown): GameSave | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Partial<GameSave>;
  if (raw.version !== 1) return null;
  const player: Partial<GameSave["player"]> = raw.player ?? {};
  const settings = raw.settings ?? DEFAULT_SETTINGS;
  const zone: ZoneId = ZONE_IDS.includes(raw.zone as ZoneId) ? (raw.zone as ZoneId) : "street";
  const spawn = ZONES[zone].spawn;
  const questStage = num(raw.questStage, 0, 0, 3);
  return {
    version: 1,
    player: {
      x: num(player.x, spawn.x, -300, 300),
      z: num(player.z, spawn.z, -300, 300),
      yaw: num(player.yaw, spawn.yaw, -Math.PI * 4, Math.PI * 4),
      stamina: num(player.stamina, 100, 0, 100),
    },
    appearance: migrateAppearance(raw.appearance),
    zone,
    minutes: num(raw.minutes, START_MINUTES, 0, 1439),
    day: num(raw.day, 1, 1, 9999),
    money: num(raw.money, 35, 0, 999999),
    inventory: inventoryOf(raw.inventory),
    questStage,
    relationships: Object.fromEntries(
      NPCS.map((npc) => {
        const value = raw.relationships?.[npc.id];
        return [npc.id, num(value, 0, 0, 100)];
      }),
    ),
    talkedOn: Object.fromEntries(
      NPCS.map((npc) => {
        const value = raw.talkedOn?.[npc.id];
        return [npc.id, num(value, 0, 0, 9999)];
      }),
    ),
    flags: {
      catMet: Boolean(raw.flags?.catMet),
      catFollowing: Boolean(raw.flags?.catFollowing),
      rodeMetro: Boolean(raw.flags?.rodeMetro),
    },
    settings: {
      quality: QUALITIES.includes(settings.quality) ? settings.quality : "medium",
      sensitivity: num(settings.sensitivity, 1, 0.3, 2.5),
      mute: Boolean(settings.mute),
      showFps: Boolean(settings.showFps),
      rain: settings.rain === "on" || settings.rain === "off" ? settings.rain : "auto",
    },
    savedAt: new Date().toISOString(),
  };
}

export function advanceClock(save: GameSave, gameMinutes: number): void {
  const total = save.minutes + gameMinutes;
  const days = Math.floor(total / DAY_LENGTH_MINUTES);
  save.minutes = ((total % DAY_LENGTH_MINUTES) + DAY_LENGTH_MINUTES) % DAY_LENGTH_MINUTES;
  save.day += days;
}

export function restUntilMorning(save: GameSave): void {
  if (save.minutes >= 7 * 60 && save.minutes < 18 * 60) {
    save.minutes = 18 * 60 + 30;
  } else {
    save.minutes = 7 * 60;
    save.day += 1;
  }
  save.player.stamina = 100;
}

export function addItem(save: GameSave, id: string, count = 1): void {
  save.inventory[id] = Math.max(0, (save.inventory[id] ?? 0) + count);
  if (save.inventory[id] === 0) delete save.inventory[id];
}

export function buy(save: GameSave, id: string, price: number): boolean {
  if (save.money < price) return false;
  save.money -= price;
  addItem(save, id, 1);
  return true;
}

export function applyAction(save: GameSave, action: string, npcId?: string): string | null {
  switch (action) {
    case "acceptQuest": {
      if (save.questStage === 0) {
        save.questStage = 1;
        return "Quest added · The Last Train";
      }
      return null;
    }
    case "deliverParcel": {
      if (save.questStage === 2 && (save.inventory.parcel ?? 0) > 0) {
        addItem(save, "parcel", -1);
        save.questStage = 3;
        save.money += QUEST_REWARD;
        if (npcId) save.relationships[npcId] = Math.min(100, (save.relationships[npcId] ?? 0) + 20);
        return `Parcel delivered · +${QUEST_REWARD} credits`;
      }
      return null;
    }
    case "buyFish":
      return buy(save, "fish", 8) ? "Bought grilled fish · 8 credits" : "Not enough credits";
    case "buyEnergy":
      return buy(save, "energy", 5) ? "Bought citrus energy · 5 credits" : "Not enough credits";
    case "buyNoodle":
      return buy(save, "noodle", 10) ? "Bought night noodles · 10 credits" : "Not enough credits";
    case "buyCoffee":
      return buy(save, "coffee", 6) ? "Mira coffee · 6 credits" : "Not enough credits";
    case "buyGift":
      return buy(save, "gift", 20) ? "Paper charm · 20 credits" : "Not enough credits";
    case "feedCat": {
      if ((save.inventory.fish ?? 0) <= 0) return "You need grilled fish. Akari Mart sells it.";
      addItem(save, "fish", -1);
      save.flags.catMet = true;
      save.flags.catFollowing = true;
      save.relationships.nori = Math.min(100, (save.relationships.nori ?? 0) + 15);
      return "Nori accepts the fish and follows you.";
    }
    case "petCat": {
      save.flags.catMet = true;
      save.relationships.nori = Math.min(100, (save.relationships.nori ?? 0) + 5);
      return "Nori purrs. Something small is now on your side.";
    }
    case "rest": {
      restUntilMorning(save);
      return "You rest until morning.";
    }
    default:
      return null;
  }
}

export function talkBonus(save: GameSave, npcId: string): void {
  if (save.talkedOn[npcId] === save.day) return;
  save.talkedOn[npcId] = save.day;
  save.relationships[npcId] = Math.min(100, (save.relationships[npcId] ?? 0) + 2);
}

export function npcPosition(save: GameSave, npcId: string): { x: number; z: number; zone: ZoneId; activity: string } | null {
  const npc = NPCS.find((n) => n.id === npcId);
  if (!npc) return null;
  const slot = scheduleAt(npc.schedule, save.minutes);
  return { x: slot.x, z: slot.z, zone: slot.zone, activity: slot.activity };
}

export function isRaining(save: GameSave): boolean {
  return weatherAt(save);
}

export function questObjective(save: GameSave): string {
  return questText(save).text;
}

export function canAfford(save: GameSave, price: number): boolean {
  return save.money >= price;
}

export function zoneLabel(zone: ZoneId): string {
  return ZONES[zone].label;
}
