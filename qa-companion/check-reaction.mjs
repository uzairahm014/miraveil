import { chromium } from "playwright";
import fs from "fs";
const BASE = process.env.BASE || "http://127.0.0.1:4310";
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => /^OWNER_PASSWORD=/.test(l)).map((l) => [l.split("=")[0], l.split("=").slice(1).join("=")]));
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await context.newPage();
page.on("console", (message) => { if (message.text().includes("MIRAVEIL_NOTIF")) console.log(message.text()); });
let polls = 0;
await page.route("**/api/community/notifications", async (route) => {
  polls++;
  const body = polls <= 3 ? { notifications: [], unread: 0 } : { notifications: [{ id: "qa-reaction-1" }], unread: 1 };
  await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
});
await page.route("**/models/*.vrm", async (route) => {
  const name = route.request().url().split("/").pop();
  await route.fulfill({ path: `public/models/${name}`, contentType: "application/octet-stream" });
});
await context.request.post(`${BASE}/api/auth/login`, { data: { email: "team@miraveil.local", password: env.OWNER_PASSWORD } });
await page.goto(`${BASE}/ai/companion?front=1&motion=walk&hour=19`, { waitUntil: "domcontentloaded" });
const avatar = page.locator("[aria-label$='in 3D']");
await avatar.waitFor({ timeout: 60000 });
await page.waitForFunction(() => document.body.innerText.includes("Wardrobe shop"), null, { timeout: 60000 }).catch(() => undefined);
await page.waitForTimeout(9000);
await avatar.screenshot({ path: "qa-companion/screens/reaction.png" });
const text = await page.locator("body").innerText();
const reaction = await page.locator('[data-testid="companion-reaction"]').count();
console.log("POLLS", polls, "NOTICE", /noticed a new notification/i.test(text), "REACTION_NODES", reaction, "REACTION_SHOT", true);
await browser.close();
