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
async function shot(name) {
  const canvas = page.locator("canvas").first();
  await canvas.screenshot({ path: `${OUT}/${name}.png` });
  console.log("shot", name);
}

await page.goto(`${BASE}/ai/companion?front=1&motion=walk&hour=19&fit=0`, { waitUntil: "domcontentloaded" });
await ready();
await wear("Jeans");
await shot("inspect-vivi-jeans");
await page.selectOption('select[aria-label="Choose a 3D character"]', "builtin:shibu");
await page.waitForTimeout(5000);
await ready();
await wear("Jeans");
await shot("inspect-shibu-jeans");
await wear("Fitted tee");
await shot("inspect-shibu-tee");
await wear("Sneakers");
await shot("inspect-shibu-sneakers");
await page.selectOption('select[aria-label="Choose a 3D character"]', "builtin:vita");
await page.waitForTimeout(5000);
await ready();
await wear("Cargo trousers");
await shot("inspect-vita-cargo");
await browser.close();
