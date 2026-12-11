import { chromium } from "playwright";
import fs from "fs";

const BASE = "https://miraveil.vercel.app";
const env = Object.fromEntries(
  fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((line) => /^OWNER_PASSWORD=/.test(line)).map((line) => [line.split("=")[0], line.split("=").slice(1).join("=")]),
);
fs.mkdirSync("qa-companion/screens", { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await context.newPage();
await page.route("**/models/*.vrm", async (route) => {
  const name = route.request().url().split("/").pop();
  await route.fulfill({ path: `public/models/${name}`, contentType: "application/octet-stream" });
});
page.on("pageerror", (error) => console.log("PAGEERROR", error.message));
page.on("console", (message) => { if (message.type() === "error") console.log("CONSOLE", message.text()); });
const login = await context.request.post(`${BASE}/api/auth/login`, { data: { email: "team@miraveil.local", password: env.OWNER_PASSWORD } });
const setCookie = login.headers()["set-cookie"] || "";
const session = setCookie.match(/miraveil_session=([^;]+)/);
if (session) await context.addCookies([{ name: "miraveil_session", value: session[1], domain: "miraveil.vercel.app", path: "/" }]);
await page.goto(`${BASE}/ai/companion?front=1&motion=walk&hour=19`, { waitUntil: "domcontentloaded" });
const avatar = page.locator("[aria-label='Vivi in 3D']");
await avatar.waitFor({ timeout: 30000 });
await page.waitForFunction(() => document.body.innerText.includes("Wardrobe shop"), null, { timeout: 60000 }).catch(() => undefined);
await page.waitForTimeout(5000);
for (const id of ["neutral", "smile", "softSmile", "blush", "surprised", "shy", "sleep"]) {
  await page.getByTestId(`expression-${id}`).click();
  await page.waitForTimeout(1200);
  await avatar.screenshot({ path: `qa-companion/screens/expression-${id}.png` });
  console.log("shot", id);
}
await page.getByTestId("expression-neutral").click();
await page.waitForTimeout(500);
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
  const ms = performance.now() - start;
  return { frames, ms, fps: frames / (ms / 1000) };
});
console.log("FPS", fps);
await page.screenshot({ path: "qa-companion/screens/companion-page.png", fullPage: true });
await browser.close();
