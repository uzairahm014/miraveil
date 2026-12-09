import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.join(process.cwd(), "data");
const ON_VERCEL = Boolean(process.env.VERCEL);
const DB_PATH = process.env.AFTERHOUR_DB ?? (ON_VERCEL ? "/tmp/afterhour.db" : path.join(DATA_DIR, "afterhour.db"));

declare global {
  // eslint-disable-next-line no-var
  var __afterhourDb: DatabaseSync | undefined;
}

function open(): DatabaseSync {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  if (ON_VERCEL) {
    // Serverless functions have no durable disk. Copy the read-only seed into /tmp for this
    // instance. Accounts and uploads made here are not persistent; the UI says so.
    try {
      const bundled = path.join(DATA_DIR, "afterhour.db");
      if (!fs.existsSync(DB_PATH) && fs.existsSync(bundled)) fs.copyFileSync(bundled, DB_PATH);
    } catch {
      /* fall through: the schema below still runs */
    }
  }
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 4000; PRAGMA foreign_keys = ON;");
  const schemaPath = path.join(process.cwd(), "db", "schema.sql");
  if (fs.existsSync(schemaPath)) {
    db.exec(fs.readFileSync(schemaPath, "utf8"));
  }
  return db;
}

export function db(): DatabaseSync {
  if (!globalThis.__afterhourDb) globalThis.__afterhourDb = open();
  return globalThis.__afterhourDb;
}

export type Row = Record<string, unknown>;

export function all<T = Row>(sql: string, ...params: unknown[]): T[] {
  const rows = db().prepare(sql).all(...(params as never[])) as T[];
  // node:sqlite returns null-prototype objects. Clone them so they can cross the
  // server/client boundary as plain data.
  return rows.map((row) => ({ ...(row as Record<string, unknown>) }) as T);
}

export function get<T = Row>(sql: string, ...params: unknown[]): T | undefined {
  const row = db().prepare(sql).get(...(params as never[])) as T | undefined;
  return row ? (({ ...(row as Record<string, unknown>) }) as T) : undefined;
}

export function run(sql: string, ...params: unknown[]) {
  return db().prepare(sql).run(...(params as never[]));
}

export function json<T>(value: unknown, fallback: T): T {
  if (typeof value !== "string" || !value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function setMeta(key: string, value: string) {
  run(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    key,
    value,
  );
}

export function getMeta(key: string): string | null {
  const row = get<{ value: string }>("SELECT value FROM meta WHERE key = ?", key);
  return row?.value ?? null;
}

export function uid(prefix = ""): string {
  return prefix + crypto.randomUUID().replaceAll("-", "").slice(0, 20);
}
