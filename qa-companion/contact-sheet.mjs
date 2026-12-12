import sharp from "sharp";
import path from "node:path";

/**
 * Builds one labelled grid image from proof shots, so all poses can be judged
 * side by side. Usage: node qa-companion/contact-sheet.mjs <out.png> <files...>
 */

const [out, ...files] = process.argv.slice(2);
if (!out || !files.length) throw new Error("usage: contact-sheet.mjs <out.png> <files...>");
const cell = 340;
const columns = 4;
const rows = Math.ceil(files.length / columns);

const tiles = await Promise.all(
  files.map(async (file) => ({
    input: await sharp(file).resize({ width: cell, height: cell, fit: "contain", background: "#0b0a12" }).png().toBuffer(),
    label: path.basename(file, ".png").replace(/^fit2-/, ""),
  })),
);

const composites = tiles.map((tile, index) => ({
  input: tile.input,
  left: (index % columns) * cell,
  top: Math.floor(index / columns) * cell,
}));
const labels = tiles
  .map((tile, index) => {
    const x = (index % columns) * cell + 6;
    const y = Math.floor(index / columns) * cell + cell - 22;
    return `<text x="${x}" y="${y}" font-family="monospace" font-size="15" fill="#ffffff">${tile.label}</text>`;
  })
  .join("");
const svg = Buffer.from(
  `<svg width="${columns * cell}" height="${rows * cell}" xmlns="http://www.w3.org/2000/svg">${labels}</svg>`,
);

await sharp({
  create: { width: columns * cell, height: rows * cell, channels: 3, background: "#0b0a12" },
})
  .composite([...composites, { input: svg, left: 0, top: 0 }])
  .png()
  .toFile(out);
console.log(out, files.length, "tiles");
