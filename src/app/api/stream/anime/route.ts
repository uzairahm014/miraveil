import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

const AL_F = `id title{romaji english} coverImage{large extraLarge}
  bannerImage genres averageScore episodes status seasonYear season format
  description(asHtml:false) nextAiringEpisode{episode}
  relations{edges{relationType(version:2) node{
    id type format title{romaji english} coverImage{large} episodes status seasonYear
  }}}`;

const cache = new Map<number, { at: number; media: Record<string, unknown> }>();
const TTL = 30 * 60 * 1000;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ ok: false, error: "Use a valid anime id." }, { status: 400 });
  }
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < TTL) {
    return NextResponse.json(
      { ok: true, media: hit.media },
      { headers: { "cache-control": "public, s-maxage=1800, stale-while-revalidate=3600" } },
    );
  }
  try {
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "user-agent": UA,
      },
      body: JSON.stringify({
        query: `query($id:Int){Media(id:$id,type:ANIME){${AL_F}}}`,
        variables: { id },
      }),
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`AniList ${res.status}`);
    const json = (await res.json()) as { data?: { Media?: Record<string, unknown> }; errors?: { message?: string }[] };
    if (json.errors?.length || !json.data?.Media) throw new Error(json.errors?.[0]?.message || "Not found");
    cache.set(id, { at: Date.now(), media: json.data.Media });
    return NextResponse.json(
      { ok: true, media: json.data.Media },
      { headers: { "cache-control": "public, s-maxage=1800, stale-while-revalidate=3600" } },
    );
  } catch (error) {
    if (hit) {
      return NextResponse.json(
        { ok: true, media: hit.media, stale: true },
        { headers: { "cache-control": "no-store" } },
      );
    }
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "AniList unavailable" },
      { status: 502 },
    );
  }
}
