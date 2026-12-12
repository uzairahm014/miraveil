import fs from "node:fs";
import path from "node:path";

function readGlb(file) {
  const buf = fs.readFileSync(file);
  const length = buf.readUInt32LE(8);
  let offset = 12;
  let json = null;
  let bin = null;
  while (offset < length) {
    const chunkLength = buf.readUInt32LE(offset);
    const chunkType = buf.readUInt32LE(offset + 4);
    const chunk = buf.subarray(offset + 8, offset + 8 + chunkLength);
    if (chunkType === 0x4e4f534a) json = JSON.parse(chunk.toString("utf8"));
    if (chunkType === 0x004e4942) bin = chunk;
    offset += 8 + chunkLength;
  }
  return { json, bin };
}

const outDir = "qa-companion/vrm-textures";
fs.mkdirSync(outDir, { recursive: true });
const file = process.argv[2];
const { json, bin } = readGlb(file);
const base = path.basename(file, ".vrm");
for (const index of process.argv.slice(3).map(Number)) {
  const texture = json.textures[index];
  const image = json.images[texture.source];
  const view = json.bufferViews[image.bufferView];
  const start = view.byteOffset ?? 0;
  const data = bin.subarray(start, start + view.byteLength);
  const out = `${outDir}/${base}-texture${index}-${(image.name ?? "image").replace(/[^a-z0-9_-]+/gi, "_")}.png`;
  fs.writeFileSync(out, data);
  console.log(out, data.length, "bytes");
}
