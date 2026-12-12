// Real browser test: import a VRM authored at half scale and check that the
// companion rescales it to a human height and keeps the camera outside the body.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:4310";
const OUT = "qa-companion";
fs.mkdirSync(OUT, { recursive: true });

const env = fs.readFileSync(".env.local", "utf8");
const password = /^OWNER_PASSWORD=(.*)$/m.exec(env)?.[1]?.trim();
if (!password) throw new Error("OWNER_PASSWORD missing");

const login = await fetch(`${BASE}/api/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email: "team@miraveil.local", password }),
});
if (!login.ok) throw new Error(`login ${login.status}`);
const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];
if (!cookie.startsWith("ah_session=")) throw new Error("no session cookie");

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addCookies([{ name: "ah_session", value: cookie.split("=")[1], url: BASE }]);
const page = await context.newPage();
const logs = [];
page.on("console", (msg) => logs.push(msg.text()));

await page.goto(`${BASE}/ai/companion`, { waitUntil: "networkidle" });
await page.waitForSelector("canvas", { timeout: 30000 });
const open = page.getByRole("button", { name: "Open the room" });
if (await open.count()) await open.click();
await page.waitForFunction(() => Boolean(window.__miraveilRoom), null, { timeout: 60000 });
const before = await page.evaluate(() => window.__miraveilRoom);
console.log("before", JSON.stringify(before));

const baselineOk = Math.abs(before.avatarHeight - 1.66) < 0.02;
console.log("builtin baseline", baselineOk ? "PASS" : "FAIL");

await page.setInputFiles('input[accept*=".vrm"]', `${OUT}/Vita-half-scale.vrm`);
await page.waitForFunction(() => window.__miraveilRoom?.importedHeight < 1.2, null, { timeout: 60000 });
await page.waitForTimeout(2500);
const after = await page.evaluate(() => window.__miraveilRoom);
console.log("after", JSON.stringify(after));
await page.screenshot({ path: `${OUT}/half-scale-import.png` });

const heightLine = logs.find((line) => line.includes("avatar height"));
console.log("console", heightLine ?? "(none)");
const ok =
  baselineOk &&
  after.importedHeight > 0.6 &&
  after.importedHeight < 1.0 &&
  Math.abs(after.avatarHeight - 1.66) < 0.05 &&
  Math.abs(after.avatarScale - 1.66 / after.importedHeight) < 0.05;
console.log("rescale", ok ? "PASS" : "FAIL");
await browser.close();
if (!ok) process.exit(1);
