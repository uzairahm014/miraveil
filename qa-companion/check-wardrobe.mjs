import { chromium } from "playwright";
import fs from "fs";

const BASE = "https://miraveil.vercel.app";
const env = Object.fromEntries(
  fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((line) => /^OWNER_PASSWORD=/.test(line)).map((line) => [line.split("=")[0], line.split("=").slice(1).join("=")]),
);
fs.mkdirSync("qa-companion/screens", { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await context.newPage();
await page.route("**/models/*.vrm", async (route) => {
  const name = route.request().url().split("/").pop();
  await route.fulfill({ path: `public/models/${name}`, contentType: "application/octet-stream" });
});
page.on("pageerror", (error) => console.log("PAGEERROR", error.message));
const login = await context.request.post(`${BASE}/api/auth/login`, { data: { email: "team@miraveil.local", password: env.OWNER_PASSWORD } });
const setCookie = login.headers()["set-cookie"] || "";
const session = setCookie.match(/miraveil_session=([^;]+)/);
if (session) await context.addCookies([{ name: "miraveil_session", value: session[1], domain: "miraveil.vercel.app", path: "/" }]);
await page.goto(`${BASE}/ai/companion?front=1&motion=walk&hour=19`, { waitUntil: "domcontentloaded" });
const avatar = page.locator("[aria-label$='in 3D']");
await avatar.waitFor({ timeout: 30000 });
await ready();
await page.waitForTimeout(4200);

async function ready() {
  await page.waitForFunction(() => !document.body.innerText.includes("Loading avatar") && document.body.innerText.includes("Wardrobe shop"), null, { timeout: 60000 }).catch(() => undefined);
  await page.waitForTimeout(1200);
}
async function shot(name) {
  await ready();
  await page.waitForTimeout(900);
  await avatar.screenshot({ path: `qa-companion/screens/${name}.png` });
  console.log("shot", name);
}
async function wear(label) {
  const button = page.locator("button").filter({ hasText: label }).last();
  await button.scrollIntoViewIfNeeded();
  await Promise.all([
    page.waitForResponse((response) => response.url().includes("/api/ai/companion") && response.request().method() === "POST", { timeout: 30000 }).catch(() => undefined),
    button.evaluate((element) => element.click()),
  ]);
  await page.waitForTimeout(1800);
  await ready();
}

// Vivi: the two rebuilt pieces and the four new pieces.
await wear("Cropped jacket");
await wear("Jeans");
await shot("garment-jacket-walk-vivi");
await wear("Lace boots");
await shot("garment-boots-walk-vivi");
await wear("Long cardigan");
await shot("garment-cardigan-vivi");
await wear("Cargo trousers");
await shot("garment-cargo-vivi");
await wear("Satin slip dress");
await shot("garment-slip-vivi");
await wear("Leather loafers");
await shot("garment-loafers-vivi");

// Every new garment on every built-in character. Keep the same walk pose.
for (const [id, name] of [["builtin:shibu", "shibu"], ["builtin:shino", "shino"], ["builtin:vita", "vita"]]) {
  await page.locator("select[aria-label='Choose a 3D character']").selectOption(id);
  await page.waitForTimeout(2600);
  await ready();
  await wear("Long cardigan");
  await shot(`garment-cardigan-${name}`);
  await wear("Cargo trousers");
  await shot(`garment-cargo-${name}`);
  await wear("Satin slip dress");
  await shot(`garment-slip-${name}`);
  await wear("Leather loafers");
  await shot(`garment-loafers-${name}`);
}
await browser.close();
