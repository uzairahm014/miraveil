import { jsonError } from "@/lib/ai";
import { anilist, MEDIA_FIELDS, requireLabUser, type AniListMediaLite } from "@/lib/labs-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type IndustryMedia = AniListMediaLite & { episodes?: number | null; status?: string | null };
type Cache = { at: number; payload: Record<string, unknown> };
let cache: Cache | null = null;
const CACHE_MS = 15 * 60_000;

function lite(m: IndustryMedia) {
  return {
    id: m.id,
    title: m.title.english || m.title.romaji || `Anime ${m.id}`,
    romaji: m.title.romaji ?? null,
    cover: m.coverImage?.large ?? null,
    year: m.seasonYear ?? null,
    format: m.format ?? null,
    status: m.status ?? null,
    episodes: m.episodes ?? null,
    genres: m.genres ?? [],
    score: m.averageScore ?? null,
    popularity: m.popularity ?? null,
    studio: m.studios?.nodes?.[0]?.name ?? null,
  };
}

/** GET returns real AniList trend data for the Industry Insider dashboard (cached 15 min). */
export async function GET() {
  try {
    await requireLabUser();
    if (cache && Date.now() - cache.at < CACHE_MS) {
      return Response.json({ ok: true, ...cache.payload, cached: true });
    }
    const data = await anilist<{
      trending: { media: IndustryMedia[] };
      popular: { media: IndustryMedia[] };
      upcoming: { media: IndustryMedia[] };
      top: { media: IndustryMedia[] };
    }>(`query {
      trending: Page(page: 1, perPage: 12) { media(type: ANIME, sort: TRENDING_DESC, isAdult: false) { ${MEDIA_FIELDS} } }
      popular: Page(page: 1, perPage: 30) { media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA_FIELDS} } }
      upcoming: Page(page: 1, perPage: 10) { media(type: ANIME, sort: POPULARITY_DESC, status: NOT_YET_RELEASED, isAdult: false) { ${MEDIA_FIELDS} } }
      top: Page(page: 1, perPage: 30) { media(type: ANIME, sort: SCORE_DESC, isAdult: false) { ${MEDIA_FIELDS} } }
    }`);

    const popular = data.popular.media.map(lite);
    const trending = data.trending.media.map(lite);
    const topRated = data.top.media.map(lite);
    const upcoming = data.upcoming.media.map(lite);

    // Studios: count main studios across a deduplicated sample of popular + top rated + trending.
    const seen = new Map<number, ReturnType<typeof lite>>();
    for (const item of [...popular, ...topRated, ...trending]) seen.set(item.id, item);
    const sample = [...seen.values()];
    const studioMap = new Map<string, { name: string; titles: number; avgScore: number; scoreSum: number; scored: number }>();
    const genreMap = new Map<string, number>();
    for (const item of popular) {
      for (const genre of item.genres) genreMap.set(genre, (genreMap.get(genre) ?? 0) + 1);
    }
    for (const item of sample) {
      if (!item.studio) continue;
      const entry = studioMap.get(item.studio) ?? { name: item.studio, titles: 0, avgScore: 0, scoreSum: 0, scored: 0 };
      entry.titles += 1;
      if (typeof item.score === "number") {
        entry.scoreSum += item.score;
        entry.scored += 1;
      }
      studioMap.set(item.studio, entry);
    }
    const studios = [...studioMap.values()]
      .map((s) => ({ name: s.name, titles: s.titles, avgScore: s.scored ? Math.round(s.scoreSum / s.scored) : null }))
      .sort((a, b) => b.titles - a.titles || (b.avgScore ?? 0) - (a.avgScore ?? 0))
      .slice(0, 8);
    const genres = [...genreMap.entries()]
      .map(([name, count]) => ({ name, count, share: popular.length ? Math.round((count / popular.length) * 100) : 0 }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const payload = {
      source: "AniList GraphQL",
      fetchedAt: new Date().toISOString(),
      sampleSize: sample.length,
      trending,
      popular: popular.slice(0, 15),
      topRated: topRated.slice(0, 15),
      upcoming,
      studios,
      genres,
    };
    cache = { at: Date.now(), payload };
    return Response.json({ ok: true, ...payload, cached: false });
  } catch (error) {
    return jsonError(error);
  }
}
