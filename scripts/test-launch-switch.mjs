import fs from "node:fs";
import path from "node:path";
import { Client } from "pg";

const BASE = process.env.BASE ?? "http://127.0.0.1:4310";
const ROOT = process.cwd();
if (!process.env.DATABASE_URL && fs.existsSync(path.join(ROOT, ".env.local"))) {
  process.loadEnvFile(path.join(ROOT, ".env.local"));
}
const connection = (process.env.DATABASE_URL ?? "").trim();
if (!connection) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const hosted = /neon\.tech|sslmode=require/i.test(connection);
if (hosted && !process.argv.includes("--allow-production")) {
  console.error(
    "Refusing to insert 800,000 test users into a hosted database without --allow-production.\n" +
      "Use a separate test database, or pass --allow-production when you accept the temporary counter spike.",
  );
  process.exit(1);
}

const db = new Client({
  connectionString: connection,
  ssl: /neon\.tech|sslmode=require/.test(connection) ? { rejectUnauthorized: false } : undefined,
});

let pass = 0;
let fail = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` · ${detail}` : ""}`);
  ok ? pass++ : fail++;
}

function cookieOf(res) {
  const raw = res.headers.getSetCookie?.() ?? [];
  return raw.map((line) => line.split(";")[0]).join("; ");
}

async function register(handle) {
  const res = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: `${handle}@example.com`,
      handle,
      displayName: handle,
      password: "nightfall-9",
    }),
  });
  return { res, cookie: cookieOf(res) };
}

async function growth() {
  const res = await fetch(`${BASE}/api/auth/me`, { cache: "no-store" });
  const body = await res.json();
  return body.growth;
}

async function quota(cookie) {
  const res = await fetch(`${BASE}/api/ai/companion`, { headers: { cookie } });
  if (!res.ok) return { status: res.status, body: await res.json().catch(() => null) };
  return { status: res.status, body: await res.json() };
}

async function zip(cookie) {
  const res = await fetch(`${BASE}/api/downloads/zip`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ ids: ["wallpaper:mv-static-silver-rooftop", "clip:aurora-drift", "music:neon-rain"] }),
  });
  return res;
}

async function main() {
  const stamp = Date.now().toString(36);
  await db.connect();
  console.log(`Testing the live launch switch on the hosted database at ${BASE}`);

  await db.query(
    "DELETE FROM users WHERE handle LIKE 'switch_%' OR handle LIKE 'stress_%' OR handle LIKE 'tester_%' OR handle LIKE 'persist_%'",
  );
  await db.query("DELETE FROM meta WHERE key IN ('launch_phase', 'launch_phase_changed_at', 'launch_notice')");

  const before = await growth();
  check("starts free with a real zero counter", before.phase === "free" && before.count === 0, `count ${before.count}, phase ${before.phase}`);

  const founding = await register(`switch_f_${stamp}`);
  check("founding account registers", founding.res.status === 201 && Boolean(founding.cookie), `status ${founding.res.status}`);
  const foundingQuota = await quota(founding.cookie);
  check(
    "before the switch every account has 120 images a day",
    foundingQuota.body?.account?.imageQuotaPerDay === 120,
    `quota ${foundingQuota.body?.account?.imageQuotaPerDay}`,
  );

  console.log("Inserting 800,000 test members into the hosted database...");
  const started = Date.now();
  await db.query(`
    INSERT INTO users (id, email, handle, display_name, password_hash, plan, points, created_at)
    SELECT 'stress_' || lpad(g::text, 6, '0'),
           'stress' || g || '@example.invalid',
           'stress_' || lpad(g::text, 6, '0'),
           'Stress ' || g,
           'x', 'free', 0, now()::text
    FROM generate_series(1, 800000) AS g
    ON CONFLICT DO NOTHING
  `);
  console.log(`Inserted 800,000 rows in ${((Date.now() - started) / 1000).toFixed(1)}s`);

  const after = await growth();
  check("counter reads 800,001 real members", after.count === 800001, `count ${after.count}`);
  check("automatic switch turns the phase to premium", after.phase === "premium" && after.premiumEnabled === true, `phase ${after.phase}`);
  check("switch timestamp is stored", Boolean(after.reachedAt), after.reachedAt ?? "missing");

  const notice = await db.query("SELECT value FROM meta WHERE key = 'launch_notice'");
  check("switch notice is stored in the database", Boolean(notice.rows[0]?.value), notice.rows[0]?.value?.slice(0, 90));

  const foundingAfter = await quota(founding.cookie);
  check(
    "founding member keeps 120 images a day after the switch",
    foundingAfter.body?.account?.imageQuotaPerDay === 120,
    `quota ${foundingAfter.body?.account?.imageQuotaPerDay}`,
  );

  const post = await register(`switch_p_${stamp}`);
  check("post-switch account registers", post.res.status === 201, `status ${post.res.status}`);
  const postQuota = await quota(post.cookie);
  check(
    "new account gets the 10 image post-launch allowance",
    postQuota.body?.account?.imageQuotaPerDay === 10,
    `quota ${postQuota.body?.account?.imageQuotaPerDay}`,
  );

  const blockedZip = await zip(post.cookie);
  check("new account batch ZIP returns 402 after the switch", blockedZip.status === 402, `status ${blockedZip.status}`);
  const allowedZip = await zip(founding.cookie);
  check("founding account batch ZIP still works", allowedZip.status === 200 && allowedZip.headers.get("content-type") === "application/zip", `status ${allowedZip.status}`);

  console.log("Removing every test account and resetting the launch phase...");
  const removed = await db.query(
    "DELETE FROM users WHERE handle LIKE 'switch_%' OR handle LIKE 'stress_%' OR handle LIKE 'tester_%' OR handle LIKE 'persist_%'",
  );
  await db.query("DELETE FROM meta WHERE key IN ('launch_phase', 'launch_phase_changed_at', 'launch_notice')");
  console.log(`Removed ${removed.rowCount} test accounts.`);

  const cleaned = await growth();
  check("database returns to the free phase with zero members", cleaned.phase === "free" && cleaned.count === 0, `count ${cleaned.count}, phase ${cleaned.phase}`);
  check("switch timestamp cleared", cleaned.reachedAt === null, cleaned.reachedAt ?? "null");

  const counts = await db.query(
    `SELECT (SELECT COUNT(*)::int FROM users) AS users,
            (SELECT COUNT(*)::int FROM users WHERE handle <> 'miraveil') AS real_members,
            (SELECT COUNT(*)::int FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.handle <> 'miraveil') AS test_sessions,
            (SELECT COUNT(*)::int FROM companions c JOIN users u ON u.id = c.user_id WHERE u.handle <> 'miraveil') AS test_companions,
            (SELECT COUNT(*)::int FROM posts) AS posts`,
  );
  console.log("Final hosted counts:", counts.rows[0]);
  check("only the official team account remains", counts.rows[0].real_members === 0 && counts.rows[0].users <= 1);
  check("no test sessions or companions remain", counts.rows[0].test_sessions === 0 && counts.rows[0].test_companions === 0);

  console.log(`\n${pass} passed, ${fail} failed`);
  await db.end();
  process.exit(fail ? 1 : 0);
}

main().catch(async (error) => {
  console.error("Test failed:", error.message);
  await db.end().catch(() => undefined);
  process.exit(1);
});
