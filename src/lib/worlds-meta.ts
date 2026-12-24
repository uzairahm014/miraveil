/** World ids and map bounds shared by the client (defs.ts) and the server routes. */
export const WORLD_IDS = ["neon-downtown", "sakura-district", "rooftop-loft", "aetherveil"] as const;
export type WorldId = (typeof WORLD_IDS)[number];

/** Play area per district, so a crafted save cannot park the runner outside the map. */
export const WORLD_BOUNDS: Record<WorldId, { xMax: number; zMin: number; zMax: number }> = {
  "neon-downtown": { xMax: 11.4, zMin: -102, zMax: 102 },
  "sakura-district": { xMax: 10.6, zMin: -58, zMax: 66 },
  "rooftop-loft": { xMax: 11.2, zMin: -37.2, zMax: 39.2 },
  aetherveil: { xMax: 9.2, zMin: -86, zMax: 90 },
};

export function isWorldId(value: unknown): value is WorldId {
  return typeof value === "string" && (WORLD_IDS as readonly string[]).includes(value);
}
