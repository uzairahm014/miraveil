import { chromium } from "playwright";
import { readFileSync, mkdirSync, existsSync } from "node:fs";
import sharp from "sharp";

const BASE = process.env.BASE || "http://127.0.0.1:4312";
const env = Object.fromEntries(
  readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => {
    const i = l.indexOf("=");
    return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, "")];
  }),
);
const models = [
  ["builtin:vivi", "vivi", "Vivi"],
  ["builtin:shibu", "shibu", "Shibu"],
  ["builtin:shino", "shino", "Shino"],
  ["builtin:vita", "vita", "Vita"],
  ["builtin:cateye", "cat-eye", "Cat Eye"],
  ["builtin:ladykoi", "lady-koi", "Lady Koi"],
  ["builtin:coolheart", "cool-heart", "Cool Heart"],
];
mkdirSync("public/models/thumbs", { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 1100 } });
const login = await context.request.post(`${BASE}/api/auth/login`, {
  data: { email: "team@miraveil.local", password: env.OWNER_PASSWORD },
});
console.log("login", login.status());
const page = await context.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(`${BASE}/ai/companion?front=1&motion=walk&hour=19`, { waitUntil: "domcontentloaded" });
await page.waitForSelector("[aria-label$='in 3D']", { timeout: 90000 });
await page.waitForSelector('select[aria-label="Choose a 3D character"]', { timeout: 60000 });
await page.waitForTimeout(5000);

for (const [id, slug, name] of models) {
  await page.selectOption('select[aria-label="Choose a 3D character"]', id);
  await page.waitForTimeout(7000);
  const box = await page.locator("canvas").first().boundingBox();
  const side = Math.min(box.width * 0.92, box.height * 0.8);
  await page.screenshot({
    path: `/tmp/thumb-${slug}.png`,
    clip: {
      x: box.x + (box.width - side) / 2,
      y: box.y + box.height * 0.05,
      width: side,
      height: side,
    },
  });
  await sharp(`/tmp/thumb-${slug}.png`).resize(256, 256, { fit: "cover" }).jpeg({ quality: 86 }).toFile(`public/models/thumbs/${slug}.jpg`);
  const alert = await page.locator("text=/could not load|failed to load|error loading/i").count();
  console.log("thumb", slug, Math.round(box.width), Math.round(box.height), "loadErrors", alert, "console", errors.length);
}

// Fallback cards: a plain 256 px tile with the name, never a broken image.
for (const [, slug, name] of models) {
  const path = `public/models/thumbs/${slug}.jpg`;
  if (existsSync(path)) continue;
  const svg = `<svg width="256" height="256" xmlns="http://www.w3.org/2000/svg"><rect width="256" height="256" fill="#101018"/><text x="128" y="136" font-family="sans-serif" font-size="20" fill="#c9c9d8" text-anchor="middle">${name}</text></svg>`;
  await sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toFile(path);
  console.log("fallback card", slug);
}
console.log("consoleErrors", errors.length);
if (errors.length) console.log(errors.slice(0, 5).join("\n"));
await browser.close();
