import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:4312";
const env = Object.fromEntries(
  readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => {
    const i = l.indexOf("=");
    return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, "")];
  }),
);
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
await context.request.post(`${BASE}/api/auth/login`, { data: { email: "team@miraveil.local", password: env.OWNER_PASSWORD } });
const page = await context.newPage();
await page.goto(`${BASE}/wallpapers#themes`, { waitUntil: "domcontentloaded" });
await page.locator("[data-testid=theme-gallery]").waitFor({ timeout: 60000 });
await page.locator('[data-testid="set-profile-petals"]').click();
await page.waitForTimeout(1200);
await page.locator('[data-testid="set-room-snow"]').click();
await page.waitForTimeout(1200);
await page.reload({ waitUntil: "domcontentloaded" });
await page.locator("[data-testid=theme-gallery]").waitFor({ timeout: 60000 });
await page.waitForTimeout(1000);
const profileScene = await page.locator(".wallpaper-layer canvas[data-scene=petals]").count();
const roomScene = await page.locator(".wallpaper-layer canvas[data-scene=snow]").count();
console.log("AFTER RELOAD wallpapers: profile-petals", profileScene, "room-snow(not active here)", roomScene);

// A theme save must keep the scenes.
const merged = await page.evaluate(async () => {
  await fetch("/api/theme", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: "sakura", name: "Sakura", accent: "#f9a8d4", accent2: "#c4b5fd", bg: "#0b060b" }),
  });
  const res = await fetch("/api/theme");
  const data = await res.json();
  return { scene: data.theme?.scene ?? null, roomScene: data.theme?.roomScene ?? null };
});
console.log("AFTER THEME SAVE", JSON.stringify(merged));

await page.goto(`${BASE}/ai/companion`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
const room = await page.locator(".wallpaper-layer canvas[data-scene=snow]").count();
console.log("ROOM PAGE snow canvas", room);

await page.goto(`${BASE}/download`, { waitUntil: "domcontentloaded" });
await page.locator("[data-testid=update-check]").waitFor({ timeout: 30000 });
const text = (await page.locator("[data-testid=update-check]").innerText()).replace(/\s+/g, " ");
console.log("DOWNLOAD", text.slice(0, 180));
await browser.close();
