import { chromium } from "playwright";
import fs from "fs";
const BASE = "https://miraveil.vercel.app";
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => /^OWNER_PASSWORD=/.test(l)).map((l) => [l.split("=")[0], l.split("=").slice(1).join("=")]));
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await context.newPage();
await page.route("**/models/*.vrm", async (route) => {
  const name = route.request().url().split("/").pop();
  await route.fulfill({ path: `public/models/${name}`, contentType: "application/octet-stream" });
});
page.on("console", (m) => console.log("CONSOLE", m.type(), m.text().slice(0, 200)));
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
page.on("response", (r) => { if (r.url().includes("/models/")) console.log("RESP", r.status(), r.url()); });
page.on("requestfailed", (r) => console.log("FAILED", r.url(), r.failure()?.errorText));
const login = await context.request.post(`${BASE}/api/auth/login`, { data: { email: "team@miraveil.local", password: env.OWNER_PASSWORD } });
const setCookie = login.headers()["set-cookie"] || "";
const session = setCookie.match(/miraveil_session=([^;]+)/);
if (session) await context.addCookies([{ name: "miraveil_session", value: session[1], domain: "miraveil.vercel.app", path: "/" }]);
await page.goto(`${BASE}/ai/companion?front=1&hour=13`, { waitUntil: "domcontentloaded" });
const avatar = page.locator("[aria-label$='in 3D']");
await avatar.waitFor({ timeout: 30000 });
for (let i = 0; i < 12; i++) {
  await page.waitForTimeout(5000);
  const text = await page.locator("body").innerText();
  console.log("T", i * 5 + 5, "loading", text.includes("Loading avatar"), "error", text.includes("did not load"));
  if (!text.includes("Loading avatar")) break;
}
await avatar.screenshot({ path: "qa-companion/screens/debug-load.png" });
await browser.close();
