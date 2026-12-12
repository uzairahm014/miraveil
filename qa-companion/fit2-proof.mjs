import { chromium } from "playwright";
import fs from "node:fs";

/**
 * Proof shots for the base-model edit: jeans and sneakers on each companion in
 * four poses. 1024 px per shot. Daylight makes paint and gaps easy to see, and
 * the room props are hidden so the feet are never behind the table.
 *
 * Usage: node qa-companion/fit2-proof.mjs [names...] [--pose=idle]
 */

const BASE = "http://localhost:4310";
const OUT = "qa-companion/fit2";
fs.mkdirSync(OUT, { recursive: true });
const args = process.argv.slice(2);
const only = args.filter((arg) => !arg.startsWith("--"));
const poseArg = args.find((arg) => arg.startsWith("--pose="))?.slice("--pose=".length);
const env = Object.fromEntries(
  fs
    .readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((line) => /^OWNER_PASSWORD=/.test(line))
    .map((line) => [line.split("=")[0], line.split("=").slice(1).join("=")]),
);
const browser = await chromium.launch({ headless: true });
// The 3D panel is 712 CSS px wide at this viewport. Raise the device pixel
// ratio so every saved shot is 1024 px wide.
const context = await browser.newContext({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1024 / 712 });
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
  await page.waitForTimeout(2000);
}
async function shot(name) {
  const box = await page.locator("canvas").first().boundingBox();
  if (!box) return;
  await page.screenshot({ path: `${OUT}/${name}.png`, clip: box });
  console.log("shot", name);
}

const base = await config();
try {
  await save({ ...base, top: "tee", bottom: "jeans", dress: "none", shoes: "sneakers", name: base.name });

const companions = [
  ["builtin:vivi", "vivi"],
  ["builtin:shibu", "shibu"],
  ["builtin:shino", "shino"],
  ["builtin:vita", "vita"],
].filter(([, name]) => !only.length || only.includes(name));
const poses = ["idle", "walk", "wave", "sit"].filter((pose) => !poseArg || pose === poseArg);

for (const [id, companion] of companions) {
  for (const pose of poses) {
    for (const view of ["jeans", "feet"]) {
      const query = `front=1&motion=${pose}&hour=12&furniture=0&fill=1${view === "feet" ? "&view=feet" : ""}`;
      await page.goto(`${BASE}/ai/companion?${query}`, { waitUntil: "domcontentloaded" });
      await ready();
      await page.selectOption('select[aria-label="Choose a 3D character"]', id);
      await page.waitForTimeout(5000);
      await ready();
      await page.waitForTimeout(1200);
      await shot(`fit2-${companion}-${view === "feet" ? "sneakers" : "jeans"}-${pose}`);
    }
  }
}
} finally {
  await save(base);
  await browser.close();
}
