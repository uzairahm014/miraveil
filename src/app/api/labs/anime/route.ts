import { AiError, jsonError } from "@/lib/ai";
import { animeDetailFor, searchAnimeTitles } from "@/lib/intel";
import { anilist, MEDIA_FIELDS, requireLabUser, type AniListMediaLite } from "@/lib/labs-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function mediaLite(m: AniListMediaLite) {
  return {
    id: m.id,
    title: m.title.english || m.title.romaji || `Anime ${m.id}`,
    romaji: m.title.romaji,
    cover: m.coverImage?.large ?? null,
    year: m.seasonYear ?? null,
    format: m.format ?? null,
    genres: m.genres ?? [],
    score: m.averageScore ?? null,
    popularity: m.popularity ?? null,
    studio: m.studios?.nodes?.[0]?.name ?? null,
  };
}

/**
 * GET ?q= search · ?id= detail · ?related=<id> builds a real universe board
 * (AniList relations + popular titles that share the same genres).
 */
export async function GET(request: Request) {
  try {
    await requireLabUser();
    const url = new URL(request.url);

    const idParam = url.searchParams.get("id");
    if (idParam) {
      const id = Number(idParam);
      if (!Number.isInteger(id) || id <= 0) throw new AiError("Bad anime id.", 400);
      const detail = await animeDetailFor(id);
      if (!detail) throw new AiError("AniList has no details for that title.", 404);
      return Response.json({
        ok: true,
        source: "AniList",
        detail: {
          id: detail.id,
          title: detail.title,
          romaji: detail.titleRomaji,
          english: detail.titleEnglish,
          cover: detail.cover,
          banner: detail.banner,
          description: detail.description,
          genres: detail.genres,
          score: detail.score,
          popularity: detail.popularity,
          year: detail.year,
          season: detail.season,
          status: detail.status,
          format: detail.format,
          episodes: detail.episodeCount,
          duration: detail.duration,
          studios: detail.studios,
        },
        relations: detail.related.map((rel) => ({
          id: rel.id,
          title: rel.title,
          cover: rel.cover,
          format: rel.format,
          relation: rel.relation,
          status: rel.status,
        })),
        recommendations: detail.recommendations.slice(0, 6),
      });
    }

    const relatedParam = url.searchParams.get("related");
    if (relatedParam) {
      const id = Number(relatedParam);
      if (!Number.isInteger(id) || id <= 0) throw new AiError("Bad anime id.", 400);
      const detail = await animeDetailFor(id);
      if (!detail) throw new AiError("AniList has no details for that title.", 404);
      const genres = detail.genres.slice(0, 2);
      let similar: ReturnType<typeof mediaLite>[] = [];
      if (genres.length) {
        const data = await anilist<{ Page: { media: AniListMediaLite[] } }>(
          `query ($genres: [String], $exclude: Int) {
            Page(page: 1, perPage: 12) {
              media(type: ANIME, genre_in: $genres, id_not: $exclude, sort: POPULARITY_DESC, isAdult: false) {
                ${MEDIA_FIELDS}
              }
            }
          }`,
          { genres, exclude: id },
        );
        similar = data.Page.media.map(mediaLite);
      }
      return Response.json({
        ok: true,
        source: "AniList",
        basis: { id: detail.id, title: detail.title, genres, studio: detail.studios[0] ?? null, year: detail.year },
        relations: detail.related.map((rel) => ({
          id: rel.id,
          title: rel.title,
          cover: rel.cover,
          format: rel.format,
          relation: rel.relation,
          status: rel.status,
        })),
        similar,
        recommendations: detail.recommendations.slice(0, 6),
      });
    }

    const q = (url.searchParams.get("q") ?? "").trim();
    if (q.length < 2) throw new AiError("Type at least 2 characters to search.", 400);
    const results = await searchAnimeTitles(q, 10);
    return Response.json({ ok: true, source: "AniList", results });
  } catch (error) {
    return jsonError(error);
  }
}
