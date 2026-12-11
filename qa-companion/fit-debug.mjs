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
const context = await browser.newContext({ viewport: { width: 1024, height: 1024 } });
const page = await context.newPage();
page.on("pageerror", (error) => console.log("PAGEERROR", error.message));
page.on("console", (message) => {
  if (message.type() === "error" && !message.text().includes("WebSocket")) console.log("CONSOLE", message.text().slice(0, 300));
});
const login = await context.request.post(`${BASE}/api/auth/login`, {
  data: { email: "team@miraveil.local", password: env.OWNER_PASSWORD },
});
const setCookie = login.headers()["set-cookie"] || "";
const session = setCookie.match(/miraveil_session=([^;]+)/);
if (session) await context.addCookies([{ name: "miraveil_session", value: session[1], domain: "127.0.0.1", path: "/" }]);
await page.goto(`${BASE}/ai/companion?front=1&motion=walk&hour=19`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(20000);
console.log("url", page.url());
console.log("canvas", await page.evaluate(() => document.querySelectorAll("canvas").length));
console.log("stage", await page.evaluate(() => document.querySelectorAll("[aria-label$='in 3D']").length));
console.log("hook", await page.evaluate(() => typeof window.__miraveilFitReport));
console.log("keys", await page.evaluate(() => Object.keys(window).filter((key) => key.includes("miraveil"))));
console.log("text", (await page.evaluate(() => document.body.innerText)).slice(0, 400).replace(/\n/g, " | "));
console.log(
  "chunks",
  await page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .map((entry) => entry.name)
      .filter((name) => name.includes("chunk") || name.includes("VrmStage"))
      .slice(-10),
  ),
);
await browser.close();
