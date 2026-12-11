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
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.on("pageerror", (error) => console.log("PAGEERROR", error.message));
const login = await context.request.post(`${BASE}/api/auth/login`, {
  data: { email: "team@miraveil.local", password: env.OWNER_PASSWORD },
});
const setCookie = login.headers()["set-cookie"] || "";
const session = setCookie.match(/miraveil_session=([^;]+)/);
if (session) await context.addCookies([{ name: "miraveil_session", value: session[1], domain: "localhost", path: "/" }]);

async function config() {
  const response = await context.request.get(`${BASE}/api/ai/companion`);
  const data = await response.json();
  return data.companion.config;
}
async function save(next) {
  const response = await context.request.post(`${BASE}/api/ai/companion`, { data: { action: "update", config: next } });
  if (!response.ok()) console.log("SAVE", response.status(), await response.text());
}
async function ready() {
  await page.waitForFunction(() => document.body.innerText.includes("Wardrobe shop"), null, { timeout: 60000 }).catch(() => undefined);
  await page.waitForFunction(() => typeof window.__miraveilFitReport === "function", null, { timeout: 60000 }).catch(() => undefined);
  await page.waitForTimeout(2500);
}
async function shot(name) {
  await page.locator("canvas").first().screenshot({ path: `${OUT}/${name}.png` });
  console.log("shot", name);
}

const base = await config();
const looks = [
  { name: "tee", top: "tee", bottom: "original", dress: "original", shoes: "none" },
  { name: "jeans", top: "original", bottom: "jeans", dress: "original", shoes: "none" },
  { name: "cargo", top: "original", bottom: "cargo", dress: "original", shoes: "none" },
  { name: "sneakers", top: "original", bottom: "original", dress: "original", shoes: "sneakers" },
];

for (const [id, companion] of [["builtin:vivi", "vivi"], ["builtin:shibu", "shibu"]]) {
  for (const look of looks) {
    await save({ ...base, ...look, name: base.name });
    await page.goto(`${BASE}/ai/companion?front=1&motion=idle&hour=19`, { waitUntil: "domcontentloaded" });
    await ready();
    await page.selectOption('select[aria-label="Choose a 3D character"]', id);
    await page.waitForTimeout(5000);
    await ready();
    await shot(`isolate-${companion}-${look.name}`);
  }
}
await save(base);
await browser.close();
