// Remove disposable QA/test accounts from the local embedded database.
import { PGlite } from "@electric-sql/pglite";

const dir = process.env.MIRAVEIL_LOCAL_DB_PATH || "C:/MiraVeilMedia/database";
const db = await PGlite.create(dir);
try {
  const before = await db.query("SELECT COUNT(*)::int AS c FROM users");
  const removed = await db.query(
    `DELETE FROM users
     WHERE handle LIKE 'qa%' OR handle LIKE 'tester\\_%' OR handle LIKE 'persist\\_%'
        OR handle LIKE 'switch\\_%' OR handle LIKE 'stress\\_%' OR handle LIKE 'verify\\_%'
        OR handle LIKE 'test\\_%' OR email LIKE '%@example.com' OR email LIKE '%@example.invalid'`,
  );
  await db.query("DELETE FROM sessions WHERE user_id NOT IN (SELECT id FROM users)");
  await db.query("DELETE FROM companions WHERE user_id NOT IN (SELECT id FROM users)");
  await db.query("DELETE FROM editor_projects WHERE user_id IS NOT NULL AND user_id NOT IN (SELECT id FROM users)");
  const orphanThreads = await db.query(
    "DELETE FROM threads WHERE (SELECT COUNT(*) FROM thread_members m WHERE m.thread_id = threads.id) < 2",
  );
  const after = await db.query("SELECT COUNT(*)::int AS c FROM users");
  console.log(`Removed ${removed.affectedRows ?? 0} test user(s), ${orphanThreads.affectedRows ?? 0} empty thread(s). users ${before.rows[0].c} -> ${after.rows[0].c}`);
} finally {
  await db.close();
}
