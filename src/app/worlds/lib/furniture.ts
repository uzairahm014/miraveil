/**
 * Rooftop Loft furniture catalog. Pure data so the client panel, the scene
 * builder and the server save filter all read the same list.
 */
export type FurniturePlacement = { uid: string; itemId: string; slot: number; rot: number };

export type FurnitureDef = {
  id: string;
  name: string;
  note: string;
  color: string;
  kind: "seating" | "rug" | "light" | "table" | "shelf" | "plant" | "arcade" | "music" | "bed";
};

/** Fixed placement spots inside the loft (world x, z). Rotations turn the piece in 90° steps. */
export const FURNITURE_SLOTS: { x: number; z: number; label: string }[] = [
  { x: -5.6, z: -29.4, label: "Lounge corner" },
  { x: -2.0, z: -32.6, label: "Back wall left" },
  { x: 2.2, z: -32.6, label: "Back wall right" },
  { x: 6.0, z: -29.4, label: "Reading corner" },
  { x: -6.1, z: -21.4, label: "Left front" },
  { x: 6.1, z: -21.4, label: "Right front" },
  { x: -1.9, z: -24.2, label: "Centre left" },
  { x: 2.1, z: -24.2, label: "Centre right" },
];

export const FURNITURE_CATALOG: FurnitureDef[] = [
  { id: "sofa", name: "Cloud Sofa", note: "Deep midnight velvet couch with cushions", color: "#8b5cf6", kind: "seating" },
  { id: "rug", name: "Aurora Rug", note: "Glowing woven rug, flat on the floor", color: "#f472b6", kind: "rug" },
  { id: "lamp", name: "Paper Floor Lamp", note: "Warm standing light with a soft halo", color: "#fbbf24", kind: "light" },
  { id: "kotatsu", name: "Kotatsu Table", note: "Low table under a quilt", color: "#fb7185", kind: "table" },
  { id: "shelf", name: "Manga Shelf", note: "Tall shelf full of night-time reading", color: "#60a5fa", kind: "shelf" },
  { id: "plant", name: "Monstera Planter", note: "Big leafy corner plant in a clay pot", color: "#34d399", kind: "plant" },
  { id: "arcade", name: "Mini Arcade Cab", note: "Glowing cabinet with a live screen", color: "#22d3ee", kind: "arcade" },
  { id: "cat", name: "Cat Tree", note: "Scratch post and a sleepy perch", color: "#f59e0b", kind: "plant" },
  { id: "record", name: "Record Player", note: "Spins a slow lo-fi record on a stand", color: "#c084fc", kind: "music" },
  { id: "bed", name: "Day Bed", note: "Low bed with soft blankets and pillows", color: "#93c5fd", kind: "bed" },
  { id: "speaker", name: "Tall Speaker", note: "Floor speaker with pulsing cones", color: "#e879f9", kind: "music" },
  { id: "lantern", name: "Paper Lantern", note: "Warm lantern on a slim wooden stand", color: "#fde68a", kind: "light" },
];

export const FURNITURE_MAX = 24;

const ITEM_IDS = new Set(FURNITURE_CATALOG.map((item) => item.id));
const UID_RE = /^[a-zA-Z0-9_-]{1,40}$/;

export function furnitureById(id: string): FurnitureDef | undefined {
  return FURNITURE_CATALOG.find((item) => item.id === id);
}

/** Keep only valid pieces: known item, real slot, 0-3 rotation, one piece per slot. */
export function normalizeFurniture(raw: unknown): FurniturePlacement[] {
  if (!Array.isArray(raw)) return [];
  const out: FurniturePlacement[] = [];
  const uids = new Set<string>();
  const slots = new Set<number>();
  for (const entry of raw.slice(0, FURNITURE_MAX * 2)) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const itemId = typeof rec.itemId === "string" ? rec.itemId : "";
    const slot = Number(rec.slot);
    if (!ITEM_IDS.has(itemId)) continue;
    if (!Number.isInteger(slot) || slot < 0 || slot >= FURNITURE_SLOTS.length) continue;
    if (slots.has(slot)) continue;
    const rot = Number(rec.rot);
    let uid = typeof rec.uid === "string" && UID_RE.test(rec.uid) ? rec.uid : `f-${slot}-${itemId}`;
    if (uids.has(uid)) uid = `${uid}-${slot}`;
    uids.add(uid);
    slots.add(slot);
    out.push({ uid, itemId, slot, rot: Number.isInteger(rot) ? ((rot % 4) + 4) % 4 : 0 });
    if (out.length >= FURNITURE_MAX) break;
  }
  return out;
}
