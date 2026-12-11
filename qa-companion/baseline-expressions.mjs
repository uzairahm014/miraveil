import { chromium } from "playwright";
import fs from "fs";

const BASE = "https://miraveil.vercel.app";
const env = Object.fromEntries(
  fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((line) => /^OWNER_PASSWORD=/.test(line)).map((line) => [line.split("=")[0], line.split("=").slice(1).join("=")]),
);
fs.mkdirSync("qa-companion/screens", { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const page = await context.newPage();
await page.goto(`${BASE}/login?next=/ai/companion`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1200);
await page.locator("input[type=email]").fill("team@miraveil.local");
await page.locator("input[type=password]").fill(env.OWNER_PASSWORD);
await page.getByRole("button", { name: "Sign in", exact: true }).click();
await page.waitForURL((url) => url.pathname.startsWith("/ai/companion"), { timeout: 30000 });
const avatar = page.locator("[aria-label='Vivi in 3D']");
await avatar.waitFor({ timeout: 30000 });
await page.waitForTimeout(3000);
const fps = await page.evaluate(async () => {
  let frames = 0;
  const start = performance.now();
  await new Promise((resolve) => {
    function tick(now) {
      frames++;
      if (now - start >= 5000) resolve();
      else requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
  return { frames, ms: performance.now() - start, fps: frames / ((performance.now() - start) / 1000) };
});
console.log("FPS", fps);
for (const label of ["Calm", "Happy", "Soft", "Surprised", "Pout", "Sad"]) {
  await page.getByRole("button", { name: label, exact: true }).click();
  await page.waitForTimeout(400);
  await avatar.screenshot({ path: `qa-companion/screens/baseline-${label.toLowerCase()}.png` });
}
await browser.close();
