// Run one real 4K export through the editor UI, verify the downloaded file
// with ffprobe and ffmpeg, then remove the test project.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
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
const cookie = { cookie: `ah_session=${token}` };

const name = `QA 4K export ${Date.now()}`;
let browser;
let page;
let projectId = null;
let failed = null;
try {
  try {
    browser = await chromium.launch({ headless: true, channel: "chrome" });
  } catch {
    browser = await chromium.launch({ headless: true });
  }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await context.addCookies([{ name: "ah_session", value: token, url: BASE }]);
  page = await context.newPage();

  await page.goto(`${BASE}/editor`, { waitUntil: "networkidle" });
  await page.fill("#project-name", name);
  await page.selectOption("#project-template", "amv-wide");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.waitForURL(/\/editor\/[^/]+$/, { timeout: 30000 });
  projectId = page.url().split("/").pop();
  await page.waitForTimeout(2500);

  // Stretch the title across the timeline so the file has visible content.
  const clip = page.locator('[title^="MIRAVEIL / AMV"]').first();
  if (!(await clip.count())) throw new Error("The template title clip was not found on the timeline.");
  await clip.click();
  await page.waitForTimeout(500);
  const duration = page.locator('label:has-text("Duration") input').first();
  if (!(await duration.count())) throw new Error("The Duration field was not found in the inspector.");
  await duration.fill("12");
  await duration.press("Enter");
  await page.waitForTimeout(800);

  await page.getByRole("button", { name: "Export" }).click();
  await page.getByText("Export edit").waitFor({ timeout: 15000 });
  await page.locator('label:has-text("Resolution") select').selectOption("4k");
  const fps = page.locator('label:has-text("Frame rate") select');
  if (!(await fps.count())) throw new Error("The frame rate selector was not found.");
  await fps.selectOption("30");

  const start = page.getByRole("button", { name: "Start export" });
  await start.waitFor({ timeout: 20000 });
  for (let i = 0; i < 60 && (await start.isDisabled()); i += 1) await page.waitForTimeout(1000);
  await start.click();

  await page.getByText("File encoded").waitFor({ timeout: 600000 });
  const stats = await page.locator("dl").last().innerText();
  console.log("RESULT\n" + stats);
  if (!stats.includes("3840×2160")) throw new Error("The export did not report 4K.");

  const download = page.waitForEvent("download", { timeout: 120000 });
  await page.getByRole("button", { name: /Download (MP4|WEBM)/ }).click();
  const file = await download;
  const target = `${OUT}/miraveil-4k.${file.suggestedFilename().split(".").pop()}`;
  await file.saveAs(target);

  const probe = JSON.parse(
    execFileSync(
      "ffprobe",
      ["-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries",
        "stream=codec_name,width,height,avg_frame_rate,nb_read_frames", "-of", "json", target],
      { encoding: "utf8" },
    ),
  ).streams[0];
  const [num, den] = probe.avg_frame_rate.split("/").map(Number);
  const measuredFps = num / den;
  const size = fs.statSync(target).size;
  console.log("PROBE", JSON.stringify({ ...probe, measuredFps, size }));

  if (probe.width !== 3840 || probe.height !== 2160) throw new Error(`The file is ${probe.width}x${probe.height}, not 4K.`);
  if (!(Number(probe.nb_read_frames) > 0)) throw new Error("The file has no frames.");
  if (measuredFps < 29 || measuredFps > 31) throw new Error(`The file runs at ${measuredFps.toFixed(2)} fps, not 30.`);
  if (size <= 0) throw new Error("The file is empty.");
  // The title must be visible, so the frame at 10 s cannot be pure black.
  const pixels = execFileSync(
    "ffmpeg",
    ["-v", "error", "-ss", "10", "-i", target, "-frames:v", "1", "-vf", "scale=64:64",
      "-f", "rawvideo", "-pix_fmt", "gray", "-"],
    { maxBuffer: 1024 * 1024 },
  );
  const brightest = Math.max(...pixels);
  console.log("FRAME", `luma max ${brightest}`);
  if (brightest < 100) throw new Error("The frame at 10 s is black, so the render is empty.");
} catch (error) {
  failed = error;
} finally {
  // Close the editor first so its autosave cannot recreate the row.
  if (page) await page.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
  if (projectId) {
    const removed = await fetch(`${BASE}/api/editor/projects/${projectId}`, { method: "DELETE", headers: cookie });
    const list = await (await fetch(`${BASE}/api/editor/projects`, { headers: cookie })).json();
    const stillThere = Array.isArray(list.projects) && list.projects.some((item) => item.id === projectId);
    console.log("CLEANUP", removed.status, stillThere ? "STILL PRESENT" : "gone");
    if (stillThere) failed = failed ?? new Error("The test project is still in the database after delete.");
  }
}
if (failed) throw failed;
