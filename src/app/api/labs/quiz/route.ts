import { AiError, jsonError } from "@/lib/ai";
import {
  anilist,
  hashSeed,
  makeRng,
  MEDIA_FIELDS,
  requireLabUser,
  shuffleWithRng,
  stripHtml,
  type AniListMediaLite,
} from "@/lib/labs-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export type QuizQuestion = {
  id: string;
  kind: "synopsis" | "year" | "genre";
  prompt: string;
  options: string[];
  answer: number;
  note: string;
};

type QuizMedia = AniListMediaLite & { episodes?: number | null; status?: string | null };
type Cache = { at: number; questions: QuizQuestion[] };
let cache: Cache | null = null;
const CACHE_MS = 10 * 60_000;

function titleOf(m: QuizMedia): string {
  return (m.title.english || m.title.romaji || "").trim();
}

function uniqueOptions(correct: string, pool: string[], rng: () => number): { options: string[]; answer: number } | null {
  const others: string[] = [];
  for (const item of shuffleWithRng(pool, rng)) {
    if (others.length >= 3) break;
    if (item && item !== correct && !others.includes(item)) others.push(item);
  }
  if (others.length < 3) return null;
  const options = shuffleWithRng([correct, ...others], rng);
  return { options, answer: options.indexOf(correct) };
}

function cleanSynopsis(description: string, media: QuizMedia): string {
  let text = stripHtml(description);
  const titles = [media.title.romaji, media.title.english, media.title.native].filter(
    (t): t is string => Boolean(t && t.trim().length >= 3),
  );
  for (const title of titles) {
    const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    text = text.replace(new RegExp(escaped, "gi"), "this story");
  }
  if (text.length > 320) {
    const cut = text.slice(0, 320);
    text = `${cut.slice(0, Math.max(0, cut.lastIndexOf(" ")))}…`;
  }
  return text;
}

async function buildQuestions(): Promise<QuizQuestion[]> {
  const data = await anilist<{ a: { media: QuizMedia[] }; b: { media: QuizMedia[] } }>(
    `query {
      a: Page(page: 1, perPage: 40) { media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA_FIELDS} } }
      b: Page(page: 2, perPage: 40) { media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA_FIELDS} } }
    }`,
  );
  const byId = new Map<number, QuizMedia>();
  for (const m of [...data.a.media, ...data.b.media]) {
    if (titleOf(m)) byId.set(m.id, m);
  }
  const pool = [...byId.values()];
  if (pool.length < 12) throw new AiError("AniList returned too few titles to build a quiz. Try again.", 502);

  const titles = pool.map(titleOf).filter(Boolean);
  const genres = [...new Set(pool.flatMap((m) => m.genres ?? []))].filter(Boolean);
  const years = [...new Set(pool.map((m) => m.seasonYear).filter((y): y is number => typeof y === "number" && y > 1950))];

  const bucket = Math.floor(Date.now() / CACHE_MS);
  const today = new Date().toISOString().slice(0, 10);
  const rng = makeRng(hashSeed(`${today}|${bucket}`) ^ 0x51ed270b);

  const kinds: QuizQuestion["kind"][] = ["synopsis", "year", "genre", "synopsis", "genre"];
  const used = new Set<number>();
  const questions: QuizQuestion[] = [];

  const candidates = shuffleWithRng(pool, rng);
  for (const kind of kinds) {
    let built: QuizQuestion | null = null;
    for (const m of candidates) {
      if (used.has(m.id)) continue;
      const title = titleOf(m);
      if (!title) continue;
      if (kind === "synopsis") {
        const description = stripHtml(m.description);
        if (description.length < 100) continue;
        const synopsis = cleanSynopsis(description, m);
        const choices = uniqueOptions(title, titles, rng);
        if (!choices) continue;
        built = {
          id: `q-${m.id}-syn`,
          kind,
          prompt: `Which anime has this synopsis?\n\n"${synopsis}"`,
          options: choices.options,
          answer: choices.answer,
          note: `AniList lists this synopsis for ${title}.`,
        };
      } else if (kind === "year") {
        if (typeof m.seasonYear !== "number") continue;
        const correctYear = String(m.seasonYear);
        const near = [m.seasonYear - 2, m.seasonYear - 1, m.seasonYear + 1, m.seasonYear + 2, m.seasonYear + 3, m.seasonYear - 3]
          .filter((y) => y > 1950)
          .map(String);
        const yearPool = [...new Set([...years.map(String), ...near])].filter((y) => y !== correctYear);
        const choices = uniqueOptions(correctYear, yearPool, rng);
        if (!choices) continue;
        built = {
          id: `q-${m.id}-year`,
          kind,
          prompt: `In which year did ${title} first air on AniList?`,
          options: choices.options.map((y) => `${y}`),
          answer: choices.answer,
          note: `AniList lists ${title} with season year ${m.seasonYear}.`,
        };
      } else {
        const list = (m.genres ?? []).filter(Boolean);
        if (!list.length) continue;
        const correctGenre = list[Math.floor(rng() * list.length)];
        const choices = uniqueOptions(correctGenre, genres, rng);
        if (!choices) continue;
        built = {
          id: `q-${m.id}-genre`,
          kind,
          prompt: `Which genre is listed for ${title} on AniList?`,
          options: choices.options,
          answer: choices.answer,
          note: `AniList lists these genres for ${title}: ${list.join(", ")}.`,
        };
      }
      if (built) {
        used.add(m.id);
        questions.push(built);
        break;
      }
    }
  }
  if (questions.length < 5) throw new AiError("Could not build five complete questions from AniList. Try again.", 502);
  return questions.slice(0, 5);
}

/** GET returns a five-question round built from real AniList titles (cached ~10 min). */
export async function GET() {
  try {
    await requireLabUser();
    if (!cache || Date.now() - cache.at > CACHE_MS) {
      cache = { at: Date.now(), questions: await buildQuestions() };
    }
    const today = new Date().toISOString().slice(0, 10);
    return Response.json({
      ok: true,
      source: "AniList popular anime",
      dailySeed: today,
      generatedAt: new Date(cache.at).toISOString(),
      questions: cache.questions,
    });
  } catch (error) {
    return jsonError(error);
  }
}
