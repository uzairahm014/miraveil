import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const svg = fs.readFileSync(path.join(ROOT, "public", "brand", "mark.svg"));
fs.mkdirSync(path.join(ROOT, "public", "icons"), { recursive: true });
fs.mkdirSync(path.join(ROOT, "src", "app"), { recursive: true });
fs.mkdirSync(path.join(ROOT, "desktop", "build"), { recursive: true });
fs.mkdirSync(path.join(ROOT, "ios", "Miraveil", "Assets.xcassets", "AppIcon.appiconset"), { recursive: true });

async function render(size, output) {
  await sharp(svg, { density: 900 })
    .resize(size, size, { fit: "contain", background: "#05050a" })
    .flatten({ background: "#05050a" })
    .png()
    .toFile(output);
  console.log(`wrote ${path.relative(ROOT, output)} (${size}px)`);
}

await render(512, path.join(ROOT, "public", "icons", "icon-512.png"));
await render(192, path.join(ROOT, "public", "icons", "icon-192.png"));
await render(180, path.join(ROOT, "src", "app", "apple-icon.png"));
await render(512, path.join(ROOT, "desktop", "build", "icon.png"));
await render(1024, path.join(ROOT, "ios", "Miraveil", "Assets.xcassets", "AppIcon.appiconset", "icon-1024.png"));

fs.writeFileSync(
  path.join(ROOT, "ios", "Miraveil", "Assets.xcassets", "AppIcon.appiconset", "Contents.json"),
  JSON.stringify(
    {
      images: [{ filename: "icon-1024.png", idiom: "universal", platform: "ios", size: "1024x1024" }],
      info: { author: "xcode", version: 1 },
    },
    null,
    2,
  ),
);
fs.writeFileSync(
  path.join(ROOT, "ios", "Miraveil", "Assets.xcassets", "Contents.json"),
  JSON.stringify({ info: { author: "xcode", version: 1 } }, null, 2),
);
