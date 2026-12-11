import { chromium } from "playwright";
import fs from "node:fs";

const BASE = "http://localhost:4310";
const OUT = "qa-companion/fit";
fs.mkdirSync(OUT, { recursive: true });
const env = Object.fromEntries(
  fs
    .readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((line) => /^OWNER_PASSWORD=/.test(line))
    .map((line) => [line.split("=")[0], line.split("=").slice(1).join("=")]),
);

const companions = [
  ["builtin:vivi", "vivi"],
  ["builtin:shibu", "shibu"],
  ["builtin:shino", "shino"],
  ["builtin:vita", "vita"],
];
const garments = [
  { label: "Fitted tee", keys: ["top:tee", "tee"], name: "tee" },
  { label: "Jeans", keys: ["bottom:jeans", "jeans"], name: "jeans" },
  { label: "Cargo trousers", keys: ["bottom:cargo", "cargo"], name: "cargo" },
  { label: "Sneakers", keys: ["shoes:sneakers"], name: "sneakers" },
];

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 2 });
const page = await context.newPage();
page.on("pageerror", (error) => console.log("PAGEERROR", error.message));

const login = await context.request.post(`${BASE}/api/auth/login`, {
  data: { email: "team@miraveil.local", password: env.OWNER_PASSWORD },
});
const setCookie = login.headers()["set-cookie"] || "";
const session = setCookie.match(/miraveil_session=([^;]+)/);
if (session) await context.addCookies([{ name: "miraveil_session", value: session[1], domain: "localhost", path: "/" }]);

async function ready() {
  await page.waitForFunction(() => document.body.innerText.includes("Wardrobe shop"), null, { timeout: 60000 }).catch(() => undefined);
  await page.waitForFunction(() => typeof window.__miraveilFitReport === "function", null, { timeout: 60000 }).catch(() => undefined);
  await page.waitForTimeout(1500);
}

async function wear(label) {
  const button = page.locator("button").filter({ hasText: label }).last();
  await button.scrollIntoViewIfNeeded().catch(() => undefined);
  await Promise.all([
    page.waitForResponse((response) => response.url().includes("/api/ai/companion") && response.request().method() === "POST", { timeout: 30000 }).catch(() => undefined),
    button.evaluate((element) => element.click()),
  ]);
  await page.waitForTimeout(2600);
  await ready();
}

async function report() {
  return page.evaluate(() => window.__miraveilFitReport?.() ?? []);
}

async function run(mode) {
  const query = mode === "before" ? "&legacy=1" : "";
  await page.goto(`${BASE}/ai/companion?front=1&motion=walk&hour=19${query}`, { waitUntil: "domcontentloaded" });
  await ready();
  const rows = [];
  for (const [id, companion] of companions) {
    await page.selectOption('select[aria-label="Choose a 3D character"]', id);
    await page.waitForTimeout(5000);
    await ready();
    for (const garment of garments) {
      await wear(garment.label);
      const measurements = await report();
      const match = measurements.find((item) => garment.keys.includes(item.key));
      rows.push({
        mode,
        companion,
        garment: garment.name,
        key: match?.key ?? null,
        vertices: match?.vertices ?? 0,
        penetrating: match?.penetrating ?? 0,
        floating: match?.floating ?? 0,
        maxPenetration: match?.maxPenetration ?? 0,
        maxGap: match?.maxGap ?? 0,
      });
      console.log(mode, companion, garment.name, JSON.stringify(match ?? null));
    }
  }
  return rows;
}

const before = await run("before");
const after = await run("after");
fs.writeFileSync(`${OUT}/fit-measurements.json`, JSON.stringify({ before, after }, null, 2));

function summarise(rows) {
  const byGarment = new Map();
  for (const row of rows) {
    const current = byGarment.get(row.garment) ?? { total: 0, fail: 0, penetrating: 0, floating: 0 };
    current.total += 1;
    if (row.penetrating > 0 || row.floating > 0) current.fail += 1;
    current.penetrating += row.penetrating;
    current.floating += row.floating;
    byGarment.set(row.garment, current);
  }
  return Object.fromEntries(byGarment);
}

const summary = { before: summarise(before), after: summarise(after) };
fs.writeFileSync(`${OUT}/fit-summary.json`, JSON.stringify(summary, null, 2));
console.log("SUMMARY", JSON.stringify(summary, null, 2));
await browser.close();
