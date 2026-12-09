import fs from "node:fs";
import path from "node:path";
import { Client } from "pg";

const ROOT = process.cwd();
if (!process.env.DATABASE_URL && fs.existsSync(path.join(ROOT, ".env.local"))) {
  process.loadEnvFile(path.join(ROOT, ".env.local"));
}
const connection = (process.env.DATABASE_URL ?? "").trim();
if (!connection) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const client = new Client({
  connectionString: connection,
  ssl: /neon\.tech|sslmode=require/.test(connection) ? { rejectUnauthorized: false } : undefined,
});

await client.connect();
const removed = await client.query(
  `DELETE FROM users
   WHERE handle LIKE 'tester_%' OR handle LIKE 'persist_%' OR handle LIKE 'switch_%'
      OR handle LIKE 'stress_%' OR handle LIKE 'verify_%' OR handle LIKE 'test_%'
      OR email LIKE '%@example.invalid' OR email LIKE '%@example.com'`,
);
const orphanSessions = await client.query("DELETE FROM sessions WHERE user_id NOT IN (SELECT id FROM users)");
const orphanThreads = await client.query(
  `DELETE FROM threads
   WHERE (SELECT COUNT(*) FROM thread_members m WHERE m.thread_id = threads.id) < 2`,
);
const summary = await client.query(
  `SELECT (SELECT COUNT(*)::int FROM users) AS users,
          (SELECT COUNT(*)::int FROM sessions) AS sessions,
          (SELECT COUNT(*)::int FROM posts) AS posts,
          (SELECT COUNT(*)::int FROM threads) AS threads,
          (SELECT COUNT(*)::int FROM messages) AS messages`,
);
console.log(
  `Removed ${removed.rowCount} test account(s), ${orphanSessions.rowCount} orphan session(s), ${orphanThreads.rowCount} empty thread(s). Remaining:`,
  summary.rows[0],
);
await client.end();
