import sharp from "sharp";

/**
 * Crops and enlarges one part of a proof shot for a close look.
 * Usage: node qa-companion/crop.mjs <file> <left> <top> <width> <height> <scale>
 */

const [file, left, top, width, height, scale] = process.argv.slice(2);
const out = file.replace(/\.png$/, "-crop.png");
await sharp(file)
  .extract({ left: Number(left), top: Number(top), width: Number(width), height: Number(height) })
  .resize({ width: Number(width) * Number(scale ?? 2), kernel: "nearest" })
  .toFile(out);
console.log(out);
