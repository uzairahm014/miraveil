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
await page.goto(`${BASE}/login?next=/ai/companion`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1200);
await page.locator("input[type=email]").fill("team@miraveil.local");
await page.locator("input[type=password]").fill(env.OWNER_PASSWORD);
await page.getByRole("button", { name: "Sign in", exact: true }).click();
await page.waitForURL((url) => url.pathname.startsWith("/ai/companion"), { timeout: 30000 });
await page.waitForTimeout(5000);
await page.screenshot({ path: "qa-companion/screens/baseline-page.png", fullPage: true });
const avatar = page.locator("[aria-label='Vivi in 3D']");
await avatar.waitFor({ timeout: 30000 });
await avatar.screenshot({ path: "qa-companion/screens/baseline-avatar.png" });
console.log(await page.locator("body").innerText());
await browser.close();
