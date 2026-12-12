// Check the sleep pose two ways: the held ?motion=sleep pose, and the real
// Rest button in the page. Screenshot desktop and phone width.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:4310";
const OUT = "qa-companion";
fs.mkdirSync(OUT, { recursive: true });

const env = fs.readFileSync(".env.local", "utf8");
const password = /^OWNER_PASSWORD=(.*)$/m.exec(env)?.[1]?.trim();
const login = await fetch(`${BASE}/api/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email: "team@miraveil.local", password }),
});
if (!login.ok) throw new Error(`login ${login.status}`);
const token = (login.headers.get("set-cookie") ?? "").split(";")[0].split("=")[1];

const browser = await chromium.launch({ headless: true });
for (const [name, width, height] of [
  ["desktop", 1440, 900],
  ["phone", 390, 844],
]) {
  const context = await browser.newContext({ viewport: { width, height } });
  await context.addCookies([{ name: "ah_session", value: token, url: BASE }]);

  const held = await context.newPage();
  await held.goto(`${BASE}/ai/companion?motion=sleep`, { waitUntil: "networkidle" });
  const open = held.getByRole("button", { name: "Open the room" });
  if (await open.count()) await open.click();
  await held.waitForFunction(() => Boolean(window.__miraveilRoom), null, { timeout: 60000 });
  await held.waitForTimeout(4000);
  await held.screenshot({ path: `${OUT}/sleep-${name}.png` });
  console.log("held", name, (await held.locator("body").innerText()).match(/sleeping|idle|walking|sitting|on the phone|waving/i)?.[0] ?? "(no chip)");
  await held.close();

  const live = await context.newPage();
  await live.goto(`${BASE}/ai/companion`, { waitUntil: "networkidle" });
  const openLive = live.getByRole("button", { name: "Open the room" });
  if (await openLive.count()) await openLive.click();
  await live.waitForFunction(() => Boolean(window.__miraveilRoom), null, { timeout: 60000 });
  await live.getByRole("button", { name: "Rest" }).click();
  await live.waitForTimeout(9000);
  await live.evaluate(() => window.scrollTo(0, 0));
  await live.waitForTimeout(600);
  await live.screenshot({ path: `${OUT}/rest-${name}.png` });
  console.log("rest", name, (await live.locator("body").innerText()).match(/sleeping|idle|walking|sitting|on the phone|waving/i)?.[0] ?? "(no chip)");
  await context.close();
}
await browser.close();
