// Run one real 4K export through the editor UI and save the file.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:4310";
const OUT = "qa-editor";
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

let browser;
try {
  browser = await chromium.launch({ headless: true, channel: "chrome" });
} catch {
  browser = await chromium.launch({ headless: true });
}
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await context.addCookies([{ name: "ah_session", value: token, url: BASE }]);
const page = await context.newPage();
page.on("pageerror", (e) => console.log("PAGEERR", e.message.slice(0, 180)));

await page.goto(`${BASE}/editor`, { waitUntil: "networkidle" });
await page.selectOption("#project-template", "amv-wide");
await page.getByRole("button", { name: "Create project" }).click();
await page.waitForURL(/\/editor\/[^/]+$/, { timeout: 30000 });
const projectId = page.url().split("/").pop();
await page.waitForTimeout(2500);
// Stretch the title across the whole timeline so the export has visible
// content from the first frame to the last.
const clip = page.locator('[title^="MIRAVEIL / AMV"]').first();
if (await clip.count()) {
  await clip.click();
  await page.waitForTimeout(500);
}
const duration = page.locator('label:has-text("Duration") input').first();
if (await duration.count()) {
  await duration.fill("12");
  await duration.press("Enter");
  await page.waitForTimeout(800);
}

await page.getByRole("button", { name: "Export" }).click();
await page.getByText("Export edit").waitFor({ timeout: 15000 });
const resolution = page.locator('label:has-text("Resolution") select');
await resolution.selectOption("4k");
const fps = page.locator('label:has-text("Frame rate") select');
if (await fps.count()) await fps.selectOption("30");

const start = page.getByRole("button", { name: "Start export" });
await start.waitFor({ timeout: 20000 });
for (let i = 0; i < 60 && (await start.isDisabled()); i += 1) await page.waitForTimeout(1000);
await start.click();

await page.getByText("File encoded").waitFor({ timeout: 600000 });
const stats = await page.locator("dl").last().innerText();
console.log("RESULT\n" + stats);
if (!stats.includes("3840×2160")) throw new Error("The export did not report 4K");
await page.screenshot({ path: `${OUT}/export-4k.png` });

const download = page.waitForEvent("download", { timeout: 120000 });
await page.getByRole("button", { name: /Download (MP4|WEBM)/ }).click();
const file = await download;
const target = `${OUT}/miraveil-4k.${file.suggestedFilename().split(".").pop()}`;
await file.saveAs(target);
console.log("FILE", target, fs.statSync(target).size);
// Remove the project this test made, so runs do not leave test data behind.
const removed = await fetch(`${BASE}/api/editor/projects/${projectId}`, {
  method: "DELETE",
  headers: { cookie: `ah_session=${token}` },
});
console.log("CLEANUP", removed.status);
await browser.close();
