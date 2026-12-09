import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const ROOT = process.cwd();
const DB_PATH = process.env.AFTERHOUR_DB ?? path.join(ROOT, "data", "afterhour.db");
const OUT = path.join(ROOT, "db", "catalogue.json");

if (!fs.existsSync(DB_PATH)) {
  console.error(`Missing ${DB_PATH}. Run "npm run seed" first.`);
  process.exit(1);
}

const db = new DatabaseSync(DB_PATH);
const anime = db.prepare("SELECT * FROM anime ORDER BY popularity DESC").all().map((row) => ({ ...row }));
const manga = db.prepare("SELECT * FROM manga ORDER BY popularity DESC").all().map((row) => ({ ...row }));
const wallpapers = db
  .prepare("SELECT * FROM wallpapers WHERE origin = 'miraveil-original' OR origin = 'upload' OR origin = 'lively-csv' ORDER BY created_at DESC")
  .all()
  .map((row) => ({ ...row }));
const meta = db
  .prepare("SELECT key, value FROM meta WHERE key IN ('catalogue', 'catalogue_source', 'wallpapers_rows')")
  .all()
  .map((row) => ({ ...row }));
db.close();

const payload = {
  exportedAt: new Date().toISOString(),
  source: "Miraveil local catalogue (AniList metadata + supplied wallpaper CSV + Miraveil originals)",
  counts: { anime: anime.length, manga: manga.length, wallpapers: wallpapers.length },
  meta,
  anime,
  manga,
  wallpapers,
};

fs.writeFileSync(OUT, JSON.stringify(payload));
const size = fs.statSync(OUT).size;
console.log(
  `Wrote ${OUT}: ${anime.length} anime, ${manga.length} manga, ${wallpapers.length} wallpapers, ${(size / 1024 / 1024).toFixed(2)} MB`,
);
