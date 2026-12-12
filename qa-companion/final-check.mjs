import { chromium } from "playwright";
import { readFileSync, mkdirSync } from "node:fs";
import sharp from "sharp";

const BASE = process.env.BASE || "http://127.0.0.1:4312";
const env = Object.fromEntries(
  readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => {
    const i = l.indexOf("=");
    return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, "")];
  }),
);
mkdirSync("qa-companion/screens", { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
await context.request.post(`${BASE}/api/auth/login`, { data: { email: "team@miraveil.local", password: env.OWNER_PASSWORD } });
const page = await context.newPage();
const consoleErrors = [];
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
page.on("pageerror", (e) => consoleErrors.push(e.message));

// 2. Themes.
await page.goto(`${BASE}/wallpapers`, { waitUntil: "domcontentloaded" });
await page.locator("[data-testid=theme-gallery]").waitFor({ timeout: 60000 });
const gallery = page.locator("[data-testid=theme-gallery]");
await gallery.scrollIntoViewIfNeeded();
await page.waitForTimeout(1500);
const tiles = page.locator("#themes article");
const tileCount = await tiles.count();
const canvases = page.locator("canvas[data-scene]");
const canvasCount = await canvases.count();
const sizes = [];
for (let i = 0; i < canvasCount; i += 1) {
  const b = await canvases.nth(i).boundingBox();
  sizes.push(b ? `${Math.round(b.width)}x${Math.round(b.height)}` : "none");
}
const petals = page.locator('canvas[data-scene="petals"]');
const frames0 = Number(await petals.getAttribute("data-frames"));
await page.waitForTimeout(3000);
const frames1 = Number(await petals.getAttribute("data-frames"));
await gallery.screenshot({ path: "qa-companion/screens/themes.png" });
const themeStats = await sharp("qa-companion/screens/themes.png").stats();
console.log("THEMES tiles", tileCount, "canvases", canvasCount, "sizes", sizes.join(","), "frames", frames0, "->", frames1, "delta", frames1 - frames0, "stddev", themeStats.channels[0].stdev.toFixed(1));

// 3. Library.
await page.goto(`${BASE}/ai/companion/library`, { waitUntil: "domcontentloaded" });
await page.locator("[data-testid=companion-library]").waitFor({ timeout: 60000 });
const imgs = page.locator("[data-testid=companion-library] img");
const imgTotal = await imgs.count();
for (let i = 0; i < imgTotal; i += 1) { await imgs.nth(i).scrollIntoViewIfNeeded(); await page.waitForTimeout(250); }
await page.waitForTimeout(1500);
const cards = await page.locator("[data-testid=companion-library] article").count();
const imgOk = await page.evaluate(() => Array.from(document.querySelectorAll("[data-testid=companion-library] img")).filter((i) => i.naturalWidth > 0).length);
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(500);
await page.screenshot({ path: "qa-companion/screens/library.png", fullPage: true });
console.log("LIBRARY cards", cards, "images", imgOk, "/", imgTotal);

// 4. Room: Vivi, Shibu, Cat Eye.
consoleErrors.length = 0;
await page.goto(`${BASE}/ai/companion?front=1&motion=walk&hour=19`, { waitUntil: "domcontentloaded" });
await page.waitForSelector('select[aria-label="Choose a 3D character"]', { timeout: 90000 });
await page.waitForTimeout(5000);
const loads = [];
page.on("response", (r) => { if (r.url().includes("/models/") && r.url().includes(".vrm")) loads.push(r.url().split("/").pop()); });
for (const [id, file, label] of [["builtin:vivi", "Vivi.vrm", "Vivi"], ["builtin:shibu", "Sendagaya_Shibu.vrm", "Shibu"], ["builtin:cateye", "CatEye.vrm", "Cat Eye"]]) {
  const before = consoleErrors.length;
  await page.selectOption('select[aria-label="Choose a 3D character"]', id);
  await page.waitForTimeout(7000);
  const box = await page.locator("canvas").first().boundingBox();
  const fileA = `/tmp/room-${label.replace(/ /g, "-")}-a.png`;
  const fileB = `/tmp/room-${label.replace(/ /g, "-")}-b.png`;
  await page.screenshot({ path: fileA, clip: box });
  await page.waitForTimeout(1400);
  await page.screenshot({ path: fileB, clip: box });
  const [A, B] = await Promise.all([sharp(fileA).raw().toBuffer(), sharp(fileB).raw().toBuffer()]);
  let changed = 0;
  for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) > 6) changed += 1;
  const pct = (100 * changed) / (A.length / 4);
  const st = await sharp(fileA).stats();
  const errText = await page.locator("text=/could not load|failed to load|error loading/i").count();
  console.log("ROOM", label, file, "errors", consoleErrors.length - before, "variance", st.channels[0].stdev.toFixed(1), "idleChangedPct", pct.toFixed(2), "errorText", errText, "loaded", loads.slice());
}

// 5. Download panel.
await page.goto(`${BASE}/download`, { waitUntil: "domcontentloaded" });
const panel = page.locator("[data-testid=update-check]");
await panel.waitFor({ timeout: 30000 });
const text = (await panel.innerText()).replace(/\s+/g, " ");
console.log("DOWNLOAD hasVersion", text.includes("0.2.1"), "hasReady", text.includes("Version 0.2.1 is ready"), "|", text.slice(0, 220));
const manifest = await context.request.get(`${BASE}/version.json`);
const json = await manifest.json();
console.log("MANIFEST", manifest.status(), json.version, json.downloads.windows.installer.size, json.downloads.windows.installer.sha256.slice(0, 12), json.downloads.macos.file, json.downloads.ios.file);
console.log("TOTAL CONSOLE ERRORS", consoleErrors.length);
await browser.close();
