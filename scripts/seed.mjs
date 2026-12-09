import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const DB_PATH = path.join(ROOT, "data", "afterhour.db");
fs.mkdirSync(path.join(ROOT, "data"), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
db.exec(fs.readFileSync(path.join(ROOT, "db", "schema.sql"), "utf8"));

const ENDPOINT = "https://graphql.anilist.co";

const clean = (html = "") =>
  html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&mdash;/g, "—")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

async function gql(query, variables = {}) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ query, variables }),
    });
    if (res.status === 429) {
      const wait = 3000 * attempt;
      console.log(`  rate limited, waiting ${wait}ms`);
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    if (!res.ok) throw new Error(`AniList ${res.status}`);
    const json = await res.json();
    if (json.errors) throw new Error(JSON.stringify(json.errors));
    return json.data;
  }
  throw new Error("AniList rate limit not recovered");
}

const ANIME_FIELDS = `
  id
  title { romaji english native }
  description(asHtml: false)
  coverImage { extraLarge large color }
  bannerImage
  genres
  averageScore
  popularity
  season
  seasonYear
  status
  format
  episodes
  duration
  studios(isMain: true) { nodes { name } }
  siteUrl
  streamingEpisodes { title thumbnail url site }
`;

const MANGA_FIELDS = `
  id
  title { romaji english native }
  description(asHtml: false)
  coverImage { extraLarge large color }
  bannerImage
  genres
  averageScore
  popularity
  chapters
  volumes
  status
  format
  startDate { year }
  siteUrl
`;

async function main() {
  const force = process.argv.includes("--force");
  const count = db.prepare("SELECT COUNT(*) AS c FROM anime").get().c;
  if (count > 0 && !force) {
    console.log(`Seed skipped: ${count} anime already in the database. Use --force to refresh.`);
    return;
  }

  console.log("Fetching anime catalogue from AniList...");
  const anime = new Map();
  for (const sort of ["TRENDING_DESC", "POPULARITY_DESC", "START_DATE_DESC"]) {
    const data = await gql(
      `query($sort: [MediaSort]) { Page(page: 1, perPage: 50) { media(type: ANIME, sort: $sort, isAdult: false) { ${ANIME_FIELDS} } } }`,
      { sort: [sort] },
    );
    for (const m of data.Page.media) anime.set(m.id, m);
    console.log(`  ${sort}: ${data.Page.media.length} (total ${anime.size})`);
    await new Promise((r) => setTimeout(r, 900));
  }

  console.log("Fetching manga catalogue from AniList...");
  const manga = new Map();
  for (const sort of ["TRENDING_DESC", "POPULARITY_DESC"]) {
    const data = await gql(
      `query($sort: [MediaSort]) { Page(page: 1, perPage: 50) { media(type: MANGA, sort: $sort, isAdult: false) { ${MANGA_FIELDS} } } }`,
      { sort: [sort] },
    );
    for (const m of data.Page.media) manga.set(m.id, m);
    console.log(`  ${sort}: ${data.Page.media.length} (total ${manga.size})`);
    await new Promise((r) => setTimeout(r, 900));
  }

  const upsertAnime = db.prepare(`
    INSERT INTO anime (id, title, title_english, title_native, description, cover, banner, colour, genres, score,
      popularity, season, year, status, format, episodes, duration, studio, site_url, streaming)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title=excluded.title, title_english=excluded.title_english, title_native=excluded.title_native,
      description=excluded.description, cover=excluded.cover, banner=excluded.banner, colour=excluded.colour,
      genres=excluded.genres, score=excluded.score, popularity=excluded.popularity, season=excluded.season,
      year=excluded.year, status=excluded.status, format=excluded.format, episodes=excluded.episodes,
      duration=excluded.duration, studio=excluded.studio, site_url=excluded.site_url, streaming=excluded.streaming
  `);

  for (const m of anime.values()) {
    upsertAnime.run(
      m.id,
      m.title.romaji,
      m.title.english,
      m.title.native,
      clean(m.description ?? ""),
      m.coverImage?.extraLarge ?? null,
      m.bannerImage ?? null,
      m.coverImage?.color ?? null,
      JSON.stringify(m.genres ?? []),
      m.averageScore ?? null,
      m.popularity ?? null,
      m.season ?? null,
      m.seasonYear ?? null,
      m.status ?? null,
      m.format ?? null,
      m.episodes ?? null,
      m.duration ?? null,
      m.studios?.nodes?.[0]?.name ?? null,
      m.siteUrl ?? null,
      JSON.stringify(m.streamingEpisodes ?? []),
    );
  }

  const upsertManga = db.prepare(`
    INSERT INTO manga (id, title, title_english, description, cover, banner, colour, genres, score, popularity,
      chapters, volumes, status, format, year, site_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title=excluded.title, title_english=excluded.title_english, description=excluded.description,
      cover=excluded.cover, banner=excluded.banner, colour=excluded.colour, genres=excluded.genres,
      score=excluded.score, popularity=excluded.popularity, chapters=excluded.chapters, volumes=excluded.volumes,
      status=excluded.status, format=excluded.format, year=excluded.year, site_url=excluded.site_url
  `);

  for (const m of manga.values()) {
    upsertManga.run(
      m.id,
      m.title.romaji,
      m.title.english,
      clean(m.description ?? ""),
      m.coverImage?.extraLarge ?? null,
      m.bannerImage ?? null,
      m.coverImage?.color ?? null,
      JSON.stringify(m.genres ?? []),
      m.averageScore ?? null,
      m.popularity ?? null,
      m.chapters ?? null,
      m.volumes ?? null,
      m.status ?? null,
      m.format ?? null,
      m.startDate?.year ?? null,
      m.siteUrl ?? null,
    );
  }

  const now = new Date().toISOString();
  db.prepare("INSERT INTO meta (key, value) VALUES ('catalogue', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(now);
  db.prepare("INSERT INTO meta (key, value) VALUES ('catalogue_source', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run("AniList GraphQL (https://anilist.co)");

  console.log(`Seeded ${anime.size} anime and ${manga.size} manga at ${now}.`);
}

main().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});
