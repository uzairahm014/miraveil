import fs from "node:fs";
import path from "node:path";

export type AniListCharacter = {
  id: number;
  name: string;
  image: string | null;
  role: string;
  voiceActor: string | null;
  voiceImage: string | null;
};

export type AniListRelated = {
  id: number;
  title: string;
  cover: string | null;
  format: string | null;
  relation: string;
  status: string | null;
};

export type AniListDetail = {
  id: number;
  title: string;
  banner: string | null;
  cover: string | null;
  description: string | null;
  genres: string[];
  studios: string[];
  characters: AniListCharacter[];
  related: AniListRelated[];
  recommendations: { id: number; title: string; cover: string | null; format: string | null }[];
  episodes: { title: string; thumbnail: string | null; url: string; site: string }[];
  externalLinks: { site: string; url: string; type: string | null }[];
  trailer: { id: string; site: string } | null;
  nextEpisode: { episode: number; airingAt: number } | null;
  siteUrl: string | null;
};

type GraphQLMedia = {
  id: number;
  title: { romaji: string; english: string | null };
  bannerImage: string | null;
  coverImage: { extraLarge: string | null } | null;
  description: string | null;
  genres: string[];
  studios: { nodes: { name: string }[] } | null;
  siteUrl: string | null;
  trailer: { id: string; site: string } | null;
  nextAiringEpisode: { episode: number; airingAt: number } | null;
  externalLinks: { site: string; url: string; type: string | null }[];
  streamingEpisodes: { title: string; thumbnail: string | null; url: string; site: string }[];
  characters: {
    edges: {
      role: string;
      node: { id: number; name: { full: string }; image: { large: string | null } | null };
      voiceActors: { name: { full: string }; image: { large: string | null } | null }[];
    }[];
  } | null;
  relations: {
    edges: {
      relationType: string | null;
      node: {
        id: number;
        type: string;
        title: { romaji: string; english: string | null };
        coverImage: { large: string | null } | null;
        format: string | null;
        status: string | null;
      };
    }[];
  } | null;
  recommendations: {
    nodes: { mediaRecommendation: { id: number; title: { romaji: string; english: string | null }; coverImage: { large: string | null } | null; format: string | null } | null }[];
  } | null;
};

const QUERY = `
query ($id: Int) {
  Media(id: $id, type: ANIME) {
    id
    title { romaji english }
    bannerImage
    coverImage { extraLarge }
    description(asHtml: false)
    genres
    studios(isMain: true) { nodes { name } }
    siteUrl
    trailer { id site }
    nextAiringEpisode { episode airingAt }
    externalLinks { site url type }
    streamingEpisodes { title thumbnail url site }
    characters(sort: [ROLE, RELEVANCE, ID], perPage: 14) {
      edges {
        role
        node { id name { full } image { large } }
        voiceActors(language: JAPANESE) { name { full } image { large } }
      }
    }
    relations {
      edges {
        relationType
        node { id type title { romaji english } coverImage { large } format status }
      }
    }
    recommendations(sort: RATING_DESC, perPage: 10) {
      nodes { mediaRecommendation { id title { romaji english } coverImage { large } format } }
    }
  }
}`;

const CACHE_DIR = path.join(process.cwd(), "data", "cache", "anilist");

function readCache(id: number): AniListDetail | null {
  try {
    const file = path.join(CACHE_DIR, `${id}.json`);
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, "utf8")) as AniListDetail;
  } catch {
    return null;
  }
}

function writeCache(id: number, detail: AniListDetail) {
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(path.join(CACHE_DIR, `${id}.json`), JSON.stringify(detail));
  } catch {
    /* cache is optional */
  }
}

function mapMedia(media: GraphQLMedia): AniListDetail {
  return {
    id: media.id,
    title: media.title.english || media.title.romaji,
    banner: media.bannerImage,
    cover: media.coverImage?.extraLarge ?? null,
    description: (media.description ?? "").replace(/<[^>]+>/g, "").trim(),
    genres: media.genres ?? [],
    studios: media.studios?.nodes?.map((node) => node.name) ?? [],
    characters:
      media.characters?.edges
        .filter((edge) => edge.node)
        .map((edge) => ({
          id: edge.node.id,
          name: edge.node.name.full,
          image: edge.node.image?.large ?? null,
          role: edge.role,
          voiceActor: edge.voiceActors?.[0]?.name?.full ?? null,
          voiceImage: edge.voiceActors?.[0]?.image?.large ?? null,
        })) ?? [],
    related:
      media.relations?.edges
        .filter((edge) => edge.node.type === "ANIME")
        .map((edge) => ({
          id: edge.node.id,
          title: edge.node.title.english || edge.node.title.romaji,
          cover: edge.node.coverImage?.large ?? null,
          format: edge.node.format,
          relation: edge.relationType ?? "RELATED",
          status: edge.node.status,
        })) ?? [],
    recommendations:
      media.recommendations?.nodes
        .map((node) => node.mediaRecommendation)
        .filter((node): node is NonNullable<typeof node> => Boolean(node))
        .map((node) => ({
          id: node.id,
          title: node.title.english || node.title.romaji,
          cover: node.coverImage?.large ?? null,
          format: node.format,
        })) ?? [],
    episodes: media.streamingEpisodes ?? [],
    externalLinks: media.externalLinks ?? [],
    trailer: media.trailer,
    nextEpisode: media.nextAiringEpisode,
    siteUrl: media.siteUrl,
  };
}

export async function fetchAniListDetail(id: number): Promise<{ detail: AniListDetail | null; stale: boolean }> {
  try {
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ query: QUERY, variables: { id } }),
      next: { revalidate: 3600 },
    });
    if (!res.ok) throw new Error(`AniList ${res.status}`);
    const json = (await res.json()) as { data?: { Media?: GraphQLMedia }; errors?: unknown };
    if (!json.data?.Media) throw new Error("No media in response");
    const detail = mapMedia(json.data.Media);
    writeCache(id, detail);
    return { detail, stale: false };
  } catch {
    const cached = readCache(id);
    return { detail: cached, stale: Boolean(cached) };
  }
}
