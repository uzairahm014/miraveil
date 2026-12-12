export const SCENE_THEMES = [
  { id: "petals", name: "Falling petals", blurb: "Pink petals drift across a dark sky.", accent: "#f9a8d4" },
  { id: "rain", name: "Rain on glass", blurb: "Drops run down a cold window pane.", accent: "#7dd3fc" },
  { id: "neon", name: "Neon city pan", blurb: "A skyline slides past in neon light.", accent: "#22d3ee" },
  { id: "clouds", name: "Drifting clouds", blurb: "Soft night clouds roll slowly by.", accent: "#a5b4fc" },
  { id: "fireflies", name: "Fireflies", blurb: "Warm sparks wander through the dark.", accent: "#fbbf24" },
  { id: "snow", name: "Snow", blurb: "Quiet snow falls without a sound.", accent: "#e2e8f0" },
] as const;

export type SceneId = (typeof SCENE_THEMES)[number]["id"];

export const SCENE_IDS: SceneId[] = SCENE_THEMES.map((theme) => theme.id);

export function isSceneId(value: unknown): value is SceneId {
  return typeof value === "string" && (SCENE_IDS as string[]).includes(value);
}
