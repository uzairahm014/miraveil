/**
 * Miraveil Anime Studio orchestrator.
 *
 * One request takes a short idea, expands it into a shot list, paints every
 * shot with the free image service and stores the finished episode plan. The
 * browser turns that plan into an animated motion-comic video and exports it.
 */

import { all, get, run, uid } from "./db";
import { AiError, ImageLimitError, checkPromptSafety, generateImage, saveGenerated } from "./ai";
import { renderSceneArt } from "./anime-scene-art";

export type AnimeCharacter = { name: string; role: string; look: string };

export type AnimeScene = {
  index: number;
  title: string;
  shot: string;
  narration: string;
  dialogue: { speaker: string; line: string } | null;
  imagePrompt: string;
  imageUrl: string;
  duration: number;
};

export type AnimeFormat = "wide" | "portrait";
export type AnimeTrackId = "arcade-ghosts" | "velvet-static" | "neon-rain" | "last-train-home" | "2am-skyline";

export type AnimeProject = {
  id: string;
  title: string;
  logline: string;
  idea: string;
  style: string;
  styleLabel: string;
  characters: AnimeCharacter[];
  scenes: AnimeScene[];
  sceneSeconds: number;
  /** "ai" = painted by the image service, "illustrated" = local fallback art. */
  artMode: "ai" | "illustrated";
  /** Newer projects store the frame shape and chosen music track. */
  format?: AnimeFormat;
  track?: AnimeTrackId;
  createdAt: string;
};

export const ANIME_FORMATS = {
  wide: {
    label: "Widescreen 16:9",
    width: 1280,
    height: 720,
    frame:
      "16:9 widescreen cinematic frame, wide horizon and full background detail",
  },
  portrait: {
    label: "Vertical 9:16",
    width: 720,
    height: 1280,
    frame:
      "9:16 vertical portrait frame for a short-form video, tall composition, character centred with open space above and below",
  },
} as const;

export const ANIME_TRACKS = {
  "arcade-ghosts": { label: "Arcade Ghosts" },
  "velvet-static": { label: "Velvet Static" },
  "neon-rain": { label: "Neon Rain" },
  "last-train-home": { label: "Last Train Home" },
  "2am-skyline": { label: "2AM Skyline" },
} as const;

export const ANIME_STYLES = {
  shonen: {
    label: "Shonen action",
    prompt:
      "high-energy shonen anime key frame, bold dynamic composition, crisp cel shading, speed lines, saturated sky, heroic poses, studio-quality finish",
    track: "arcade-ghosts",
  },
  shojo: {
    label: "Shojo romance",
    prompt:
      "delicate shojo anime illustration, soft pastel palette, sparkling light, flower petals, expressive eyes, flowing hair, detailed background",
    track: "velvet-static",
  },
  cyberpunk: {
    label: "Cyberpunk",
    prompt:
      "cinematic cyberpunk anime key frame, neon rain, holographic signs, moody teal and magenta light, dense futuristic city detail, film grain",
    track: "neon-rain",
  },
  fantasy: {
    label: "Dark fantasy",
    prompt:
      "epic fantasy anime key visual, painterly clouds, ancient ruins, glowing magic particles, golden rim light, sweeping landscape, treasure-quality detail",
    track: "last-train-home",
  },
  slice: {
    label: "Slice of life",
    prompt:
      "warm slice-of-life anime scene, golden hour light, cosy lived-in detail, gentle expressions, hand-painted background, soft film look",
    track: "2am-skyline",
  },
  mecha: {
    label: "Mecha sci-fi",
    prompt:
      "cinematic mecha anime key frame, towering machine detail, hangar lights, lens flare, dramatic perspective, metallic surfaces, crisp line art",
    track: "arcade-ghosts",
  },
  thriller: {
    label: "Supernatural thriller",
    prompt:
      "moody supernatural thriller anime key frame, deep indigo shadows, eerie teal and crimson light, unsettling quiet detail, rain-slick streets, high contrast cinematic finish",
    track: "neon-rain",
  },
  sports: {
    label: "Sports spirit",
    prompt:
      "bright sports anime key frame, dynamic action pose, sunlit court or track, motion streaks, team colours, energetic sky, crisp cel shading, uplifting finish",
    track: "arcade-ghosts",
  },
} as const;

export type AnimeStyleId = keyof typeof ANIME_STYLES;

export const FREE_EPISODES_PER_DAY = 4;
export const MIN_SCENES = 3;
export const MAX_SCENES = 6;
export const MIN_SECONDS = 4;
export const MAX_SECONDS = 8;

declare global {
  // eslint-disable-next-line no-var
  var __miraveilStudioReady: Promise<void> | undefined;
}

async function ensureStudioTables() {
  if (!globalThis.__miraveilStudioReady) {
    globalThis.__miraveilStudioReady = (async () => {
      await run(
        "CREATE TABLE IF NOT EXISTS anime_projects (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, idea TEXT NOT NULL, style TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL)",
      );
    })().catch((error) => {
      globalThis.__miraveilStudioReady = undefined;
      throw error;
    });
  }
  await globalThis.__miraveilStudioReady;
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function pick<T>(list: readonly T[], seed: number): T {
  return list[seed % list.length];
}

const HERO_NAMES = ["Akira", "Hina", "Ren", "Yuki", "Kaito", "Mio", "Sora", "Emi"];
const ALLY_NAMES = ["Nori", "Kaede", "Toma", "Rika", "Jin", "Ayaka", "Haru", "Rei"];

const LOOKS: Record<AnimeStyleId, { hero: string; ally: string; place: string }> = {
  shonen: {
    hero: "a determined teen with wind-swept dark hair, bright eyes and a crimson scarf",
    ally: "a calm rival with silver hair, a cropped jacket and a confident smirk",
    place: "a harbour town under a huge summer sky",
  },
  shojo: {
    hero: "a gentle girl with long chestnut hair, a school ribbon and warm amber eyes",
    ally: "a quiet friend with soft black hair, a cream cardigan and a kind smile",
    place: "a cherry-lined school rooftop at sunset",
  },
  cyberpunk: {
    hero: "a streetwise runner with neon-streaked hair, a techwear jacket and a glowing earpiece",
    ally: "a hacker with a silver bob, a holographic visor and a long dark coat",
    place: "a rain-soaked megacity of neon signs and elevated trains",
  },
  fantasy: {
    hero: "a young traveller with braided hair, a weathered cloak and a lantern-lit sword",
    ally: "a mysterious mage with white hair, an embroidered robe and glowing runes",
    place: "a floating island above a sea of clouds",
  },
  slice: {
    hero: "a cheerful student with shoulder-length hair and an oversized hoodie",
    ally: "a warm neighbour with short hair, a café apron and a tray of drinks",
    place: "a sleepy seaside café on a quiet morning",
  },
  mecha: {
    hero: "a young pilot with short dark hair, a fitted flight suit and a determined stare",
    ally: "a chief mechanic with a ponytail, a grease-stained jacket and a wrench",
    place: "a giant orbital hangar full of towering machines",
  },
  thriller: {
    hero: "a sharp-eyed student with dark tied-back hair, a long charcoal coat and a pocket lantern",
    ally: "an enigmatic informant with pale hair, round glasses and a worn notebook",
    place: "a fog-bound old town of narrow alleys and flickering lamps",
  },
  sports: {
    hero: "an energetic athlete with spiky hair, a team jersey and taped wrists",
    ally: "a steady captain with a short ponytail, a warm-up jacket and a whistle",
    place: "a sunlit school court beside a cheering crowd",
  },
};

const BEATS = [
  {
    key: "open",
    title: "A quiet beginning",
    shot: "wide establishing shot at dawn",
    visual: "wide establishing view of the setting, tiny details, calm atmosphere",
    narration: (ideaShort: string) => `It starts quietly: ${ideaShort}`,
    dialogue: (hero: string) => ({ speaker: hero, line: "Today feels different. I just know it." }),
  },
  {
    key: "spark",
    title: "The spark",
    shot: "medium shot, sudden movement",
    visual: "sudden burst of light and motion, character turning in surprise",
    narration: () => "One small moment tips the whole day sideways.",
    dialogue: (_hero: string, ally: string) => ({ speaker: ally, line: "You felt that too? Then we have to move." }),
  },
  {
    key: "rise",
    title: "Into the storm",
    shot: "dynamic tracking shot, tilted angle",
    visual: "fast chase through the setting, dramatic perspective, swirling motion",
    narration: () => "The easy path closes behind them. Only forward is left.",
    dialogue: (hero: string) => ({ speaker: hero, line: "Stay close. We finish this together." }),
  },
  {
    key: "turn",
    title: "The turning point",
    shot: "dramatic close-up, strong rim light",
    visual: "emotional close-up of the hero, luminous background, decisive expression",
    narration: () => "Everything they learned clicks into place.",
    dialogue: (_hero: string, ally: string) => ({ speaker: ally, line: "This is the part nobody else would try." }),
  },
  {
    key: "climax",
    title: "Final stand",
    shot: "low-angle hero shot, huge scale",
    visual: "climactic clash, radiant energy, sweeping cinematic scale, hero in the foreground",
    narration: () => "For one bright second, the whole world holds its breath.",
    dialogue: (hero: string) => ({ speaker: hero, line: "This is our answer!" }),
  },
  {
    key: "after",
    title: "Afterglow",
    shot: "soft golden-hour wide shot",
    visual: "calm aftermath at golden hour, warm glow, quiet smiles, peaceful setting",
    narration: () => "When the dust settles, the day feels a little bigger than before.",
    dialogue: (_hero: string, ally: string) => ({ speaker: ally, line: "Same time tomorrow?" }),
  },
] as const;

const BEAT_SETS: Record<number, number[]> = {
  3: [0, 3, 5],
  4: [0, 1, 3, 5],
  5: [0, 1, 2, 3, 5],
  6: [0, 1, 2, 3, 4, 5],
};

const TITLE_A: Record<AnimeStyleId, string[]> = {
  shonen: ["Crimson", "Rising", "Blazing", "Iron", "Skybound"],
  shojo: ["Paper", "Velvet", "Cherry", "Starlit", "Gentle"],
  cyberpunk: ["Neon", "Chrome", "Midnight", "Zero", "Ghost"],
  fantasy: ["Eternal", "Rune", "Crystal", "Hollow", "Sunken"],
  slice: ["Warm", "Sunday", "Little", "Summer", "Honey"],
  mecha: ["Titan", "Orbit", "Steel", "Aegis", "Starfall"],
  thriller: ["Midnight", "Hollow", "Silent", "Pale", "Veiled"],
  sports: ["Rising", "Final", "Bright", "Golden", "Overtime"],
};

const TITLE_B: Record<AnimeStyleId, string[]> = {
  shonen: ["Vow", "Horizon", "Requiem", "Spark", "Promise"],
  shojo: ["Letters", "Bloom", "Heartbeat", "Ribbon", "Constellation"],
  cyberpunk: ["Circuit", "Rain", "Protocol", "Eclipse", "Signal"],
  fantasy: ["Voyage", "Garden", "Oath", "Lantern", "Crown"],
  slice: ["Afternoon", "Recipe", "Postcard", "Window", "Melody"],
  mecha: ["Requiem", "Breaker", "Dawn", "Protocol", "Vanguard"],
  thriller: ["Signal", "Witness", "Door", "Tide", "Nocturne"],
  sports: ["Set", "Sprint", "Comeback", "Match", "Victory"],
};

function cleanIdea(value: string): string {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function composeStory(
  ideaInput: string,
  styleId: AnimeStyleId,
  sceneCount: number,
  formatId: AnimeFormat,
  sceneSeconds: number,
): Omit<AnimeProject, "id" | "createdAt" | "artMode" | "track"> {
  const style = ANIME_STYLES[styleId];
  const format = ANIME_FORMATS[formatId];
  const idea = cleanIdea(ideaInput);
  const seed = hashString(`${idea}|${styleId}|${sceneCount}|${formatId}|${sceneSeconds}`);
  const heroName = pick(HERO_NAMES, seed);
  const allyName = pick(ALLY_NAMES, Math.floor(seed / 7) + 3);
  const looks = LOOKS[styleId];
  const characters: AnimeCharacter[] = [
    { name: heroName, role: "Hero", look: looks.hero },
    { name: allyName, role: "Ally", look: looks.ally },
  ];
  const title = `${pick(TITLE_A[styleId], seed)} ${pick(TITLE_B[styleId], Math.floor(seed / 13) + 2)}`;
  const ideaShort = idea.length > 150 ? `${idea.slice(0, 147).trim()}...` : idea;
  const logline = `When a quiet day is turned upside down, ${heroName} and ${allyName} must see it through in a ${style.label.toLowerCase()} story shaped by one idea: ${ideaShort}`;
  const beats = BEAT_SETS[sceneCount] ?? BEAT_SETS[4];
  const scenes: AnimeScene[] = beats.map((beatIndex, i) => {
    const beat = BEATS[beatIndex];
    const dialogue = beat.dialogue(heroName, allyName);
    const imagePrompt = [
      "Masterpiece anime key visual,",
      style.prompt + ".",
      `Scene: ${beat.visual}, set in ${looks.place}.`,
      `Inspired by: ${ideaShort}.`,
      `Characters: ${heroName}, ${looks.hero}; ${allyName}, ${looks.ally}.`,
      `Camera: ${beat.shot}. ${format.frame}, cinematic lighting, intricate hand-painted detail, no text, no letters, no watermark, no logo.`,
    ]
      .join(" ")
      .slice(0, 900);
    return {
      index: i + 1,
      title: beat.title,
      shot: beat.shot,
      narration: beat.narration(ideaShort),
      dialogue,
      imagePrompt,
      imageUrl: "",
      duration: sceneSeconds,
    };
  });
  return {
    title,
    logline,
    idea,
    style: styleId,
    styleLabel: style.label,
    characters,
    scenes,
    sceneSeconds,
    format: formatId,
  };
}

async function runPool<T>(items: T[], concurrency: number, worker: (item: T, index: number) => Promise<void>) {
  let next = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      await worker(items[index], index);
    }
  });
  await Promise.all(runners);
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Paint scenes one at a time, following the free image service limit of one
 * image every 45 seconds. When the service is busy or a scene cannot be
 * painted in time, every scene switches to our own illustrated art so the
 * episode still finishes with a consistent look and costs nothing.
 */
async function paintScenes(
  story: Omit<AnimeProject, "id" | "createdAt" | "artMode" | "track">,
  styleId: AnimeStyleId,
  idea: string,
  formatId: AnimeFormat = "wide",
): Promise<{ urls: string[]; mode: "ai" | "illustrated" }> {
  const sceneCount = story.scenes.length;
  const size = ANIME_FORMATS[formatId];
  // Test and quick-draw switch: skip the remote image service on purpose.
  const forceIllustrated =
    process.env.ANIME_STUDIO_ILLUSTRATED === "1" || process.env.ANIME_STUDIO_ILLUSTRATED === "true";
  const budget = Math.min(280_000, 24_000 + sceneCount * 47_000);
  const deadline = Date.now() + budget;
  let nextAllowedAt = 0;
  const urls: string[] = [];
  try {
    if (forceIllustrated) throw new Error("Illustrated art requested by configuration.");
    for (const scene of story.scenes) {
      const pacingWait = nextAllowedAt - Date.now();
      if (pacingWait > 0) {
        if (Date.now() + pacingWait + 10_000 > deadline) {
          throw new Error("Not enough request time left to paint the next scene.");
        }
        await sleep(pacingWait);
      }
      let painted = false;
      let transient = 0;
      while (!painted) {
        if (Date.now() > deadline - 4_000) throw new Error("The image service ran out of time.");
        const requestAt = Date.now();
        try {
          const seed = hashString(`${idea}|${styleId}|${scene.index}|${scene.imagePrompt}`);
          const { buffer, contentType } = await generateImage(scene.imagePrompt, size.width, size.height, seed);
          urls.push(await saveGenerated(buffer, contentType));
          nextAllowedAt = requestAt + 46_500;
          painted = true;
        } catch (error) {
          if (error instanceof ImageLimitError) {
            const waitMs = Math.min(65_000, Math.max(4_000, (error.retryAfter + 1) * 1000));
            if (Date.now() + waitMs + 12_000 > deadline) throw error;
            await sleep(waitMs);
            nextAllowedAt = 0;
            continue;
          }
          transient += 1;
          if (transient >= 2 || Date.now() + 4_000 > deadline) throw error;
          await sleep(1_500 * transient);
          nextAllowedAt = Date.now();
        }
      }
    }
    return { urls, mode: "ai" };
  } catch (error) {
    console.warn(
      "[anime-studio] AI scene painting unavailable, using local illustrated scenes:",
      error instanceof Error ? error.message : error,
    );
    const fallback: string[] = [];
    for (const scene of story.scenes) {
      const svg = renderSceneArt({
        styleId,
        prompt: scene.imagePrompt,
        idea,
        index: scene.index,
        total: sceneCount,
        format: formatId,
      });
      fallback.push(await saveGenerated(Buffer.from(svg, "utf8"), "image/svg+xml"));
    }
    return { urls: fallback, mode: "illustrated" };
  }
}

export async function countEpisodesToday(userId: string): Promise<number> {
  await ensureStudioTables();
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const row = await get<{ count: number }>(
    "SELECT COUNT(*) AS count FROM anime_projects WHERE user_id = ? AND created_at >= ?",
    userId,
    start.toISOString(),
  );
  return Number(row?.count ?? 0);
}

export async function createAnimeEpisode(
  userId: string,
  input: { idea: string; style: string; scenes: number; format?: string; seconds?: number; track?: string },
): Promise<AnimeProject> {
  await ensureStudioTables();
  const idea = cleanIdea(String(input.idea ?? "")).slice(0, 600);
  if (idea.length < 20) throw new AiError("Describe your idea in at least 20 characters.", 400);
  if (!Object.prototype.hasOwnProperty.call(ANIME_STYLES, input.style)) {
    throw new AiError("Pick one of the listed art styles.", 400);
  }
  if (input.format !== undefined && !Object.prototype.hasOwnProperty.call(ANIME_FORMATS, input.format)) {
    throw new AiError("Pick widescreen or vertical format.", 400);
  }
  const formatId: AnimeFormat = input.format === "portrait" ? "portrait" : "wide";
  const styleId = input.style as AnimeStyleId;
  const sceneCount = Math.max(MIN_SCENES, Math.min(MAX_SCENES, Math.floor(Number(input.scenes) || 4)));
  const sceneSeconds = Math.max(
    MIN_SECONDS,
    Math.min(MAX_SECONDS, Math.round(Number(input.seconds) || 6)),
  );
  let track: AnimeTrackId = ANIME_STYLES[styleId].track as AnimeTrackId;
  if (input.track !== undefined && input.track !== "") {
    if (!Object.prototype.hasOwnProperty.call(ANIME_TRACKS, input.track)) {
      throw new AiError("Pick one of the available music tracks.", 400);
    }
    track = input.track as AnimeTrackId;
  }
  const safety = checkPromptSafety(idea);
  if (!safety.ok) throw new AiError(safety.reason, 422);

  const usedToday = await countEpisodesToday(userId);
  if (usedToday >= FREE_EPISODES_PER_DAY) {
    throw new AiError(
      `You have used all ${FREE_EPISODES_PER_DAY} free episodes for today. The count resets at 00:00 UTC.`,
      429,
    );
  }

  const story = composeStory(idea, styleId, sceneCount, formatId, sceneSeconds);
  const painted = await paintScenes(story, styleId, idea, formatId);
  story.scenes = story.scenes.map((scene, index) => ({ ...scene, imageUrl: painted.urls[index] }));

  const id = uid("ani_");
  const createdAt = new Date().toISOString();
  const project: AnimeProject = { id, createdAt, artMode: painted.mode, track, ...story };
  await run(
    "INSERT INTO anime_projects (id, user_id, title, idea, style, payload, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    id,
    userId,
    project.title,
    project.idea,
    project.style,
    JSON.stringify(project),
    createdAt,
  );
  return project;
}

function rowToProject(row: { payload: string }): AnimeProject | null {
  try {
    const parsed = JSON.parse(row.payload) as AnimeProject;
    if (!parsed || !Array.isArray(parsed.scenes)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function listAnimeProjects(userId: string, limit = 12): Promise<AnimeProject[]> {
  await ensureStudioTables();
  const rows = await all<{ payload: string }>(
    "SELECT payload FROM anime_projects WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
    userId,
    limit,
  );
  return rows.map(rowToProject).filter((project): project is AnimeProject => Boolean(project));
}

/**
 * Save storyboard edits made in the browser. Only the text fields and the
 * music track can change; generated images, art mode and ownership stay fixed.
 */
export async function updateAnimeEpisode(
  userId: string,
  input: {
    id: string;
    title?: unknown;
    logline?: unknown;
    track?: unknown;
    scenes?: unknown;
  },
): Promise<AnimeProject> {
  await ensureStudioTables();
  const row = await get<{ payload: string }>(
    "SELECT payload FROM anime_projects WHERE id = ? AND user_id = ?",
    input.id,
    userId,
  );
  if (!row) throw new AiError("That episode was not found.", 404);
  const project = rowToProject(row);
  if (!project) throw new AiError("That episode could not be read.", 500);

  const clip = (value: unknown, max: number): string | null => {
    if (typeof value !== "string") return null;
    const clean = cleanIdea(value).slice(0, max);
    return clean.length ? clean : null;
  };

  if (input.title !== undefined) {
    const title = clip(input.title, 80);
    if (!title) throw new AiError("Give the episode a title.", 400);
    project.title = title;
  }
  if (input.logline !== undefined) {
    const logline = clip(input.logline, 260);
    if (!logline) throw new AiError("Keep a short logline for the episode.", 400);
    project.logline = logline;
  }
  if (input.track !== undefined && input.track !== "") {
    if (typeof input.track !== "string" || !Object.prototype.hasOwnProperty.call(ANIME_TRACKS, input.track)) {
      throw new AiError("Pick one of the available music tracks.", 400);
    }
    project.track = input.track as AnimeTrackId;
  }
  if (Array.isArray(input.scenes)) {
    // A project has at most 6 scenes; cap the loop so a huge array cannot cost work.
    for (const patch of input.scenes.slice(0, 24)) {
      if (!patch || typeof patch !== "object") continue;
      const edit = patch as {
        index?: unknown;
        title?: unknown;
        narration?: unknown;
        dialogue?: unknown;
      };
      const scene = project.scenes.find((item) => item.index === Number(edit.index));
      if (!scene) continue;
      const title = clip(edit.title, 60);
      if (title) scene.title = title;
      if (edit.narration !== undefined) {
        scene.narration = typeof edit.narration === "string" ? cleanIdea(edit.narration).slice(0, 320) : "";
      }
      if (edit.dialogue === null) {
        scene.dialogue = null;
      } else if (edit.dialogue && typeof edit.dialogue === "object") {
        const raw = edit.dialogue as { speaker?: unknown; line?: unknown };
        const speaker = clip(raw.speaker, 30) ?? scene.dialogue?.speaker ?? project.characters[0]?.name ?? "Hero";
        const line = clip(raw.line, 200);
        scene.dialogue = line ? { speaker, line } : null;
      }
    }
  }

  await run(
    "UPDATE anime_projects SET title = ?, payload = ? WHERE id = ? AND user_id = ?",
    project.title,
    JSON.stringify(project),
    project.id,
    userId,
  );
  return project;
}
