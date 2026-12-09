import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const ROOT = process.cwd();
const db = new DatabaseSync(path.join(ROOT, "data", "afterhour.db"));
db.exec("PRAGMA journal_mode = WAL;");
db.exec(fs.readFileSync(path.join(ROOT, "db", "schema.sql"), "utf8"));

const items = [
  {
    id: "mv-static-silver-rooftop",
    title: "Silver Rooftop",
    orientation: "Landscape",
    thumb: "/wallpapers/static/silver-rooftop.jpg",
    tags: "anime; original; city; rain; night; rooftop",
    colours: "#8b5cf6; #22d3ee; #05050a",
    featured: 1,
  },
  {
    id: "mv-static-neon-street",
    title: "Miraveil Street",
    orientation: "Landscape",
    thumb: "/wallpapers/static/neon-street.jpg",
    tags: "anime; original; city; neon; rain; landscape",
    colours: "#4f7cff; #e879f9; #05050a",
    featured: 1,
  },
  {
    id: "mv-static-pink-headphones",
    title: "Headphones After Dark",
    orientation: "Portrait",
    thumb: "/wallpapers/static/pink-headphones.jpg",
    tags: "anime; original; character; portrait; mobile",
    colours: "#f9a8d4; #c4b5fd; #0b060b",
    featured: 0,
  },
  {
    id: "mv-static-night-platform",
    title: "Last Platform",
    orientation: "Portrait",
    thumb: "/wallpapers/static/night-platform.jpg",
    tags: "anime; original; train; night; mobile; landscape",
    colours: "#22d3ee; #818cf8; #02070a",
    featured: 0,
  },
];

const insert = db.prepare(`
  INSERT INTO wallpapers (id, title, kind, category, style, orientation, anime, character, colours, effect, tags,
    thumb_url, video_url, source_url, external_url, asset_type, mature, featured, verified_media, downloads, likes,
    origin, created_at)
  VALUES (?, ?, 'static', 'Miraveil Originals', 'HD', ?, 'Miraveil Originals', '', ?, '', ?, ?, NULL, NULL, NULL, 'image',
    0, ?, 1, 0, 0, 'miraveil-original', ?)
  ON CONFLICT(id) DO UPDATE SET title=excluded.title, thumb_url=excluded.thumb_url, tags=excluded.tags,
    colours=excluded.colours, featured=excluded.featured
`);

for (const item of items) {
  insert.run(
    item.id,
    item.title,
    item.orientation,
    item.colours,
    item.tags,
    item.thumb,
    item.featured,
    new Date().toISOString(),
  );
  console.log(`Imported ${item.title}`);
}

const count = db.prepare("SELECT COUNT(*) AS c FROM wallpapers WHERE kind = 'static'").get().c;
console.log(`Static rows now: ${count}`);
