import { chromium } from "playwright";

const BASE = "http://127.0.0.1:4310";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 660, height: 1100 } });
const report = { states: {} };

for (const state of ["sit", "phone", "wave", "sleep"]) {
  await page.goto(`${BASE}/ai/companion?motion=${state}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(4500);
  await page.screenshot({ path: `C:/tmp/companion-${state}.png` });
  report.states[state] = await page.locator("text=/Now:/").first().innerText().catch(() => "no label");
}

const editor = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
await editor.goto(`${BASE}/editor`, { waitUntil: "networkidle" });
await editor.fill("#project-name", "120 fps check");
await editor.getByRole("button", { name: "Create project" }).click();
await editor.waitForURL(/\/editor\/local-/, { timeout: 15000 });
await editor.waitForSelector("canvas", { timeout: 15000 });
await editor.getByRole("button", { name: "Text", exact: true }).click();
await editor.waitForTimeout(600);
await editor.getByRole("button", { name: /Export/ }).first().click();
await editor.waitForSelector("text=Export edit", { timeout: 10000 });
const selects = editor.locator("select");
await selects.nth(1).selectOption({ label: "Project · 1920×1080" });
await selects.nth(2).selectOption("120");
await editor.getByRole("button", { name: /Start export/ }).click();
const finished = await editor
  .waitForSelector("text=File encoded", { timeout: 90000 })
  .then(() => true)
  .catch(() => false);
if (finished) {
  report.fps120 = { status: "encoded", result: await editor.locator("text=File encoded").locator("..").innerText() };
} else {
  report.fps120 = {
    status: "failed",
    error: await editor.locator("text=Export failed").locator("..").innerText().catch(() => "no error text"),
  };
}

console.log(JSON.stringify(report, null, 2));
await browser.close();
