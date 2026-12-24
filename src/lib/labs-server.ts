import { getSessionUser } from "./auth";
import { AiError } from "./ai";

/** Shared server helpers for the Miraveil Apps (Labs) routes. */

export async function requireLabUser() {
  const user = await getSessionUser();
  if (!user) throw new AiError("Sign in to use Miraveil Apps.", 401);
  return user;
}

export const ANILIST_ENDPOINT = "https://graphql.anilist.co";

type AniListResponse<T> = { data?: T; errors?: { message?: string }[] };

/** One POST to AniList with a timeout and a clear error message. */
export async function anilist<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(12_000),
      cache: "no-store",
    });
  } catch {
    throw new AiError("AniList could not be reached. Check the connection and try again.", 502);
  }
  if (!res.ok) {
    throw new AiError(`AniList refused the request (${res.status}). Try again shortly.`, res.status === 429 ? 429 : 502);
  }
  let json: AniListResponse<T>;
  try {
    json = (await res.json()) as AniListResponse<T>;
  } catch {
    throw new AiError("AniList returned a response that could not be read.", 502);
  }
  if (json.errors?.length || !json.data) {
    const message = json.errors?.[0]?.message || "AniList returned no data.";
    throw new AiError(`AniList error: ${message}`, 502);
  }
  return json.data;
}

export function stripHtml(input: string | null | undefined): string {
  return String(input ?? "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/\s+/g, " ")
    .trim();
}

/** Small deterministic PRNG (mulberry32). */
export function makeRng(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export type AniListMediaLite = {
  id: number;
  title: { romaji: string | null; english: string | null; native?: string | null };
  coverImage?: { large: string | null } | null;
  description?: string | null;
  seasonYear?: number | null;
  format?: string | null;
  genres?: string[] | null;
  averageScore?: number | null;
  popularity?: number | null;
  studios?: { nodes?: { name: string }[] } | null;
};

export const MEDIA_FIELDS = `
  id
  title { romaji english native }
  coverImage { large }
  description(asHtml: false)
  seasonYear
  format
  genres
  averageScore
  popularity
  episodes
  status
  studios(isMain: true) { nodes { name } }
`;
