import fs from "node:fs";
import path from "node:path";
import { Client } from "pg";

const ROOT = process.cwd();
const CATALOGUE = path.join(ROOT, "db", "catalogue.json");
const SCHEMA = path.join(ROOT, "db", "schema.pg.sql");

if (!process.env.DATABASE_URL && fs.existsSync(path.join(ROOT, ".env.local"))) {
  process.loadEnvFile(path.join(ROOT, ".env.local"));
}

const connection = (process.env.DATABASE_URL ?? process.env.POSTGRES_URL ?? "").trim();
if (!connection) {
  console.log("No DATABASE_URL. Skipping database migration.");
  process.exit(0);
}

function makeClient() {
  return new Client({
    connectionString: connection,
    ssl: /neon\.tech|supabase|sslmode=require|render\.com|amazonaws\.com/.test(connection)
      ? { rejectUnauthorized: false }
      : undefined,
  });
}

/** Neon endpoints scale to zero. Wake the database before failing a build. */
async function connectWithRetry() {
  let lastError = null;
  for (let attempt = 1; attempt <= 8; attempt += 1) {
    const candidate = makeClient();
    try {
      await candidate.connect();
      await candidate.query("SELECT 1");
      return candidate;
    } catch (error) {
      lastError = error;
      await candidate.end().catch(() => undefined);
      if (attempt === 8) break;
      console.log(`Database not ready (attempt ${attempt}/8): ${error.message}. Retrying in 6s...`);
      await new Promise((resolve) => setTimeout(resolve, 6000));
    }
  }
  throw lastError ?? new Error("Could not connect to the database.");
}

let client = null;

function chunk(rows, size) {
  const out = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

async function insertRows(table, rows) {
  if (!rows.length) return 0;
  const columns = Object.keys(rows[0]);
  let written = 0;
  for (const batch of chunk(rows, 80)) {
    const values = [];
    const tuples = batch.map((row, rowIndex) => {
      const marks = columns.map((column, columnIndex) => {
        values.push(row[column] === undefined ? null : row[column]);
        return `$${rowIndex * columns.length + columnIndex + 1}`;
      });
      return `(${marks.join(",")})`;
    });
    const sql = `INSERT INTO ${table} (${columns.join(",")}) VALUES ${tuples.join(",")}
      ON CONFLICT (id) DO NOTHING`;
    const result = await client.query(sql, values);
    written += result.rowCount ?? 0;
  }
  return written;
}

async function main() {
  client = await connectWithRetry();
  console.log("Connected to the hosted database.");

  await client.query(fs.readFileSync(SCHEMA, "utf8"));
  await client.query(
          "INSERT INTO meta (key, value) VALUES ('schema_version', '14') ON CONFLICT (key) DO UPDATE SET value = excluded.value",
  );
  console.log("Schema applied.");

  if (process.argv.includes("--clean-tests")) {
    const removed = await client.query("DELETE FROM users WHERE handle LIKE 'tester_%' OR email LIKE 'tester_%@example.com'");
    await client.query("DELETE FROM sessions WHERE user_id NOT IN (SELECT id FROM users)");
    console.log(`Removed ${removed.rowCount} test account(s) and their sessions.`);
  }

  if (process.argv.includes("--seed")) {
    if (!fs.existsSync(CATALOGUE)) throw new Error(`Missing ${CATALOGUE}. Run scripts/export-catalogue.mjs first.`);
    const data = JSON.parse(fs.readFileSync(CATALOGUE, "utf8"));
    const counts = {};
    for (const table of ["anime", "manga", "wallpapers"]) {
      const existing = await client.query(`SELECT COUNT(*)::int AS c FROM ${table}`);
      if (existing.rows[0].c > 0) {
        counts[table] = `kept ${existing.rows[0].c}`;
        continue;
      }
      const written = await insertRows(table, data[table] ?? []);
      counts[table] = `seeded ${written}`;
    }
    for (const entry of data.meta ?? []) {
      await client.query(
        "INSERT INTO meta (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        [entry.key, entry.value],
      );
    }
    await client.query(
      "INSERT INTO meta (key, value) VALUES ('catalogue_seeded_at', $1) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      [new Date().toISOString()],
    );
    console.log("Catalogue:", counts);
  }

  const summary = await client.query(
    `SELECT
      (SELECT COUNT(*)::int FROM users) AS users,
      (SELECT COUNT(*)::int FROM sessions) AS sessions,
      (SELECT COUNT(*)::int FROM anime) AS anime,
      (SELECT COUNT(*)::int FROM manga) AS manga,
      (SELECT COUNT(*)::int FROM wallpapers) AS wallpapers`,
  );
  console.log("Hosted database now has:", summary.rows[0]);
  await client.end();
}

main().catch(async (error) => {
  console.error("Migration failed:", error.message);
  await client?.end().catch(() => undefined);
  process.exit(1);
});
