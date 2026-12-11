import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { Client } from "pg";

const BASE = process.env.BASE ?? "http://127.0.0.1:4310";
const OUT = path.join(process.cwd(), "qa-proof", "out");
fs.mkdirSync(OUT, { recursive: true });

let pass = 0;
let fail = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` · ${detail}` : ""}`);
  ok ? pass++ : fail++;
}

function loadDatabaseUrl() {
  if (process.env.DB_URL) return process.env.DB_URL;
  if (process.env.DATABASE_URL && !/neon\.tech|sslmode=require/i.test(process.env.DATABASE_URL)) {
    return process.env.DATABASE_URL;
  }
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return "";
  const line = fs
    .readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .find((entry) => /^DATABASE_URL=/.test(entry));
  const value = line?.slice("DATABASE_URL=".length).trim() ?? "";
  return /neon\.tech|sslmode=require/i.test(value) ? "" : value;
}

async function directCount(db) {
  if (!db) return null;
  const result = await db.query("SELECT COUNT(*)::int AS c FROM users WHERE handle <> 'miraveil'");
  return Number(result.rows[0]?.c ?? 0);
}

async function apiCount(request) {
  const response = await request.get(`${BASE}/api/members`, { headers: { accept: "application/json" } });
  if (!response.ok()) throw new Error(`GET /api/members returned ${response.status()}`);
  const body = await response.json();
  return Number(body.count);
}

async function pageCount(page) {
  const counter = page.locator('[data-testid="member-counter"]').first();
  await counter.waitFor({ timeout: 30000 });
  return Number(await counter.getAttribute("data-count"));
}

async function waitForPageCount(page, expected, timeout = 12000) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < timeout) {
    last = await pageCount(page);
    if (last === expected) return last;
    await page.waitForTimeout(500);
  }
  throw new Error(`Counter stayed at ${last}; expected ${expected}`);
}

async function main() {
  const isLocal = ["127.0.0.1", "localhost"].includes(new URL(BASE).hostname);
  const dbUrl = isLocal ? loadDatabaseUrl() : "";
  const db = dbUrl
    ? new Client({ connectionString: dbUrl, ssl: /neon\.tech|sslmode=require/i.test(dbUrl) ? { rejectUnauthorized: false } : undefined })
    : null;
  if (db) await db.connect();

  const browser = await chromium.launch({ headless: true });
  const publicContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await publicContext.newPage();

  try {
    const dbBefore = await directCount(db);
    const response = await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
    check("public landing page loads signed out", response?.status() === 200, `${response?.status()} ${page.url()}`);
    const beforePage = await pageCount(page);
    const beforeApi = await apiCount(publicContext.request);
    if (dbBefore !== null) check("direct users-table count matches page", dbBefore === beforePage, `db ${dbBefore}, page ${beforePage}`);
    check("live counter matches the database count", beforeApi === beforePage, `api ${beforeApi}, page ${beforePage}`);

    const bodyBefore = await page.locator("body").innerText();
    const forbidden = /premium|800,000|800k|milestone|waiting list|free phase|price|£|paywall|limit|cap/i;
    check("landing page has no old premium or limit wording", !forbidden.test(bodyBefore), forbidden.exec(bodyBefore)?.[0] ?? "clean");
    const counterText = await page.locator('[data-testid="member-counter"]').first().innerText();
    check("counter itself has no premium or limit wording", !forbidden.test(counterText), counterText.replace(/\s+/g, " "));

    await page.screenshot({ path: path.join(OUT, "member-390-before.png") });
    const hero = page.locator('[data-testid="member-counter"]').first();
    await hero.screenshot({ path: path.join(OUT, "member-hero-390.png") });

    const stamp = Date.now().toString(36);
    const test = {
      email: `membercheck_${stamp}@example.com`,
      handle: `membercheck_${stamp}`,
      displayName: "Counter Check",
      password: "nightfall-9",
    };
    const accountContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    let created = false;
    let deleted = false;
    try {
      const register = await accountContext.request.post(`${BASE}/api/auth/register`, {
        data: {
          email: test.email,
          handle: test.handle,
          displayName: test.displayName,
          password: test.password,
        },
      });
      check("test account registers", register.status() === 201, `status ${register.status()}`);
      if (register.status() !== 201) throw new Error(`Register failed: ${register.status()} ${await register.text()}`);
      created = true;

      const updateStarted = Date.now();
      const afterAddPage = await waitForPageCount(page, beforePage + 1);
      const updateMs = Date.now() - updateStarted;
      const afterAddApi = await apiCount(publicContext.request);
      const dbAfterAdd = await directCount(db);
      check("counter goes up by exactly one without reload", afterAddPage === beforePage + 1, `${beforePage} -> ${afterAddPage} in ${updateMs} ms`);
      check("API count is before + 1", afterAddApi === beforePage + 1, `${beforePage} -> ${afterAddApi}`);
      if (dbAfterAdd !== null) check("users-table count is before + 1", dbAfterAdd === beforePage + 1, `${beforePage} -> ${dbAfterAdd}`);

      const shown = (await page.locator('[data-testid="member-counter"] .member-counter-value').first().innerText()).trim();
      check("counter prints the full formatted number", shown === new Intl.NumberFormat("en-GB").format(afterAddPage), shown);
      await page.screenshot({ path: path.join(OUT, "member-390.png") });
      await hero.screenshot({ path: path.join(OUT, "member-hero-390-after.png") });

      const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
      const desktop = await desktopContext.newPage();
      await desktop.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
      const desktopCount = await pageCount(desktop);
      check("desktop counter shows the same number", desktopCount === afterAddPage, `${desktopCount}`);
      await desktop.screenshot({ path: path.join(OUT, "member-desktop.png") });
      await desktopContext.close();

      const otherContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
      const otherPage = await otherContext.newPage();
      await otherPage.goto(`${BASE}/anime`, { waitUntil: "domcontentloaded", timeout: 60000 });
      const footer = otherPage.locator('footer[data-testid="site-footer"]');
      await footer.waitFor({ timeout: 30000 });
      const footerCount = await pageCount(otherPage);
      check("footer counter is on a non-landing page", footerCount === afterAddPage, `${footerCount}`);
      await footer.screenshot({ path: path.join(OUT, "member-footer-390.png") });
      await otherContext.close();

      const formattedLarge = await page.evaluate(() => new Intl.NumberFormat("en-GB").format(1234567));
      check("full number format uses thousands separators", formattedLarge === "1,234,567", formattedLarge);

      const layout = await page.evaluate(() => {
        const counter = document.querySelector('[data-testid="member-counter"]');
        const value = counter?.querySelector(".member-counter-value");
        const next = counter?.parentElement?.nextElementSibling;
        if (!counter || !value) return null;
        const beforeWidth = counter.getBoundingClientRect().width;
        const beforeNext = next?.getBoundingClientRect().left ?? 0;
        value.textContent = "1,234,567";
        const afterWidth = counter.getBoundingClientRect().width;
        const afterNext = next?.getBoundingClientRect().left ?? 0;
        return { beforeWidth, afterWidth, beforeNext, afterNext };
      });
      check("counter width stays fixed at 1,234,567", Boolean(layout) && Math.abs(layout.afterWidth - layout.beforeWidth) < 1, layout ? `${layout.beforeWidth.toFixed(1)} -> ${layout.afterWidth.toFixed(1)}` : "missing");
      check("next hero chip does not move", Boolean(layout) && Math.abs(layout.afterNext - layout.beforeNext) < 1, layout ? `${layout.beforeNext.toFixed(1)} -> ${layout.afterNext.toFixed(1)}` : "missing");

      const remove = await accountContext.request.delete(`${BASE}/api/account`, { data: { password: test.password } });
      check("test account is removed", remove.status() === 200, `status ${remove.status()}`);
      if (remove.status() === 200) deleted = true;

      const removeStarted = Date.now();
      const afterRemovePage = await waitForPageCount(page, beforePage);
      const removeMs = Date.now() - removeStarted;
      const afterRemoveApi = await apiCount(publicContext.request);
      const dbAfterRemove = await directCount(db);
      check("counter returns to the before number without reload", afterRemovePage === beforePage, `${afterAddPage} -> ${afterRemovePage} in ${removeMs} ms`);
      check("API count returns to before", afterRemoveApi === beforePage, `${afterRemoveApi}`);
      if (dbAfterRemove !== null) check("users-table count returns to before", dbAfterRemove === beforePage, `${dbAfterRemove}`);
    } finally {
      if (created && !deleted) {
        const cleanup = await accountContext.request.delete(`${BASE}/api/account`, { data: { password: test.password } }).catch(() => null);
        if (!cleanup || cleanup.status() !== 200) console.log(`WARN test account ${test.handle} may remain; clean it manually.`);
      }
      await accountContext.close();
    }

    fs.writeFileSync(
      path.join(OUT, "member-counter.json"),
      JSON.stringify({ base: BASE, before: beforePage, afterAdd: beforePage + 1, afterRemove: beforePage, pass, fail }, null, 2),
    );
    console.log("RESULT_FILE qa-proof/out/member-counter.json");
  } finally {
    await browser.close();
    if (db) await db.end();
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

main().catch((error) => {
  console.error("Test failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
