import { all, get, run, uid } from "./db";
import { fetchAniListDetail, type AniListDetail } from "./anilist";
import {
  AiError,
  completeChat,
  resolveActiveConnection,
  type ResolvedConnection,
} from "./ai";

/* ------------------------------------------------------------------ */
/* model routing                                                       */
/* ------------------------------------------------------------------ */

/**
 * The anime intelligence apps use the user's own connected model when there is
 * one. Otherwise they use Miraveil's shared free text endpoint so the apps
 * still work for a signed-in user who has not connected a provider yet.
 */
export type IntelModel = { connection: ResolvedConnection; builtin: boolean; label: string };

export async function resolveIntelModel(userId: string): Promise<IntelModel> {
  const own = await resolveActiveConnection(userId);
  if (own) return { connection: own, builtin: false, label: own.label };
  const baseUrl = (process.env.MIRAVEIL_BUILTIN_AI_BASE_URL ?? "https://text.pollinations.ai/openai")
    .trim()
    .replace(/\/$/, "");
  const model = (process.env.MIRAVEIL_BUILTIN_AI_MODEL ?? "openai").trim();
  const apiKey = process.env.MIRAVEIL_BUILTIN_AI_KEY?.trim() || null;
  return {
    connection: {
      id: "builtin",
      label: "Miraveil free model",
      kind: "cloud",
      baseUrl,
      model,
      hasKey: Boolean(apiKey),
      createdAt: "",
      apiKey,
    },
    builtin: true,
    label: "Miraveil free model",
  };
}

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

/* ------------------------------------------------------------------ */
/* usage limits                                                        */
/* ------------------------------------------------------------------ */

export const APP_DAILY_LIMITS: Record<string, number> = {
  intelligence: 40,
  detective: 30,
  scene: 30,
  psychology: 25,
};

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function getUsage(userId: string, app: string) {
  const limit = APP_DAILY_LIMITS[app] ?? 20;
  const row = await get<{ count: number }>(
    "SELECT count FROM app_usage WHERE user_id = ? AND app = ? AND day = ?",
    userId,
    app,
    today(),
  );
  const used = Number(row?.count ?? 0);
  return { used, limit, remaining: Math.max(0, limit - used) };
}

export async function assertUsageAvailable(userId: string, app: string) {
  const usage = await getUsage(userId, app);
  if (usage.remaining <= 0) {
    throw new AiError(`Daily limit reached for this app (${usage.limit} runs a day). Try again tomorrow.`, 429);
  }
  return usage;
}

export async function bumpUsage(userId: string, app: string) {
  const now = new Date().toISOString();
  await run(
    `INSERT INTO app_usage (user_id, app, day, count, updated_at) VALUES (?, ?, ?, 1, ?)
     ON CONFLICT (user_id, app, day) DO UPDATE SET count = app_usage.count + 1, updated_at = excluded.updated_at`,
    userId,
    app,
    today(),
    now,
  );
}

/* ------------------------------------------------------------------ */
/* saved history                                                       */
/* ------------------------------------------------------------------ */

export type HistoryItem = {
  id: string;
  app: string;
  kind: string;
  title: string;
  subtitle: string;
  payload: unknown;
  createdAt: string;
  updatedAt: string;
};

type HistoryRow = {
  id: string;
  app: string;
  kind: string;
  title: string;
  subtitle: string;
  payload: string;
  created_at: string;
  updated_at: string;
};

function rowToHistory(row: HistoryRow): HistoryItem {
  let payload: unknown = null;
  try {
    payload = JSON.parse(row.payload);
  } catch {
    payload = null;
  }
  return {
    id: row.id,
    app: row.app,
    kind: row.kind,
    title: row.title,
    subtitle: row.subtitle,
    payload,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listHistory(userId: string, app: string, limit = 40): Promise<HistoryItem[]> {
  const rows = await all<HistoryRow>(
    "SELECT * FROM app_history WHERE user_id = ? AND app = ? ORDER BY updated_at DESC LIMIT ?",
    userId,
    app,
    Math.max(1, Math.min(100, limit)),
  );
  return rows.map(rowToHistory);
}

export async function saveHistory(
  userId: string,
  app: string,
  input: { kind?: string; title: string; subtitle?: string; payload: unknown; id?: string },
): Promise<HistoryItem> {
  const now = new Date().toISOString();
  const payload = JSON.stringify(input.payload ?? null);
  if (input.id) {
    const existing = await get<HistoryRow>(
      "SELECT * FROM app_history WHERE id = ? AND user_id = ? AND app = ?",
      input.id,
      userId,
      app,
    );
    if (existing) {
      await run(
        "UPDATE app_history SET kind = ?, title = ?, subtitle = ?, payload = ?, updated_at = ? WHERE id = ? AND user_id = ?",
        input.kind ?? existing.kind,
        input.title.slice(0, 200),
        (input.subtitle ?? "").slice(0, 240),
        payload,
        now,
        input.id,
        userId,
      );
      return {
        ...rowToHistory(existing),
        kind: input.kind ?? existing.kind,
        title: input.title.slice(0, 200),
        subtitle: (input.subtitle ?? "").slice(0, 240),
        payload: input.payload,
        updatedAt: now,
      };
    }
  }
  const id = uid("hist_");
  await run(
    `INSERT INTO app_history (id, user_id, app, kind, title, subtitle, payload, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    userId,
    app,
    (input.kind ?? "result").slice(0, 40),
    input.title.slice(0, 200),
    (input.subtitle ?? "").slice(0, 240),
    payload,
    now,
    now,
  );
  return {
    id,
    app,
    kind: (input.kind ?? "result").slice(0, 40),
    title: input.title.slice(0, 200),
    subtitle: (input.subtitle ?? "").slice(0, 240),
    payload: input.payload,
    createdAt: now,
    updatedAt: now,
  };
}


export async function updateHistoryPayload(
  userId: string,
  app: string,
  id: string,
  payload: unknown,
): Promise<boolean> {
  const res = await run(
    "UPDATE app_history SET payload = ?, updated_at = ? WHERE id = ? AND user_id = ? AND app = ?",
    JSON.stringify(payload ?? null),
    new Date().toISOString(),
    id,
    userId,
    app,
  );
  return res.changes > 0;
}

export async function deleteHistory(userId: string, app: string, id: string): Promise<boolean> {
  const res = await run(
    "DELETE FROM app_history WHERE id = ? AND user_id = ? AND app = ?",
    id,
    userId,
    app,
  );
  return res.changes > 0;
}

/* ------------------------------------------------------------------ */
/* AniList grounding data                                              */
/* ------------------------------------------------------------------ */

export type AnimeSearchResult = {
  id: number;
  title: string;
  titleEnglish: string | null;
  cover: string | null;
  format: string | null;
  year: number | null;
  episodes: number | null;
  genres: string[];
};

type SearchResponse = {
  data?: {
    Page?: {
      media?: {
        id: number;
        title: { romaji: string | null; english: string | null };
        coverImage: { large: string | null } | null;
        format: string | null;
        seasonYear: number | null;
        episodes: number | null;
        genres: string[] | null;
      }[];
    };
  };
  errors?: { message?: string }[];
};

export async function searchAnimeTitles(query: string, perPage = 6): Promise<AnimeSearchResult[]> {
  const search = query.trim().slice(0, 100);
  if (!search) return [];
  let res: Response;
  try {
    res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        query: `query ($search: String, $perPage: Int) {
          Page(page: 1, perPage: $perPage) {
            media(search: $search, type: ANIME, sort: SEARCH_MATCH) {
              id
              title { romaji english }
              coverImage { large }
              format
              seasonYear
              episodes
              genres
            }
          }
        }`,
        variables: { search, perPage: Math.max(1, Math.min(12, perPage)) },
      }),
      signal: AbortSignal.timeout(12_000),
      cache: "no-store",
    });
  } catch {
    throw new AiError("AniList could not be reached. Check the connection and try again.", 502);
  }
  if (!res.ok) throw new AiError(`AniList refused the search (${res.status}).`, 502);
  const json = (await res.json()) as SearchResponse;
  const media = json.data?.Page?.media ?? [];
  return media.map((item) => ({
    id: item.id,
    title: item.title.romaji || item.title.english || `Anime ${item.id}`,
    titleEnglish: item.title.english,
    cover: item.coverImage?.large ?? null,
    format: item.format,
    year: item.seasonYear,
    episodes: item.episodes,
    genres: item.genres ?? [],
  }));
}

/* ------------------------------------------------------------------ */
/* spoiler protection                                                  */
/* ------------------------------------------------------------------ */

export const SPOILER_LEVELS = ["none", "episode", "full", "manga"] as const;
export type SpoilerLevel = (typeof SPOILER_LEVELS)[number];

export function isSpoilerLevel(value: unknown): value is SpoilerLevel {
  return typeof value === "string" && (SPOILER_LEVELS as readonly string[]).includes(value);
}

export type SpoilerProgress = {
  level: SpoilerLevel;
  /** Episode the user has finished (or is currently on for "episode" level). */
  currentEpisode: number;
  season: number | null;
  mangaChapter: number | null;
};

export type Grounding = {
  anime: {
    id: number;
    title: string;
    titleEnglish: string | null;
    year: number | null;
    format: string | null;
    episodes: number | null;
    status: string | null;
    studios: string[];
    genres: string[];
  } | null;
  allowedThroughEpisode: number | null;
  withheldCount: number;
  redactedTitles: string[];
  context: string;
};

/**
 * Builds the retrieval context for a question. Episode titles after the
 * allowed episode are dropped from the context before it is sent to the model,
 * and are kept as blocked phrases for the response filter.
 */
export function buildGrounding(
  detail: AniListDetail | null,
  progress: SpoilerProgress,
): { grounding: Grounding; blockedTitles: string[] } {
  const level = progress.level;
  const allowed =
    level === "full" || level === "manga"
      ? null
      : level === "episode"
        ? Math.max(0, Math.floor(progress.currentEpisode) || 0)
        : 0;

  if (!detail) {
    return {
      grounding: {
        anime: null,
        allowedThroughEpisode: allowed,
        withheldCount: 0,
        redactedTitles: [],
        context: "No AniList record was matched for this title. Answer from general knowledge only and say when you are unsure.",
      },
      blockedTitles: [],
    };
  }

  const lines: string[] = [];
  lines.push(`Title: ${detail.title}${detail.titleEnglish ? ` (English: ${detail.titleEnglish})` : ""}`);
  lines.push(`Year: ${detail.year ?? "unknown"} · Format: ${detail.format ?? "unknown"} · Episodes: ${detail.episodeCount ?? "unknown"} · Status: ${detail.status ?? "unknown"}`);
  if (detail.studios.length) lines.push(`Studios: ${detail.studios.join(", ")}`);
  if (detail.genres.length) lines.push(`Genres: ${detail.genres.join(", ")}`);
  if (detail.description) {
    lines.push(`AniList synopsis (premise level, may hint at early events): ${detail.description.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 900)}`);
  }
  if (detail.characters.length) {
    const cast = detail.characters.slice(0, 14).map((c) => `${c.name} (${c.role.toLowerCase()})`);
    lines.push(`Main characters listed by AniList: ${cast.join(", ")}`);
  }
  if (detail.related.length) {
    const rel = detail.related.slice(0, 10).map((r) => `${r.title} [${r.relation}, ${r.format ?? "?"}]`);
    lines.push(`Related entries: ${rel.join("; ")}`);
  }

  const episodeTitles = Array.isArray(detail.episodes) ? detail.episodes.map((e) => String(e.title ?? "").trim()) : [];
  const blockedTitles: string[] = [];
  if (episodeTitles.length) {
    if (allowed === null) {
      lines.push(`Episode titles: ${episodeTitles.map((t, i) => `${i + 1}. ${t}`).join(" | ")}`);
    } else if (allowed > 0) {
      const visible = episodeTitles.slice(0, allowed).map((t, i) => `${i + 1}. ${t}`);
      if (visible.length) lines.push(`Episode titles up to episode ${allowed} only: ${visible.join(" | ")}`);
      episodeTitles.slice(allowed).forEach((t) => {
        if (t.length >= 5) blockedTitles.push(t);
      });
    } else {
      episodeTitles.forEach((t) => {
        if (t.length >= 5) blockedTitles.push(t);
      });
    }
  }

  lines.push(
    `Spoiler boundary: ${
      allowed === null
        ? level === "manga"
          ? "full series and manga discussion allowed"
          : "full series discussion allowed"
        : allowed === 0
          ? "NO spoilers — do not reveal any plot events beyond the basic premise"
          : `the user has only seen up to episode ${allowed}; do not reveal anything that happens after episode ${allowed}`
    }.`,
  );

  const withheldCount = allowed === null ? 0 : Math.max(0, (detail.episodeCount ?? episodeTitles.length) - allowed);

  return {
    grounding: {
      anime: {
        id: detail.id,
        title: detail.title,
        titleEnglish: detail.titleEnglish,
        year: detail.year,
        format: detail.format,
        episodes: detail.episodeCount,
        status: detail.status,
        studios: detail.studios,
        genres: detail.genres,
      },
      allowedThroughEpisode: allowed,
      withheldCount,
      redactedTitles: [],
      context: lines.join("\n"),
    },
    blockedTitles,
  };
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Removes later-episode titles that leak past the spoiler boundary. */
export function enforceSpoilerFilter(
  text: string,
  blockedTitles: string[],
  grounding: Grounding,
): { text: string; redactions: number } {
  let next = text;
  let redactions = 0;
  for (const title of blockedTitles) {
    const clean = title.trim();
    if (clean.length < 5) continue;
    const re = new RegExp(escapeRegExp(clean), "gi");
    next = next.replace(re, () => {
      redactions += 1;
      return "[later-episode detail hidden by the spoiler guard]";
    });
  }
  const redacted = blockedTitles.filter((t) => text.toLowerCase().includes(t.toLowerCase()));
  grounding.redactedTitles = redacted;
  return { text: next, redactions };
}

/* ------------------------------------------------------------------ */
/* intelligence prompts                                                */
/* ------------------------------------------------------------------ */

export const ANALYSIS_MODES = [
  { id: "overview", label: "Story analysis", hint: "Plot, arcs, themes and what makes the story work" },
  { id: "character", label: "Character analysis", hint: "Motivations, development, relationships and decisions" },
  { id: "timeline", label: "Timeline analysis", hint: "Event order, flashbacks, time jumps and parallel events" },
  { id: "powers", label: "Power system analysis", hint: "Abilities, rules, limits, counters and progression" },
  { id: "worldbuilding", label: "Worldbuilding", hint: "Setting, factions, history and rules of the world" },
  { id: "symbolism", label: "Symbolism & hidden details", hint: "Imagery, foreshadowing, references and Easter eggs" },
  { id: "theories", label: "Theories", hint: "Reasoned fan theories, clearly separated from canon" },
  { id: "endings", label: "Endings & confusion", hint: "Explain a confusing ending or twist step by step" },
  { id: "adaptation", label: "Manga vs anime", hint: "Adaptation changes and cut content" },
] as const;

export type AnalysisMode = (typeof ANALYSIS_MODES)[number]["id"];

export function isAnalysisMode(value: unknown): value is AnalysisMode {
  return typeof value === "string" && ANALYSIS_MODES.some((m) => m.id === value);
}

const MODE_INSTRUCTIONS: Record<AnalysisMode, string> = {
  overview:
    "Cover premise, main conflict, major story arcs, themes and narrative structure. Note strengths and any common criticisms.",
  character:
    "Cover motivations, fears, strengths, weaknesses, relationships, key decisions and how the character changes. Name specific episodes only when canon and within the spoiler boundary.",
  timeline:
    "Lay out events in chronological order, mark flashbacks and time jumps, and flag where the order is disputed or unclear.",
  powers:
    "Explain the energy or ability system, its rules and limits, key techniques, counters and how characters grow stronger. Separate stated canon rules from fan interpretation.",
  worldbuilding:
    "Explain the setting, factions, history, cultures and rules of the world, and how they shape the story.",
  symbolism:
    "Identify visual and narrative symbolism, foreshadowing, references and Easter eggs. Label each as confirmed canon, reasonable interpretation or fan theory.",
  theories:
    "Present each theory with supporting evidence, contradicting evidence and a confidence level. Make clear that everything here is fan theory, not official canon.",
  endings:
    "Explain the ending or twist step by step, what is confirmed, what is open to interpretation, and common fan readings. Do not invent facts.",
  adaptation:
    "Compare the source manga with the anime: what was cut, reordered or expanded. State clearly when you are unsure which version a detail comes from.",
};

export function intelligenceSystemPrompt(
  grounding: Grounding,
  mode: AnalysisMode,
  progress: SpoilerProgress,
): string {
  const boundary =
    progress.level === "full" || progress.level === "manga"
      ? "Full-series discussion is enabled for this session."
      : progress.level === "episode"
        ? `HARD SPOILER RULE: the user is on episode ${progress.currentEpisode}. Never mention, hint at or describe events, characters' fates, twists or episode titles after episode ${progress.currentEpisode}. If the user asks about anything later, reply that it is past their progress and ask them to update it.`
        : "HARD SPOILER RULE: no-spoiler mode. Never reveal plot events beyond the basic premise, twists, character deaths or later episode titles. If the user asks about them, refuse politely and ask them to raise their spoiler setting.";

  return [
    "You are Miraveil Anime Intelligence, an expert anime and manga analyst.",
    boundary,
    "Never invent anime facts. If you are unsure, say so plainly. Never invent episode numbers, quotes or staff.",
    "Clearly label claims as Confirmed canon, Interpretation, or Fan theory where relevant.",
    "Use Markdown. Start with a short 1-2 sentence answer, then use ## headings. Be specific and useful, not padded.",
    "Do not produce a generic essay. Answer the user's actual question.",
    `Analysis mode: ${mode}. ${MODE_INSTRUCTIONS[mode]}`,
    "",
    "GROUNDED DATA (the only title facts you should treat as verified):",
    grounding.context,
  ].join("\n");
}

export async function runIntelligence(options: {
  model: ResolvedConnection;
  system: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
}): Promise<string> {
  return completeChat(options.model, [{ role: "system", content: options.system }, ...options.messages], {
    temperature: options.temperature ?? 0.6,
    maxTokens: options.maxTokens ?? 1800,
    timeoutMs: 100_000,
  });
}

/* ------------------------------------------------------------------ */
/* detective helpers                                                   */
/* ------------------------------------------------------------------ */

export function clueKeywords(clues: string): string[] {
  const stop = new Set([
    "the","and","with","that","this","from","have","were","they","them","then","when","where","which","there","their",
    "anime","character","someone","something","remember","scene","episode","fight","fought","about","after","before",
    "like","very","really","into","over","under","while","could","would","should","watch","watched","series","show",
    "main","girl","boy","guy","man","woman","white","black","blue","red","purple","hair","haired","was","has","had",
  ]);
  const words = clues
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stop.has(w));
  const counts = new Map<string, number>();
  for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .map(([w]) => w)
    .slice(0, 10);
}

export function parseJsonLoose<T>(text: string): T | null {
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fenced ? fenced[1] : text;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

export async function animeDetailFor(id: number) {
  try {
    const result = await fetchAniListDetail(id);
    return result.detail;
  } catch {
    return null;
  }
}
