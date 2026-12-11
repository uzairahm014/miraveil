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
const context = await browser.newContext({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1.4545 });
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
  const canvas = page.locator("canvas").first();
  await canvas.screenshot({ path: `${OUT}/${name}.png` });
  console.log("shot", name);
}
async function band(name, top, height) {
  const box = await page.locator("canvas").first().boundingBox();
  if (!box) return;
  await page.screenshot({
    path: `${OUT}/${name}.png`,
    clip: { x: box.x, y: box.y + box.height * top, width: box.width, height: box.height * height },
  });
  console.log("shot", name);
}

const base = await config();
const companions = [
  ["builtin:vivi", "vivi"],
  ["builtin:shibu", "shibu"],
  ["builtin:shino", "shino"],
  ["builtin:vita", "vita"],
];
const looks = [
  { name: "tee", top: "tee", bottom: "jeans", dress: "none", shoes: "sneakers" },
  { name: "jeans", top: "tee", bottom: "jeans", dress: "none", shoes: "sneakers" },
  { name: "cargo", top: "tee", bottom: "cargo", dress: "none", shoes: "sneakers" },
  { name: "sneakers", top: "tee", bottom: "jeans", dress: "none", shoes: "sneakers" },
];

for (const [id, companion] of companions) {
  for (const look of looks) {
    await save({ ...base, ...look, name: base.name });
    await page.goto(`${BASE}/ai/companion?front=1&motion=idle&hour=19`, { waitUntil: "domcontentloaded" });
    await ready();
    await page.selectOption('select[aria-label="Choose a 3D character"]', id);
    await page.waitForTimeout(5000);
    await ready();
    if (look.name === "sneakers") {
      const box = await page.locator("canvas").first().boundingBox();
      if (box) {
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.wheel(0, 1200);
        await page.waitForTimeout(1200);
      }
    }
    await shot(`fit-${companion}-${look.name}`);
    if (look.name === "jeans") {
      await band(`fit-${companion}-waist`, 0.42, 0.3);
      await band(`fit-${companion}-neck`, 0.12, 0.22);
    }
  }
}
await save(base);
await browser.close();
