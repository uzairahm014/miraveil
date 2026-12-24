/** Shared (client-safe) list of the 16 Miraveil Apps built in the Labs. */
export const LAB_APPS = [
  {
    slug: "universe-explorer",
    name: "Universe Explorer",
    glyph: "✦",
    accent: "#8b5cf6",
    tagline: "Search real anime and map related titles into saved universe boards.",
  },
  {
    slug: "theory-lab",
    name: "Theory Lab",
    glyph: "✎",
    accent: "#f472b6",
    tagline: "Build fan theories with evidence, counter-points and a transparent evidence score.",
  },
  {
    slug: "creator-studio",
    name: "AI Creator Studio",
    glyph: "▶",
    accent: "#22d3ee",
    tagline: "Turn one idea into a structured story pitch, with optional AI expansion.",
  },
  {
    slug: "power-system-lab",
    name: "Power System Lab",
    glyph: "⚡",
    accent: "#fbbf24",
    tagline: "Design a power system and see its balance across six clear stats.",
  },
  {
    slug: "daily-briefing",
    name: "Daily Briefing",
    glyph: "☀",
    accent: "#34d399",
    tagline: "One page that gathers your real watchlist, progress, Worlds and update data.",
  },
  {
    slug: "watch-companion",
    name: "Watch Companion",
    glyph: "▶",
    accent: "#60a5fa",
    tagline: "Time your episode, keep timestamped notes and save watch sessions.",
  },
  {
    slug: "timeline-lore",
    name: "Timeline & Lore Engine",
    glyph: "⌛",
    accent: "#c084fc",
    tagline: "Order events, link lore entries and export your world bible.",
  },
  {
    slug: "challenge-arcade",
    name: "Challenge Arcade",
    glyph: "★",
    accent: "#fb7185",
    tagline: "Five-question quiz rounds built from real AniList titles.",
  },
  {
    slug: "debate-arena",
    name: "Debate Arena",
    glyph: "⚔",
    accent: "#f97316",
    tagline: "Run structured anime debates with rounds, arguments and an optional AI judge.",
  },
  {
    slug: "personality-lab",
    name: "Personality Lab",
    glyph: "◎",
    accent: "#e879f9",
    tagline: "A 12-question quiz that computes four axes and your watch archetype.",
  },
  {
    slug: "industry-insider",
    name: "Industry Insider",
    glyph: "▤",
    accent: "#38bdf8",
    tagline: "A live dashboard of real AniList trends, studios and genres, with explainers.",
  },
  {
    slug: "voice-experience",
    name: "Voice Experience",
    glyph: "♪",
    accent: "#a3e635",
    tagline: "Hear text spoken aloud with your browser's own voices; tune rate and pitch.",
  },
  {
    slug: "world-simulator",
    name: "World Simulator",
    glyph: "◈",
    accent: "#2dd4bf",
    tagline: "Run a seeded, deterministic day simulation for a Miraveil Worlds district.",
  },
  {
    slug: "image-understanding",
    name: "Image Understanding",
    glyph: "◉",
    accent: "#facc15",
    tagline: "Read the real pixels of an image on your device: palette, light and contrast.",
  },
  {
    slug: "collaboration-workspace",
    name: "Collaboration Workspace",
    glyph: "▦",
    accent: "#818cf8",
    tagline: "Shared boards with join codes, notes and tasks for two or more accounts.",
  },
  {
    slug: "learning-academy",
    name: "Learning Academy",
    glyph: "✚",
    accent: "#4ade80",
    tagline: "Short courses with lessons, quizzes, XP and saved progress.",
  },
] as const;

export type LabSlug = (typeof LAB_APPS)[number]["slug"];

export const LAB_SLUGS: LabSlug[] = LAB_APPS.map((app) => app.slug);

export function isLabSlug(value: unknown): value is LabSlug {
  return typeof value === "string" && (LAB_SLUGS as string[]).includes(value);
}

export function labApp(slug: string) {
  return LAB_APPS.find((app) => app.slug === slug) ?? null;
}

/** The four older intelligence apps that complete the 20-app set. */
export const EXISTING_APPS = [
  { href: "/intel", name: "Anime Intelligence", tagline: "Grounded analysis of anime with spoiler controls.", glyph: "◈" },
  { href: "/detective", name: "Anime Detective", tagline: "Find a title from clues you remember.", glyph: "⌕" },
  { href: "/scene", name: "Scene Explainer", tagline: "Break down one scene you describe.", glyph: "▷" },
  { href: "/psychology", name: "Character Psychology Lab", tagline: "Structured character files and what-if studies.", glyph: "♡" },
];

export const OTHER_TOOLS = [
  { href: "/ai", name: "AI Studio", note: "Chat, tasks, image studio and model connections." },
  { href: "/ai/companion", name: "AI Companion", note: "Your 3D companion, her room and routine." },
  { href: "/studio", name: "Creator Studio", note: "The creator hub for anime, manga and clips." },
  { href: "/studio/anime", name: "Anime Studio", note: "Generate an original anime episode." },
  { href: "/studio/manga", name: "Manga Studio", note: "Make and publish your own manga." },
  { href: "/editor", name: "Editor", note: "Multi-track video editor with private imports." },
  { href: "/worlds", name: "Miraveil Worlds", note: "Four 3D districts, Aetherveil and Kisetsu Ward." },
];
