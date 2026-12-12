import fs from "node:fs";
import { Client } from "pg";
if (!process.env.DATABASE_URL && fs.existsSync(".env.local")) process.loadEnvFile(".env.local");
const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: /neon\.tech|supabase|sslmode=require/.test(process.env.DATABASE_URL ?? "") ? { rejectUnauthorized: false } : undefined,
});
await client.connect();
await client.query("ALTER TABLE manga_chapters ALTER COLUMN archive_url DROP NOT NULL");
const pages = JSON.stringify([
  { url: "/wallpapers/static/neon-street.jpg", description: "Page 1" },
  { url: "/brand/hero-night-city.jpg", description: "Page 2" },
  { url: "/wallpapers/static/neon-street.jpg", description: "Page 3" },
  { url: "/brand/hero-night-city.jpg", description: "Page 4" },
]);
await client.query("UPDATE manga SET origin = 'community', published = 1 WHERE id = 105778");
const row = await client.query(
  `INSERT INTO manga_chapters (id, manga_id, number, title, archive_url, page_count, published, created_at, pages, summary)
   VALUES ('ch_seed_105778_1', 105778, 1, 'The Door', '', 4, 1, $1, $2, 'Seed chapter')
   ON CONFLICT (id) DO NOTHING RETURNING id, manga_id, number, title`,
  [new Date().toISOString(), pages],
);
console.log(JSON.stringify({ inserted: row.rows }));
await client.end();
