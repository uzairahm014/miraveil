import { chromium } from "playwright";
import fs from "node:fs";

const OUT = "qa-auth";
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true });
for (const [name, width, height] of [
  ["desktop", 1440, 900],
  ["phone", 390, 844],
]) {
  const page = await browser.newPage({ viewport: { width, height } });
  for (const route of ["login", "signup"]) {
    await page.goto(`http://localhost:4310/${route}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/${route}-${name}.png` });
    console.log("shot", route, name);
  }
  await page.close();
}
await browser.close();
