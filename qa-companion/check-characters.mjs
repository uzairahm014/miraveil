import { chromium } from "playwright";
import fs from "fs";
const BASE = process.env.BASE || "https://miraveil.vercel.app";
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => /^OWNER_PASSWORD=/.test(l)).map((l) => [l.split("=")[0], l.split("=").slice(1).join("=")]));
fs.mkdirSync("qa-companion/screens", { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await context.newPage();
await page.route("**/models/*.vrm", async (route) => {
  const name = route.request().url().split("/").pop();
  await route.fulfill({ path: `public/models/${name}`, contentType: "application/octet-stream" });
});
page.on("pageerror", (error) => console.log("PAGEERROR", error.message));
await context.request.post(`${BASE}/api/auth/login`, { data: { email: "team@miraveil.local", password: env.OWNER_PASSWORD } });
const avatar = page.locator("[aria-label$='in 3D']");
async function ready() {
  await page.waitForFunction(() => !document.body.innerText.includes("Loading avatar"), null, { timeout: 60000 }).catch(() => undefined);
  await page.waitForTimeout(4500);
}
async function wear(label) {
  const button = page.locator("button").filter({ hasText: label }).last();
  await button.scrollIntoViewIfNeeded();
  await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/ai/companion") && r.request().method() === "POST", { timeout: 30000 }).catch(() => undefined),
    button.evaluate((element) => element.click()),
  ]);
  await page.waitForTimeout(2500);
  await ready();
}
async function shot(name) {
  await ready();
  await avatar.screenshot({ path: `qa-companion/screens/${name}.png` });
  console.log("shot", name);
}
for (const [label, slug] of [["Vivi", "vivi"], ["Shibu", "shibu"], ["Shino", "shino"], ["Vita", "vita"]]) {
  await page.goto(`${BASE}/ai/companion?front=1&motion=walk&hour=19`, { waitUntil: "domcontentloaded" });
  await avatar.waitFor({ timeout: 60000 });
  await page.waitForFunction(() => document.body.innerText.includes("Wardrobe shop"), null, { timeout: 60000 }).catch(() => undefined);
  await page.selectOption('select[aria-label="Choose a 3D character"]', { label });
  await page.waitForTimeout(9000);
  await ready();
  await wear("Cropped jacket");
  await wear("Jeans");
  await wear("Lace boots");
  await shot(`char-${slug}-jacket-jeans-boots`);
  await wear("Long cardigan");
  await wear("Cargo trousers");
  await shot(`char-${slug}-cardigan-cargo-boots`);
  await wear("Satin slip dress");
  await wear("Leather loafers");
  await shot(`char-${slug}-slip-loafers`);
}
await browser.close();
