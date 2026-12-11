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
const login = await context.request.post(`${BASE}/api/auth/login`, {
  data: { email: "team@miraveil.local", password: env.OWNER_PASSWORD },
});
const setCookie = login.headers()["set-cookie"] || "";
const session = setCookie.match(/miraveil_session=([^;]+)/);
if (session) await context.addCookies([{ name: "miraveil_session", value: session[1], domain: "127.0.0.1", path: "/" }]);
const current = await (await context.request.get(`${BASE}/api/ai/companion`)).json();
await context.request.post(`${BASE}/api/ai/companion`, { data: { action: "update", config: { ...current.companion.config, shoes: "sneakers", top: "original", bottom: "original", dress: "original" } } });
await page.goto(`${BASE}/ai/companion?front=1&motion=idle&hour=19`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(18000);
const meshes = await page.evaluate(() => window.__miraveilAllMeshes?.() ?? []);
for (const mesh of meshes) console.log(mesh.visible ? "V" : "H", mesh.name, "|", mesh.materials.map((m) => `${m.name}${m.hasMap ? "*" : ""}`).join(", "));
console.log("clear", JSON.stringify(await page.evaluate(() => window.__miraveilClearInfo ?? null)));
console.log("report", JSON.stringify(await page.evaluate(() => window.__miraveilFitReport?.() ?? null), null, 1));
await browser.close();
