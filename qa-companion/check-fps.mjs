import { chromium } from "playwright";
import fs from "fs";
const BASE = "https://miraveil.vercel.app";
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => /^OWNER_PASSWORD=/.test(l)).map((l) => [l.split("=")[0], l.split("=").slice(1).join("=")]));
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await context.newPage();
await page.route("**/models/*.vrm", async (route) => {
  const name = route.request().url().split("/").pop();
  await route.fulfill({ path: `public/models/${name}`, contentType: "application/octet-stream" });
});
await context.request.post(`${BASE}/api/auth/login`, { data: { email: "team@miraveil.local", password: env.OWNER_PASSWORD } });
async function measure(motion) {
  await page.goto(`${BASE}/ai/companion?front=1&motion=${motion}&hour=19`, { waitUntil: "domcontentloaded" });
  await page.locator("[aria-label$='in 3D']").waitFor({ timeout: 60000 });
  await page.waitForFunction(() => document.body.innerText.includes("Wardrobe shop") && !document.body.innerText.includes("Loading avatar"), null, { timeout: 60000 }).catch(() => undefined);
  await page.waitForTimeout(6000);
  const result = await page.evaluate(async () => {
    let frames = 0;
    const start = performance.now();
    await new Promise((resolve) => {
      function tick(now) {
        frames++;
        if (now - start >= 6000) resolve();
        else requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
    const ms = performance.now() - start;
    return { frames, ms, fps: frames / (ms / 1000) };
  });
  console.log(motion.toUpperCase(), JSON.stringify(result));
  return result;
}
await measure("idle");
await measure("walk");
await browser.close();
