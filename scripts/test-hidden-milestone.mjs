import { chromium } from "playwright";
import fs from "fs";

const BASE = process.env.BASE || "http://localhost:4310";
const env = Object.fromEntries(
  fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((line) => /^OWNER_PASSWORD=/.test(line)).map((line) => [line.split("=")[0], line.split("=").slice(1).join("=")]),
);
const pages = [
  "/",
  "/pricing",
  "/anime",
  "/manga",
  "/community",
  "/music",
  "/clips",
  "/wallpapers",
  "/wallpapers/live",
  "/games",
  "/games/nightfall",
  "/downloads",
  "/ai",
  "/ai/companion",
  "/studio",
  "/studio/manga",
  "/notifications",
  "/settings",
  "/settings/notifications",
  "/admin",
  "/admin/series",
  "/admin/manga",
  "/library",
  "/editor",
  "/u/miraveil",
];
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
await context.request.post(`${BASE}/api/auth/login`, { data: { email: "team@miraveil.local", password: env.OWNER_PASSWORD } });
const page = await context.newPage();
const results = [];
let failed = false;
for (const path of pages) {
  try {
    const response = await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.waitForTimeout(500);
    const text = await page.locator("body").innerText();
    const html = await page.content();
    const textHit = /800,000|800k|premium/i.exec(text);
    const htmlHit = /800,000|800k|premium/i.exec(html);
    if (textHit || htmlHit) failed = true;
    results.push({
      path,
      status: response?.status(),
      textHit: textHit?.[0] ?? null,
      htmlHit: htmlHit?.[0] ?? null,
      url: page.url(),
    });
    console.log(`${textHit || htmlHit ? "FAIL" : "PASS"} ${path} ${response?.status()} text=${textHit?.[0] ?? "-"} html=${htmlHit?.[0] ?? "-"}`);
  } catch (error) {
    failed = true;
    results.push({ path, error: error instanceof Error ? error.message : String(error) });
    console.log("ERROR", path, error instanceof Error ? error.message : error);
  }
}
const api = await context.request.get(`${BASE}/api/growth`);
if (api.status() !== 404) failed = true;
console.log("public /api/growth", api.status());
const signedOut = await browser.newContext({ viewport: { width: 390, height: 844 } });
const loginPage = await signedOut.newPage();
for (const path of ["/login", "/signup"]) {
  const response = await loginPage.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  await loginPage.waitForTimeout(400);
  const text = await loginPage.locator("body").innerText();
  const hit = /800,000|800k|premium/i.exec(text);
  if (hit) failed = true;
  console.log(`${hit ? "FAIL" : "PASS"} signed-out ${path} ${response?.status()} ${hit?.[0] ?? "-"}`);
  results.push({ path: `signed-out ${path}`, status: response?.status(), textHit: hit?.[0] ?? null });
}
fs.mkdirSync("qa-proof/out", { recursive: true });
fs.writeFileSync("qa-proof/out/round41-hidden-milestone.json", JSON.stringify({ results, apiGrowthStatus: api.status() }, null, 2));
console.log("RESULT_FILE qa-proof/out/round41-hidden-milestone.json");
await browser.close();
process.exit(failed ? 1 : 0);
