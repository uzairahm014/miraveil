// Seed the local embedded database from db/catalogue.json (same rows as db:seed).
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

const ROOT = process.cwd();
const CATALOGUE = path.join(ROOT, "db", "catalogue.json");
const SCHEMA = path.join(ROOT, "db", "schema.pg.sql");
const dir = process.env.MIRAVEIL_LOCAL_DB_PATH || "C:/MiraVeilMedia/database";

const db = await PGlite.create(dir);
try {
  await db.exec(fs.readFileSync(SCHEMA, "utf8").replaceAll("->", "->"));
  await db.query("INSERT INTO meta (key, value) VALUES ('schema_version', '14') ON CONFLICT (key) DO UPDATE SET value = excluded.value");
  const data = JSON.parse(fs.readFileSync(CATALOGUE, "utf8"));
  const counts = {};
  for (const table of ["anime", "manga", "wallpapers"]) {
    const existing = await db.query(`SELECT COUNT(*)::int AS c FROM ${table}`);
    if (existing.rows[0].c > 0) {
      counts[table] = `kept ${existing.rows[0].c}`;
      continue;
    }
    const rows = data[table] ?? [];
    if (!rows.length) {
      counts[table] = "none";
      continue;
    }
    const columns = Object.keys(rows[0]);
    let written = 0;
    for (let i = 0; i < rows.length; i += 60) {
      const batch = rows.slice(i, i + 60);
      const values = [];
      const tuples = batch.map((row, r) => {
        const marks = columns.map((column, c) => {
          values.push(row[column] === undefined ? null : row[column]);
          return `$${r * columns.length + c + 1}`;
        });
        return `(${marks.join(",")})`;
      });
      const result = await db.query(
        `INSERT INTO ${table} (${columns.join(",")}) VALUES ${tuples.join(",")} ON CONFLICT (id) DO NOTHING`,
        values,
      );
      written += result.affectedRows ?? 0;
    }
    counts[table] = `seeded ${written}`;
  }
  for (const entry of data.meta ?? []) {
    await db.query("INSERT INTO meta (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = excluded.value", [entry.key, entry.value]);
  }
  console.log("Local catalogue:", counts);
} finally {
  await db.close();
}
