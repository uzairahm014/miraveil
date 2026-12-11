import { chromium } from "playwright";
import fs from "node:fs";

const BASE = "http://localhost:4310";
const env = Object.fromEntries(
  fs
    .readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((line) => /^OWNER_PASSWORD=/.test(line))
    .map((line) => [line.split("=")[0], line.split("=").slice(1).join("=")]),
);

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.on("pageerror", (error) => console.log("PAGEERROR", error.message));
page.on("console", (message) => {
  if (message.type() === "error") console.log("CONSOLE", message.text().slice(0, 200));
});

const login = await context.request.post(`${BASE}/api/auth/login`, {
  data: { email: "team@miraveil.local", password: env.OWNER_PASSWORD },
});
console.log("login", login.status());
const setCookie = login.headers()["set-cookie"] || "";
const session = setCookie.match(/miraveil_session=([^;]+)/);
if (session) {
  await context.addCookies([{ name: "miraveil_session", value: session[1], domain: "127.0.0.1", path: "/" }]);
}

await page.goto(`${BASE}/ai/companion?front=1&motion=walk&hour=19`, { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => document.body.innerText.includes("Wardrobe shop"), null, { timeout: 60000 }).catch(() => undefined);
await page.waitForFunction(() => typeof window.__miraveilFitReport === "function", null, { timeout: 60000 }).catch(() => undefined);
await page.waitForTimeout(4000);
console.log("hook", await page.evaluate(() => typeof window.__miraveilFitReport));
console.log("report", JSON.stringify(await page.evaluate(() => window.__miraveilFitReport?.() ?? null)));
await page.screenshot({ path: "qa-companion/fit/smoke.png" });
await browser.close();
