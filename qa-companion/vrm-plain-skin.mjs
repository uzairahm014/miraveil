import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

/**
 * Removes the baked clothing from a VRM 0 avatar:
 * - replaces the body skin texture with one plain skin colour
 * - drops every primitive whose material name contains _CLOTH (top, bottoms,
 *   neck accessory and shoes)
 *
 * Face, hair, eyes, bones, skin weights and the VRM extension stay as they are.
 * The untouched originals are copied to public/models/original first.
 */

function readGlb(file) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${file}: not a GLB`);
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

function writeGlb(file, json, bin) {
  const jsonBuffer = Buffer.from(JSON.stringify(json), "utf8");
  const jsonPad = Buffer.alloc((4 - (jsonBuffer.length % 4)) % 4, 0x20);
  const jsonChunk = Buffer.concat([jsonBuffer, jsonPad]);
  const binPad = Buffer.alloc((4 - (bin.length % 4)) % 4, 0);
  const binChunk = Buffer.concat([bin, binPad]);
  const total = 12 + 8 + jsonChunk.length + 8 + binChunk.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunk.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binChunk.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(file, Buffer.concat([header, jsonHeader, jsonChunk, binHeader, binChunk]));
}

function imageBuffer(json, bin, imageIndex) {
  const image = json.images[imageIndex];
  const view = json.bufferViews[image.bufferView];
  const start = view.byteOffset ?? 0;
  return bin.subarray(start, start + view.byteLength);
}

async function plainSkin(textureBuffer, size = 1024) {
  const { data, info } = await sharp(textureBuffer).resize(64, 64, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const channels = info.channels;
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  for (let index = 0; index < data.length; index += channels) {
    const red = data[index];
    const green = data[index + 1];
    const blue = data[index + 2];
    const max = Math.max(red, green, blue);
    const min = Math.min(red, green, blue);
    const saturation = max === 0 ? 0 : (max - min) / max;
    if (blue > red + 6) continue; // painted blue leotard
    if (red + green + blue < 320) continue; // dark lace boots
    if (saturation < 0.1 && max > 215) continue; // white boot toes
    if (red < 160) continue; // shadow or outline
    r += red;
    g += green;
    b += blue;
    count += 1;
  }
  if (count < 50) {
    r = 242;
    g = 214;
    b = 200;
    count = 1;
  }
  return {
    color: [Math.round(r / count), Math.round(g / count), Math.round(b / count)],
    png: await sharp({
      create: { width: size, height: size, channels: 4, background: { r: Math.round(r / count), g: Math.round(g / count), b: Math.round(b / count), alpha: 1 } },
    })
      .png({ compressionLevel: 9 })
      .toBuffer(),
  };
}

const files = process.argv.slice(2);
if (!files.length) files.push("Vivi.vrm", "Sendagaya_Shibu.vrm", "Sendagaya_Shino.vrm", "Vita.vrm");

for (const name of files) {
  const file = path.join("public/models", name);
  const original = path.join("public/models/original", name);
  if (!fs.existsSync(original)) throw new Error(`Missing original ${original}. Copy the originals before editing.`);
  const { json, bin } = readGlb(file);
  const vrm = json.extensions?.VRM;
  if (!vrm) throw new Error(`${file}: no VRM extension`);

  const skinMaterialIndex = json.materials.findIndex((material) => /body_00_skin/i.test(material.name ?? ""));
  if (skinMaterialIndex < 0) throw new Error(`${file}: body skin material not found`);
  const skinTextureIndex = json.materials[skinMaterialIndex].pbrMetallicRoughness?.baseColorTexture?.index;
  const skinImageIndex = json.textures[skinTextureIndex]?.source;
  if (skinImageIndex === undefined) throw new Error(`${file}: body skin image not found`);

  const oldTexture = imageBuffer(json, bin, skinImageIndex);
  const { color, png } = await plainSkin(oldTexture);

  const pad = (4 - (bin.length % 4)) % 4;
  const newBin = Buffer.concat([bin, Buffer.alloc(pad), png]);
  const newViewIndex = json.bufferViews.length;
  json.bufferViews.push({ buffer: 0, byteOffset: bin.length + pad, byteLength: png.length });
  json.images[skinImageIndex].bufferView = newViewIndex;
  json.images[skinImageIndex].mimeType = "image/png";
  json.images[skinImageIndex].name = "PlainSkin";
  json.buffers[0].byteLength = newBin.length;

  let removed = 0;
  for (const mesh of json.meshes) {
    const before = mesh.primitives.length;
    mesh.primitives = mesh.primitives.filter((primitive) => {
      const material = json.materials[primitive.material ?? -1];
      return !/_cloth/i.test(material?.name ?? "");
    });
    removed += before - mesh.primitives.length;
  }

  writeGlb(file, json, newBin);
  console.log(
    name,
    "skin rgb",
    color.join(","),
    "texture",
    skinTextureIndex,
    "image",
    skinImageIndex,
    "removed cloth primitives",
    removed,
  );
}
