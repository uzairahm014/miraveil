import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:4310";
const env = Object.fromEntries(
  readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => {
    const i = l.indexOf("=");
    return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, "")];
  }),
);
const models = [
  ["builtin:vivi", "vivi"],
  ["builtin:shibu", "shibu"],
  ["builtin:shino", "shino"],
  ["builtin:vita", "vita"],
  ["builtin:cateye", "cat-eye"],
  ["builtin:ladykoi", "lady-koi"],
  ["builtin:coolheart", "cool-heart"],
];

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 1100 } });
const login = await context.request.post(`${BASE}/api/auth/login`, {
  data: { email: "team@miraveil.local", password: env.OWNER_PASSWORD },
});
console.log("login", login.status());
const page = await context.newPage();
await page.goto(`${BASE}/ai/companion?front=1&motion=walk&hour=19`, { waitUntil: "domcontentloaded" });
await page.waitForSelector("[aria-label$='in 3D']", { timeout: 90000 }); await page.waitForTimeout(5000);
await page.waitForTimeout(6000);

for (const [id, slug] of models) {
  await page.selectOption('select[aria-label="Choose a 3D character"]', id);
  await page.waitForTimeout(9000);
  const box = await page.locator("canvas").first().boundingBox();
  if (!box) throw new Error(`no canvas for ${id}`);
  await page.screenshot({
    path: `public/models/thumbs/${slug}.jpg`,
    type: "jpeg",
    quality: 82,
    clip: { x: box.x + 60, y: box.y + 100, width: Math.max(200, box.width - 120), height: Math.max(240, box.height - 150) },
  });
  const failed = await page.locator("text=/could not|failed|error/i").count();
  console.log(slug, "ok", Math.round(box.width), Math.round(box.height), "err", failed);
}
await browser.close();
