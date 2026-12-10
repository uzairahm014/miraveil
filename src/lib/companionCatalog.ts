export type RoomItemCategory = "furniture" | "gaming" | "peripherals" | "pet" | "baby" | "decor";

export type RoomItem = {
  id: string;
  name: string;
  category: RoomItemCategory;
  price: number;
  detail: string;
  defaultX: number;
  defaultZ: number;
  rotation: number;
};

export type RoomPlacement = {
  itemId: string;
  x: number;
  z: number;
  rotation: number;
};

export const ROOM_ITEMS: RoomItem[] = [
  { id: "sofa", name: "Cloud sofa", category: "furniture", price: 120, detail: "A low sofa with two soft cushions.", defaultX: 0.35, defaultZ: -0.55, rotation: 0 },
  { id: "bed", name: "Night bed", category: "furniture", price: 150, detail: "A single bed with a pillow and blanket.", defaultX: 1.55, defaultZ: -1.1, rotation: 0 },
  { id: "desk", name: "Study desk", category: "furniture", price: 100, detail: "A desk with a monitor and a lamp.", defaultX: -1.35, defaultZ: -1.5, rotation: 0 },
  { id: "chair", name: "Soft chair", category: "furniture", price: 60, detail: "A chair for sitting and reading.", defaultX: -0.45, defaultZ: -0.55, rotation: 0 },
  { id: "table", name: "Low table", category: "furniture", price: 70, detail: "A table with a warm bowl.", defaultX: -0.3, defaultZ: -0.3, rotation: 0 },
  { id: "gaming", name: "Gaming setup", category: "gaming", price: 180, detail: "A wide monitor, console and RGB tower.", defaultX: -1.35, defaultZ: -1.5, rotation: 0 },
  { id: "peripherals", name: "Peripherals", category: "peripherals", price: 60, detail: "Keyboard, mouse and a headset.", defaultX: -0.9, defaultZ: -0.9, rotation: 0 },
  { id: "petbed", name: "Pet bed", category: "pet", price: 80, detail: "A round bed with a small sleeping cat.", defaultX: 1.0, defaultZ: 0.1, rotation: 0 },
  { id: "crib", name: "Baby crib", category: "baby", price: 140, detail: "A small crib with a hanging mobile.", defaultX: -1.8, defaultZ: 0.1, rotation: 0 },
  { id: "plant", name: "Night plant", category: "decor", price: 30, detail: "A leafy plant in a dark pot.", defaultX: -2.0, defaultZ: -1.6, rotation: 0 },
  { id: "lamp", name: "Paper lamp", category: "decor", price: 25, detail: "A warm floor lamp.", defaultX: 0.8, defaultZ: -1.8, rotation: 0 },
  { id: "poster", name: "City poster", category: "decor", price: 20, detail: "A framed night-city poster.", defaultX: -1.6, defaultZ: -1.95, rotation: 0 },
  { id: "rug", name: "Soft rug", category: "decor", price: 40, detail: "A round rug for the centre of the room.", defaultX: 0, defaultZ: 0.1, rotation: 0 },
  { id: "arcade", name: "Arcade cabinet", category: "gaming", price: 200, detail: "A neon cabinet with a glowing screen.", defaultX: 1.9, defaultZ: -0.2, rotation: -0.35 },
];

export const DEFAULT_OWNED = ["sofa", "bed", "desk", "chair", "table", "plant", "lamp"];
// The original furnished room stays in place until the owner places an item
// from the shop. An empty saved layout means "use the fixed room".
export const DEFAULT_LAYOUT: RoomPlacement[] = [];

export function roomItem(id: string): RoomItem | null {
  return ROOM_ITEMS.find((item) => item.id === id) ?? null;
}
