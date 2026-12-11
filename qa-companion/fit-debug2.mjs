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
page.on("response", (response) => {
  if (response.url().includes(".vrm") || response.url().includes("/api/ai/companion")) {
    console.log("RESP", response.status(), response.url().slice(-80));
  }
});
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
await page.waitForTimeout(25000);
const text = await page.evaluate(() => document.body.innerText);
console.log("hasWardrobe", text.includes("Wardrobe shop"));
console.log("hasLoading", text.includes("Loading avatar"));
console.log("hasCompanion", text.includes("AI COMPANION"));
console.log("canvas", await page.evaluate(() => document.querySelectorAll("canvas").length));
console.log("hook", await page.evaluate(() => typeof window.__miraveilFitReport));
console.log("tail", text.slice(-600).replace(/\n/g, " | "));
await page.screenshot({ path: "qa-companion/fit/debug2.png", fullPage: false });
await browser.close();
