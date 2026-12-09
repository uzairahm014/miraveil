import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const ROOT = process.cwd();
const SRC = path.join(ROOT, "data", "wallpapers-live.csv");
const DB_PATH = process.env.AFTERHOUR_DB ?? path.join(ROOT, "data", "afterhour.db");

if (!fs.existsSync(SRC)) {
  console.error(`Missing ${SRC}. Copy the supplied CSV there first.`);
  process.exit(1);
}

const text = fs.readFileSync(SRC, "utf8");
const lines = text.split(/\r?\n/).filter((line) => line.trim().startsWith("|"));

function cells(line) {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

const header = cells(lines[0]);
const positiveInt = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 10_000_000 ? Math.floor(n) : 0;
};
const rows = lines.slice(1).filter((line) => !/^\|\s*-+/.test(line.trim()));

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
db.exec(fs.readFileSync(path.join(ROOT, "db", "schema.sql"), "utf8"));

const insert = db.prepare(`
  INSERT INTO wallpapers (id, title, kind, category, style, orientation, anime, character, colours, effect, tags,
    thumb_url, video_url, source_url, external_url, asset_type, mature, featured, verified_media, downloads, likes,
    origin, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    title=excluded.title, thumb_url=excluded.thumb_url, video_url=excluded.video_url,
    source_url=excluded.source_url, verified_media=excluded.verified_media
`);

let inserted = 0;
const seen = new Set();
const categories = new Map();
let missingVideo = 0;
let missingThumb = 0;

for (const line of rows) {
  const c = cells(line);
  const record = Object.fromEntries(header.map((key, i) => [key, c[i] ?? ""]));
  if (!record.id || seen.has(record.id)) continue;
  seen.add(record.id);
  if (!record.videoUrl) missingVideo++;
  if (!record.thumbnailUrl) missingThumb++;
  categories.set(record.category || "Unsorted", (categories.get(record.category || "Unsorted") ?? 0) + 1);
  const parsed = record.createdAtISO ? new Date(record.createdAtISO) : null;
  const created = parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : new Date().toISOString();
  insert.run(
    record.id,
    record.title || "Untitled",
    (record.kind || "live").toLowerCase(),
    record.category || "Unsorted",
    record.style || "",
    record.orientation || "",
    record.themeAnime || "",
    record.themeCharacter || "",
    record.themeColors || "",
    record.themeEffect || "",
    record.tags || "",
    record.thumbnailUrl || null,
    record.videoUrl || null,
    record.sourceUrl || null,
    record.externalUrl || null,
    record.assetType || "video",
    record.mature === "True" ? 1 : 0,
    record.featured === "True" ? 1 : 0,
    record.verifiedMedia === "True" ? 1 : 0,
    positiveInt(record.downloads),
    positiveInt(record.likes),
    "lively-csv",
    created,
  );
  inserted++;
}

db.prepare("INSERT INTO meta (key, value) VALUES ('wallpapers_import', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(
  new Date().toISOString(),
);
db.prepare("INSERT INTO meta (key, value) VALUES ('wallpapers_rows', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(
  String(inserted),
);

console.log(`Parsed ${rows.length} data rows, imported ${inserted} unique live wallpapers.`);
console.log(`Rows without videoUrl: ${missingVideo}. Rows without thumbnail: ${missingThumb}.`);
console.log("Categories:", [...categories.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12));
