/**
 * Aetherveil original cast. These seven characters are Miraveil originals
 * drawn from the supplied Aetherveil concept art (hair, outfit colours, gear
 * and roles). They are not from any existing anime or game.
 *
 * This file is data only so server code can read the list without loading
 * Three.js. The 3D figure builder lives in cast.ts.
 */

export type CastLook = {
  body: "f" | "m";
  hairStyle: "short" | "long" | "twin" | "ponytail" | "bob";
  coat: "long" | "jacket" | "haori" | "dress" | "gown";
  legs: "pants" | "thighhighs" | "boots" | "stockings";
  sleeves: "long" | "detached" | "coat" | "haori" | "sleeveless" | "wide";
  hat?: boolean;
  headset?: boolean;
  flower?: boolean;
  sword?: "katana" | "twin";
  strap?: boolean;
};

export type CastMember = {
  slug: string;
  name: string;
  role: string;
  note: string;
  hair: number;
  hairShade: number;
  skin: number;
  eye: number;
  outfit: number;
  outfit2: number;
  accent: number;
  metal: number;
  look: CastLook;
};

export const AETHERVEIL_CAST: CastMember[] = [
  {
    slug: "ren",
    name: "Ren Aizawa",
    role: "The Veilwalker",
    note: "Dark coat, white sash and a cyan blade line",
    hair: 0x1b2030,
    hairShade: 0x2c3550,
    skin: 0xf0d2c2,
    eye: 0x4fa8ff,
    outfit: 0x101219,
    outfit2: 0xe8edf7,
    accent: 0x35d6ff,
    metal: 0x9aa4c0,
    look: { body: "m", hairStyle: "short", coat: "long", legs: "pants", sleeves: "coat", flower: true, strap: true },
  },
  {
    slug: "kaguya",
    name: "Kaguya Shirogane",
    role: "Frost Oracle",
    note: "Silver hair, white and royal-blue gown, gold trim",
    hair: 0xeef2ff,
    hairShade: 0xc6d2f2,
    skin: 0xf6ddd0,
    eye: 0x6aa8ff,
    outfit: 0xf2f5ff,
    outfit2: 0x2a4c9a,
    accent: 0xffd98a,
    metal: 0xe8c67a,
    look: { body: "f", hairStyle: "long", coat: "gown", legs: "boots", sleeves: "wide", flower: true },
  },
  {
    slug: "sumire",
    name: "Sumire Yoruha",
    role: "Violet Edge",
    note: "High ponytail, black and violet techwear, twin blades",
    hair: 0x6c4bb6,
    hairShade: 0x9270e6,
    skin: 0xf4d8cb,
    eye: 0xb58cff,
    outfit: 0x16121f,
    outfit2: 0x7b4fe0,
    accent: 0xa78bfa,
    metal: 0x9a94b8,
    look: { body: "f", hairStyle: "ponytail", coat: "dress", legs: "thighhighs", sleeves: "detached", sword: "twin" },
  },
  {
    slug: "lilith",
    name: "Lilith Astral",
    role: "Veil Arcanist",
    note: "Violet flower witch hat, ash-lilac hair, black and white dress",
    hair: 0xdcc9ef,
    hairShade: 0xb79fd6,
    skin: 0xf7ddcf,
    eye: 0xc084fc,
    outfit: 0x1a1426,
    outfit2: 0xf1e8ff,
    accent: 0xa855f7,
    metal: 0xc4b5e2,
    look: { body: "f", hairStyle: "long", coat: "dress", legs: "stockings", sleeves: "detached", hat: true },
  },
  {
    slug: "hayate",
    name: "Hayate Katsuragi",
    role: "Skyline Driver",
    note: "Ash-brown hair, black driver jacket, cyan trim",
    hair: 0x6f5a4c,
    hairShade: 0x8f7866,
    skin: 0xeac8ad,
    eye: 0x6f8cff,
    outfit: 0x17181f,
    outfit2: 0x232533,
    accent: 0x35d6ff,
    metal: 0xa8b0c4,
    look: { body: "m", hairStyle: "short", coat: "jacket", legs: "pants", sleeves: "coat", strap: true },
  },
  {
    slug: "souji",
    name: "Souji Byakuya",
    role: "Blade of the Gate",
    note: "Silver hair, white haori over black, long katana",
    hair: 0xdcdfe8,
    hairShade: 0xb6bdd2,
    skin: 0xf0d4c3,
    eye: 0x9dc5ff,
    outfit: 0x131318,
    outfit2: 0xf2f0ea,
    accent: 0x3f7cff,
    metal: 0xd7b46a,
    look: { body: "m", hairStyle: "short", coat: "haori", legs: "pants", sleeves: "haori", sword: "katana" },
  },
  {
    slug: "noa",
    name: "Noa Midorikawa",
    role: "Signal Idol",
    note: "Teal twin tails, stage jacket, glowing headset",
    hair: 0x35d6d0,
    hairShade: 0x1fa8ae,
    skin: 0xf6dbcd,
    eye: 0x2fe0d0,
    outfit: 0x15161d,
    outfit2: 0xf3f6fa,
    accent: 0x2fe0d0,
    metal: 0x9aa4c0,
    look: { body: "f", hairStyle: "twin", coat: "dress", legs: "thighhighs", sleeves: "detached", headset: true },
  },
];

export function castBySlug(slug: string): CastMember {
  return AETHERVEIL_CAST.find((member) => member.slug === slug) ?? AETHERVEIL_CAST[0];
}
