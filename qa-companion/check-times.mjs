import { chromium } from "playwright";
import fs from "fs";
const BASE = process.env.BASE || "http://127.0.0.1:4310";
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => /^OWNER_PASSWORD=/.test(l)).map((l) => [l.split("=")[0], l.split("=").slice(1).join("=")]));
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await context.newPage();
await page.route("**/models/*.vrm", async (route) => {
  const name = route.request().url().split("/").pop();
  await route.fulfill({ path: `public/models/${name}`, contentType: "application/octet-stream" });
});
await context.request.post(`${BASE}/api/auth/login`, { data: { email: "team@miraveil.local", password: env.OWNER_PASSWORD } });
const avatar = page.locator("[aria-label$='in 3D']");
for (const [hour, name] of [[7, "morning"], [13, "day"], [19, "evening"], [23, "night"]]) {
  await page.goto(`${BASE}/ai/companion?front=1&hour=${hour}`, { waitUntil: "domcontentloaded" });
  await avatar.waitFor({ timeout: 60000 });
  await page.waitForFunction(() => document.body.innerText.includes("Wardrobe shop") && !document.body.innerText.includes("Loading avatar"), null, { timeout: 60000 }).catch(() => console.log("not ready", name));
  await page.waitForTimeout(7000);
  await avatar.screenshot({ path: `qa-companion/screens/time-${name}.png` });
  const label = await page.locator("body").innerText();
  console.log(name, label.match(/Morning|Daylight|Evening|Night/g)?.join(","), label.match(/sleeping|Sleeping|awake|Walking|idle/g)?.slice(0, 4).join(","));
  console.log("shot", name);
}
await browser.close();
