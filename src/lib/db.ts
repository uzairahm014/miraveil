import fs from "node:fs";
import path from "node:path";
import { Pool, types, type PoolClient } from "pg";

/**
 * Durable data layer.
 *
 * Everything lives in the hosted Postgres database behind DATABASE_URL. The
 * connection is pooled per server instance, so accounts, sessions, the live
 * member counter and the 800k launch switch survive Vercel cold starts.
 *
 * There is no silent fallback to a temporary database. If DATABASE_URL is
 * missing the app throws a clear error instead of pretending that data is
 * safe.
 */
const CONNECTION = (process.env.DATABASE_URL ?? process.env.POSTGRES_URL ?? "").trim();

// Postgres returns int8 and numeric as strings by default. The app reads counts
// and scores as numbers, so parse them once here.
types.setTypeParser(20, (value) => Number(value));
types.setTypeParser(1700, (value) => Number(value));
types.setTypeParser(23, (value) => Number(value));
types.setTypeParser(21, (value) => Number(value));

export const durable = Boolean(CONNECTION);

declare global {
  // eslint-disable-next-line no-var
  var __miraveilPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __miraveilDbReady: Promise<void> | undefined;
}

function pool(): Pool {
  if (!CONNECTION) {
    throw new Error(
      "DATABASE_URL is not set. Connect the Miraveil Postgres database (Neon) to this environment before starting the app.",
    );
  }
  if (!globalThis.__miraveilPool) {
    const needsSsl = /neon\.tech|supabase|sslmode=require|render\.com|amazonaws\.com/.test(CONNECTION);
    globalThis.__miraveilPool = new Pool({
      connectionString: CONNECTION,
      max: Number(process.env.PG_POOL_MAX ?? 5),
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 12_000,
      ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
    });
    globalThis.__miraveilPool.on("error", (error) => {
      console.error("Postgres pool error", error.message);
    });
  }
  return globalThis.__miraveilPool;
}

export type Row = Record<string, unknown>;

const SCHEMA_VERSION = "11";

async function applySchema(client: PoolClient) {
  const schemaPath = path.join(process.cwd(), "db", "schema.pg.sql");
  if (!fs.existsSync(schemaPath)) throw new Error("Database schema is missing from this build.");
  await client.query(fs.readFileSync(schemaPath, "utf8"));
  await client.query(
    "INSERT INTO meta (key, value) VALUES ('schema_version', $1) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    [SCHEMA_VERSION],
  );
}

/** Creates or updates the tables once per server instance. */
export function ensureReady(): Promise<void> {
  if (!globalThis.__miraveilDbReady) {
    globalThis.__miraveilDbReady = (async () => {
      const client = await pool().connect();
      try {
        let current: string | null = null;
        try {
          const result = await client.query("SELECT value FROM meta WHERE key = 'schema_version'");
          current = result.rows[0]?.value ?? null;
        } catch {
          current = null;
        }
        if (current !== SCHEMA_VERSION) await applySchema(client);
      } finally {
        client.release();
      }
    })().catch((error) => {
      globalThis.__miraveilDbReady = undefined;
      throw error;
    });
  }
  return globalThis.__miraveilDbReady;
}

/** Converts the familiar `?` placeholders to Postgres `$1..$n`. */
function toPostgres(sql: string): string {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

function cleanParams(params: unknown[]): unknown[] {
  return params.map((value) => {
    if (value === undefined) return null;
    if (value instanceof Date) return value.toISOString();
    if (typeof value === "boolean") return value ? 1 : 0;
    return value;
  });
}

function plain<T>(row: Record<string, unknown>): T {
  return { ...row } as T;
}

export async function all<T = Row>(sql: string, ...params: unknown[]): Promise<T[]> {
  await ensureReady();
  const result = await pool().query(toPostgres(sql), cleanParams(params));
  return result.rows.map((row) => plain<T>(row as Record<string, unknown>));
}

export async function get<T = Row>(sql: string, ...params: unknown[]): Promise<T | undefined> {
  await ensureReady();
  const result = await pool().query(toPostgres(sql), cleanParams(params));
  const row = result.rows[0];
  return row ? plain<T>(row as Record<string, unknown>) : undefined;
}

export async function run(sql: string, ...params: unknown[]) {
  await ensureReady();
  const result = await pool().query(toPostgres(sql), cleanParams(params));
  return { changes: Number(result.rowCount ?? 0) };
}

/** Runs work in one transaction on a single pooled connection. */
export async function transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  await ensureReady();
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export function json<T>(value: unknown, fallback: T): T {
  if (typeof value !== "string" || !value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export async function setMeta(key: string, value: string) {
  await run(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    key,
    value,
  );
}

export async function getMeta(key: string): Promise<string | null> {
  const row = await get<{ value: string }>("SELECT value FROM meta WHERE key = ?", key);
  return row?.value ?? null;
}

/** Exposed for maintenance scripts and health checks. */
export async function health(): Promise<{ durable: boolean; users: number; schemaVersion: string | null }> {
  await ensureReady();
  const count = await get<{ c: number }>("SELECT COUNT(*) AS c FROM users WHERE handle <> 'miraveil'");
  const version = await getMeta("schema_version");
  return { durable, users: Number(count?.c ?? 0), schemaVersion: version };
}

export function uid(prefix = ""): string {
  return prefix + crypto.randomUUID().replaceAll("-", "").slice(0, 20);
}
