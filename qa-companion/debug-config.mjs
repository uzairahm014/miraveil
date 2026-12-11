import { chromium } from "playwright";
import fs from "fs";
const BASE = "https://miraveil.vercel.app";
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => /^OWNER_PASSWORD=/.test(l)).map((l) => [l.split("=")[0], l.split("=").slice(1).join("=")]));
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
await page.route("**/models/*.vrm", async (route) => {
  const name = route.request().url().split("/").pop();
  await route.fulfill({ path: `public/models/${name}`, contentType: "application/octet-stream" });
});
const login = await context.request.post(`${BASE}/api/auth/login`, { data: { email: "team@miraveil.local", password: env.OWNER_PASSWORD } });
const setCookie = login.headers()["set-cookie"] || "";
const session = setCookie.match(/miraveil_session=([^;]+)/);
console.log("LOGIN", login.status(), Boolean(session));
if (session) await context.addCookies([{ name: "miraveil_session", value: session[1], domain: "miraveil.vercel.app", path: "/" }]);
await page.goto(`${BASE}/ai/companion?front=1&hour=13`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(15000);
const data = await page.evaluate(async () => {
  const response = await fetch("/api/ai/companion", { credentials: "include" });
  const json = await response.json();
  return { status: response.status, config: json.companion?.config, text: document.body.innerText.slice(0, 120) };
});
console.log(JSON.stringify(data));
const buttons = await page.locator("button").evaluateAll((nodes) => nodes.map((n) => n.innerText.replace(/\n/g, " | ")).filter((t) => /Wearing/.test(t)));
console.log("ACTIVE", buttons);
await browser.close();
