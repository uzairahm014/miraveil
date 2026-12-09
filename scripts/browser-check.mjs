import { chromium } from "playwright";
import fs from "node:fs";

const BASE = "http://127.0.0.1:4310";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const report = {};

page.on("console", (message) => {
  if (message.type() === "error") report.consoleError = message.text().slice(0, 300);
});

await page.goto(`${BASE}/editor`, { waitUntil: "networkidle" });
await page.fill("#project-name", "Export check");
await page.getByRole("button", { name: "Create project" }).click();
await page.waitForURL(/\/editor\/local-/, { timeout: 15000 });
await page.waitForSelector("canvas", { timeout: 15000 });
await page.getByRole("button", { name: "Text", exact: true }).click();
await page.waitForTimeout(700);

await page.getByRole("button", { name: /Export/ }).first().click();
await page.waitForSelector("text=Export edit", { timeout: 10000 });
const selects = page.locator("select");
const resolutions = await selects.nth(1).locator("option").allTextContents();
report.resolutions = resolutions;
report.fpsOptions = await selects.nth(2).locator("option").allTextContents();

const eightK = resolutions.find((label) => label.includes("8K"));
if (eightK) {
  await selects.nth(1).selectOption({ label: eightK });
  await selects.nth(2).selectOption("30");
  await page.getByRole("button", { name: /Start export/ }).click();
  const finished = await page
    .waitForSelector("text=File encoded", { timeout: 180000 })
    .then(() => true)
    .catch(() => false);
  if (finished) {
    report.export = { resolution: eightK, fps: 30, status: "encoded" };
    const downloadPromise = page.waitForEvent("download", { timeout: 30000 });
    await page.locator("button").filter({ hasText: /Download/ }).last().click();
    const download = await downloadPromise;
    const target = "/tmp/miraveil-export-8k.webm";
    await download.saveAs(target);
    report.export.file = target;
    report.export.bytes = fs.statSync(target).size;
    report.export.suggested = download.suggestedFilename();
  } else {
    const error = await page.locator("text=Export failed").locator("..").innerText().catch(() => "no error text");
    report.export = { resolution: eightK, fps: 30, status: "failed", error: error.slice(0, 500) };
  }
}

if (!report.export || report.export.status === "failed") {
  await selects.nth(1).selectOption({ label: resolutions.find((label) => label.includes("Full HD")) ?? resolutions[0] });
  await selects.nth(2).selectOption("30");
  await page.getByRole("button", { name: /Start export/ }).click();
  const finished = await page
    .waitForSelector("text=File encoded", { timeout: 120000 })
    .then(() => true)
    .catch(() => false);
  if (finished) {
    report.fallback = { resolution: "1080p", fps: 30, status: "encoded" };
    const downloadPromise = page.waitForEvent("download", { timeout: 30000 });
    await page.locator("button").filter({ hasText: /Download/ }).last().click();
    const download = await downloadPromise;
    const target = "/tmp/miraveil-export-1080.webm";
    await download.saveAs(target);
    report.fallback.file = target;
    report.fallback.bytes = fs.statSync(target).size;
  } else {
    report.fallback = { status: "failed", error: await page.locator("text=Export failed").locator("..").innerText().catch(() => "no error text") };
  }
}

await page.screenshot({ path: "/tmp/miraveil-editor-desktop.png", fullPage: false });

const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await phone.goto(`${BASE}/`, { waitUntil: "networkidle" });
report.phone = await phone.evaluate(() => ({
  innerWidth: window.innerWidth,
  scrollWidth: document.documentElement.scrollWidth,
  device: document.documentElement.dataset.device,
  dpr: window.devicePixelRatio,
}));
await phone.screenshot({ path: "/tmp/miraveil-phone.png", fullPage: false });
await phone.goto(`${BASE}/editor`, { waitUntil: "networkidle" });
await phone.fill("#project-name", "Phone check");
await phone.getByRole("button", { name: "Create project" }).click();
await phone.waitForURL(/\/editor\/local-/, { timeout: 15000 });
await phone.waitForSelector("canvas", { timeout: 15000 });
report.phoneEditor = await phone.evaluate(() => ({
  innerWidth: window.innerWidth,
  scrollWidth: document.documentElement.scrollWidth,
  inspectorButton: Boolean(document.querySelector('button[aria-label="Open inspector"]')),
  mediaButton: Boolean(document.querySelector('button[aria-label="Open media panel"]')),
  timeline: Boolean(document.querySelector('button[aria-label="Fit timeline"]')),
}));
await phone.screenshot({ path: "/tmp/miraveil-editor-phone.png", fullPage: false });

console.log(JSON.stringify(report, null, 2));
await browser.close();
