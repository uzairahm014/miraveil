import type {
  CharacterAppearance,
  DialogueOption,
  GameSave,
  NpcDef,
  ScheduleEntry,
  ShopItem,
  Talk,
  ZoneId,
} from "./types";

export const GAME_TITLE = "Nightfall";
export const GAME_SUBTITLE = "Chapter One · The Last Train";

export const ZONES: Record<ZoneId, { label: string; spawn: { x: number; z: number; yaw: number }; bounds: { minX: number; maxX: number; minZ: number; maxZ: number } }> = {
  street: {
    label: "Kisetsu Ward",
    spawn: { x: 0, z: 22, yaw: Math.PI },
    bounds: { minX: -28, maxX: 28, minZ: -45, maxZ: 45 },
  },
  cafe: {
    label: "Mira Café",
    spawn: { x: 140, z: 4.4, yaw: Math.PI },
    bounds: { minX: 131.4, maxX: 148.6, minZ: -6.5, maxZ: 6.5 },
  },
  lobby: {
    label: "Lumen Apartments",
    spawn: { x: 180, z: 3.6, yaw: Math.PI },
    bounds: { minX: 172.4, maxX: 187.6, minZ: -5.5, maxZ: 5.5 },
  },
  konbini: {
    label: "Akari Mart",
    spawn: { x: 220, z: 3.6, yaw: Math.PI },
    bounds: { minX: 211.4, maxX: 228.6, minZ: -5.5, maxZ: 5.5 },
  },
};

export const INTERIOR_ANCHORS: Record<Exclude<ZoneId, "street">, Record<string, { x: number; z: number }>> = {
  cafe: {
    aiko: { x: 140, z: -3.2 },
    kaito: { x: 134.2, z: 0.5 },
    ren: { x: 145.4, z: 1 },
  },
  lobby: {
    aiko: { x: 176.4, z: -3.2 },
    ren: { x: 180, z: -3.2 },
    sora: { x: 183.6, z: -3.2 },
    mei: { x: 176.4, z: 1.6 },
    yuna: { x: 183.6, z: 1.6 },
    taro: { x: 180, z: 1.6 },
  },
  konbini: {
    mei: { x: 220, z: -3.4 },
    taro: { x: 216, z: 2.2 },
  },
};

export const SHOP_ITEMS: ShopItem[] = [
  { id: "fish", name: "Grilled fish", price: 8, description: "Nori the cat will follow you for this.", action: "buyFish" },
  { id: "energy", name: "Citrus energy", price: 5, description: "Restores stamina to full.", action: "buyEnergy" },
  { id: "noodle", name: "Night noodles", price: 10, description: "Warm food. Small stamina boost.", action: "buyNoodle" },
  { id: "gift", name: "Paper charm", price: 20, description: "A keepsake for your satchel. No mechanic is attached to it yet.", action: "buyGift" },
];

export const ITEM_NAMES: Record<string, string> = {
  phone: "Phone",
  ticket: "Last train ticket",
  parcel: "Sora's parcel",
  fish: "Grilled fish",
  energy: "Citrus energy",
  noodle: "Night noodles",
  coffee: "Mira coffee",
  gift: "Paper charm",
  drink: "Vending drink",
};

export function questText(save: GameSave): { title: string; text: string; stage: number } {
  switch (save.questStage) {
    case 0:
      return {
        title: "The Last Train",
        text: "Sora is worried about a parcel lost at the station. Find Sora and ask about it.",
        stage: 0,
      };
    case 1:
      return {
        title: "The Last Train",
        text: "Open locker 09 on the station platform and take Sora's parcel.",
        stage: 1,
      };
    case 2:
      return {
        title: "The Last Train",
        text: "Return the parcel to Sora. Sora is around the park or the plaza tonight.",
        stage: 2,
      };
    default:
      return {
        title: "The Last Train",
        text: "Complete. Sora made the last train home. The city keeps its small promises.",
        stage: 3,
      };
  }
}

function relationship(save: GameSave, id: string): number {
  return save.relationships[id] ?? 0;
}

function withQuestStart(save: GameSave): Talk {
  if (save.questStage === 0) {
    return {
      text: "You are the one who knows the station, right? I left a parcel in locker 09 and the last train leaves in an hour. I cannot get through the gate without it.",
      options: [
        {
          label: "I will find locker 09.",
          reply: "Thank you. The lockers are by the south platform, under the clock. I will wait at the park.",
          action: "acceptQuest",
        },
        { label: "Not tonight, sorry.", reply: "That is fair. The city is not kind after midnight." },
      ],
    };
  }
  return {
    text: "The parcel came back. You are the reason I am not sleeping on the platform tonight. Stay for the festival lights, okay?",
    options: [
      { label: "Tell me about the city.", reply: "Kisetsu Ward wakes up when the offices close. Neon, noodles, a cat that runs the alley. It is a good place to be lost." },
      { label: "See you around.", reply: "Last train is at 00:40. Do not miss it." },
    ],
  };
}

export const NPCS: NpcDef[] = [
  {
    id: "aiko",
    name: "Aiko",
    role: "Barista · Mira Café",
    accent: 0xf9a8d4,
    look: {
      skin: 0xf2c9a8,
      hair: 0x3b2a2a,
      jacket: 0x1b1d2a,
      pants: 0x2b2f42,
      accent: 0xf9a8d4,
      hairStyle: "bob",
      height: 1.63,
      apron: true,
    },
    schedule: [
      { from: 7, to: 15, zone: "cafe", x: 140, z: -3.2, activity: "Pulling espresso shots" },
      { from: 15, to: 16, zone: "street", x: 8, z: 12, activity: "Walking back from the café" },
      { from: 16, to: 20, zone: "street", x: 19, z: 35, activity: "Watching the park lights" },
      { from: 20, to: 2, zone: "lobby", x: 176.4, z: -3.2, activity: "Reading on the lobby sofa" },
      { from: 2, to: 7, zone: "lobby", x: 176.4, z: -3.2, activity: "Asleep" },
    ],
    talk: (save) => {
      if (save.questStage >= 2 && save.inventory.parcel) {
        return {
          text: "Sora has been pacing by the fountain all evening. Whatever you are carrying, I think it belongs to them.",
          options: [
            { label: "I am on my way.", reply: "Good. And drink some water. You look like a ghost with a backpack." },
          ],
        };
      }
      return {
        text:
          relationship(save, "aiko") > 8
            ? "Back again? The usual table is free. The city feels slower when it rains, doesn't it?"
            : "Welcome to Mira Café. We are open later than the trains. Coffee, quiet, and a window seat.",
        options: [
          { label: "One coffee, please. (6 credits)", reply: "Coming up. It is a dark roast from the mountains north of the ward.", action: "buyCoffee" },
          { label: "Who runs this place?", reply: "I do, mostly. My grandmother opened it in 1988. I keep the lights on for the night shift." },
          { label: "Just looking around.", reply: "Take your time. The rain is not going anywhere." },
        ],
      };
    },
  },
  {
    id: "ren",
    name: "Ren",
    role: "Student · Night classes",
    accent: 0x22d3ee,
    look: {
      skin: 0xd9a97f,
      hair: 0x11131a,
      jacket: 0x4f7cff,
      pants: 0x171b26,
      accent: 0x22d3ee,
      hairStyle: "spiky",
      height: 1.78,
      headphones: true,
    },
    schedule: [
      { from: 8, to: 13, zone: "street", x: -19, z: 35, activity: "Studying under the cherry trees" },
      { from: 13, to: 17, zone: "street", x: 0, z: -37, activity: "Waiting for the express" },
      { from: 17, to: 22, zone: "street", x: 24, z: 16, activity: "Losing at the arcade" },
      { from: 22, to: 8, zone: "lobby", x: 180, z: -3.2, activity: "Asleep with headphones on" },
    ],
    talk: () => ({
      text: "They say the arcade on the east side has a machine that pays out in real ramen coupons. I have not proved it. Yet.",
      options: [
        { label: "Any advice for a newcomer?", reply: "Stay on the lit streets after midnight, and do not trust the vending machine on 8th. It only sells cold soup." },
        { label: "Good luck with the machine.", reply: "Luck is a resource. I am saving mine for finals." },
      ],
    }),
  },
  {
    id: "mei",
    name: "Mei",
    role: "Night clerk · Akari Mart",
    accent: 0xa3e635,
    look: {
      skin: 0xe7bc96,
      hair: 0x6b2d3c,
      jacket: 0x1d2b22,
      pants: 0x22301f,
      accent: 0xa3e635,
      hairStyle: "ponytail",
      height: 1.6,
      apron: true,
    },
    schedule: [
      { from: 18, to: 2, zone: "konbini", x: 220, z: -3.4, activity: "Restocking the coolers" },
      { from: 2, to: 3, zone: "street", x: 9, z: 0, activity: "Walking home in the rain" },
      { from: 3, to: 14, zone: "lobby", x: 176.4, z: 1.6, activity: "Asleep" },
      { from: 14, to: 18, zone: "street", x: 8, z: 12, activity: "Buying dinner" },
    ],
    talk: () => ({
      text: "Welcome to Akari Mart. We are open twenty-four hours because the city never agrees on when to sleep.",
      options: [
        { label: "What is good tonight?", reply: "The fish is fresh. There is a cat in the alley behind the café that will become your best friend for one.", action: "buyFish" },
        { label: "Energy drink (5 credits).", reply: "Citrus. It tastes like a traffic light, but it works.", action: "buyEnergy" },
        { label: "Night noodles (10 credits).", reply: "Hot, salty, and better than the station food. Do not tell the station.", action: "buyNoodle" },
        { label: "Just browsing.", reply: "Take your time. The coolers hum in B flat." },
      ],
    }),
  },
  {
    id: "kaito",
    name: "Kaito",
    role: "Musician · Plaza",
    accent: 0xfbbf24,
    look: {
      skin: 0xc98f63,
      hair: 0x2c1b2e,
      jacket: 0x322044,
      pants: 0x14151f,
      accent: 0xfbbf24,
      hairStyle: "long",
      height: 1.74,
    },
    schedule: [
      { from: 10, to: 13, zone: "cafe", x: 134.2, z: 0.5, activity: "Writing lyrics by the window" },
      { from: 13, to: 19, zone: "street", x: 17, z: 34, activity: "Practising under the park trees" },
      { from: 19, to: 1, zone: "street", x: 0, z: 12, activity: "Playing to the plaza crowd" },
      { from: 1, to: 10, zone: "lobby", x: 183.6, z: 1.6, activity: "Asleep" },
    ],
    talk: (save) => ({
      text:
        relationship(save, "kaito") > 6
          ? "You again. I wrote a verse about the rain and the vending machine. It is either my best work or the coffee talking."
          : "The plaza has the best echo in the ward. Drop a coin in the case if the song gets you home.",
      options: [
        { label: "Play something for the rain.", reply: "This one is called 'Last Train, Wrong Platform'. It is about staying a little longer than you planned." },
        { label: "How long have you played?", reply: "Since I was twelve. The city is loud, so I learned to be louder, gently." },
        { label: "Do you know Sora?", reply: "The courier? Always running. Always late. Good heart, terrible sense of time." },
      ],
    }),
  },
  {
    id: "sora",
    name: "Sora",
    role: "Courier · Stranded",
    accent: 0x8b5cf6,
    look: {
      skin: 0xe0b088,
      hair: 0xd8d8e2,
      jacket: 0x28324a,
      pants: 0x1a1e2c,
      accent: 0x8b5cf6,
      hairStyle: "short",
      height: 1.7,
    },
    schedule: [
      { from: 6, to: 12, zone: "street", x: 0, z: -37, activity: "Running deliveries from the station" },
      { from: 12, to: 19, zone: "street", x: 0, z: 12, activity: "Waiting by the plaza clock" },
      { from: 19, to: 22, zone: "street", x: 18, z: 36, activity: "Pacing in the park" },
      { from: 22, to: 6, zone: "lobby", x: 180, z: -3.2, activity: "Awake, watching the door" },
    ],
    talk: (save) => withQuestStart(save),
  },
  {
    id: "yuna",
    name: "Yuna",
    role: "Muralist · Park",
    accent: 0x34d399,
    look: {
      skin: 0xeec6a4,
      hair: 0x1b2a2b,
      jacket: 0x245c4a,
      pants: 0x1a2a26,
      accent: 0x34d399,
      hairStyle: "bun",
      height: 1.68,
      glasses: true,
    },
    schedule: [
      { from: 9, to: 18, zone: "street", x: -17, z: 36, activity: "Painting the park mural" },
      { from: 18, to: 23, zone: "street", x: 25, z: 18, activity: "Drying paint at the arcade" },
      { from: 23, to: 9, zone: "lobby", x: 183.6, z: -3.2, activity: "Asleep" },
    ],
    talk: () => ({
      text: "I am painting the park wall. A city at night, with every window lit. It is not finished because the city keeps adding windows.",
      options: [
        { label: "It looks finished to me.", reply: "That is the nicest thing anyone has said about wet paint." },
        { label: "Where do you get your colours?", reply: "The neon signs. I steal them at 4am when they flicker. Very romantic. Very illegal." },
      ],
    }),
  },
  {
    id: "taro",
    name: "Taro",
    role: "Ramen vendor · Night stall",
    accent: 0xfb7185,
    look: {
      skin: 0xb87f56,
      hair: 0x16141a,
      jacket: 0x5a2230,
      pants: 0x1e1a20,
      accent: 0xfb7185,
      hairStyle: "short",
      height: 1.72,
      cap: true,
    },
    schedule: [
      { from: 18, to: 2, zone: "street", x: 13, z: 4, activity: "Working the ramen cart" },
      { from: 2, to: 4, zone: "konbini", x: 216, z: 2.2, activity: "Buying a late dinner" },
      { from: 4, to: 18, zone: "lobby", x: 180, z: 1.6, activity: "Asleep" },
    ],
    talk: () => ({
      text: "Two bowls left. The broth has been going since noon. You look like you have been walking all night.",
      options: [
        { label: "One bowl, please. (10 credits)", reply: "Good choice. Do not tell the café, but their coffee is just soup for people in a hurry.", action: "buyNoodle" },
        { label: "Have you seen a courier named Sora?", reply: "The one with the blue bag? They ran south two hours ago, then ran back. That is a person with a problem." },
      ],
    }),
  },
];

export const NPC_BY_ID: Record<string, NpcDef> = Object.fromEntries(NPCS.map((npc) => [npc.id, npc]));

export const ACHIEVEMENT_HINTS: Record<string, string> = {
  parcel: "Return Sora's parcel.",
  cat: "Make a friend in the alley.",
  coffee: "Order something warm at Mira Café.",
};

export const MAP_LABELS: { x: number; z: number; label: string; tone: string }[] = [
  { x: -20, z: 13, label: "CAFÉ", tone: "#f9a8d4" },
  { x: 20, z: 0, label: "MART", tone: "#a3e635" },
  { x: -20, z: -16, label: "HOMES", tone: "#8b5cf6" },
  { x: 0, z: -43, label: "STATION", tone: "#22d3ee" },
  { x: 20, z: 36, label: "PARK", tone: "#34d399" },
  { x: 0, z: 12, label: "PLAZA", tone: "#fbbf24" },
];

export function scheduleAt(entry: ScheduleEntry[], minutes: number): ScheduleEntry {
  const hour = (minutes / 60) % 24;
  for (const slot of entry) {
    if (slot.from <= slot.to) {
      if (hour >= slot.from && hour < slot.to) return slot;
    } else if (hour >= slot.from || hour < slot.to) {
      return slot;
    }
  }
  return entry[0];
}

export function formatClock(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${h.toString().padStart(2, "0")}:${Math.floor(m % 60).toString().padStart(2, "0")}`;
}

export function weatherAt(save: GameSave): boolean {
  if (save.settings.rain === "on") return true;
  if (save.settings.rain === "off") return false;
  const block = Math.floor(save.minutes / 360) % 4;
  return block === 0 || block === 2;
}

export function shopActionLabel(item: ShopItem): string {
  return `${item.name} — ${item.price} credits`;
}

export function makeOption(label: string, reply: string, action?: DialogueOption["action"]): DialogueOption {
  return { label, reply, action };
}
