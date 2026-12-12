// Build a VRM authored at half scale, so the companion rescale path can be
// tested with a real file instead of the 1.66 m built-in characters.
import fs from "node:fs";
import path from "node:path";

const SRC = "public/models/Vita.vrm";
const OUT = "qa-companion/Vita-half-scale.vrm";
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;

const buf = fs.readFileSync(SRC);
if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error("Not a GLB file");
const total = buf.readUInt32LE(8);
const chunks = [];
for (let off = 12; off < total; ) {
  const len = buf.readUInt32LE(off);
  const type = buf.readUInt32LE(off + 4);
  chunks.push({ type, data: buf.subarray(off + 8, off + 8 + len) });
  off += 8 + len;
}
const jsonChunk = chunks.find((chunk) => chunk.type === JSON_CHUNK);
const binChunk = chunks.find((chunk) => chunk.type === BIN_CHUNK);
const gltf = JSON.parse(jsonChunk.data.toString("utf8").trim());

const scene = gltf.scenes[gltf.scene ?? 0];
const rootIndex = gltf.nodes.length;
gltf.nodes.push({ name: "ScaleTestRoot", scale: [0.5, 0.5, 0.5], children: scene.nodes.slice() });
scene.nodes = [rootIndex];

const pad = (data, byte) => {
  const extra = (4 - (data.length % 4)) % 4;
  return extra ? Buffer.concat([data, Buffer.alloc(extra, byte)]) : data;
};
const json = pad(Buffer.from(JSON.stringify(gltf), "utf8"), 0x20);
const bin = binChunk ? pad(binChunk.data, 0) : null;
const parts = [];
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
const jsonHeader = Buffer.alloc(8);
jsonHeader.writeUInt32LE(json.length, 0);
jsonHeader.writeUInt32LE(JSON_CHUNK, 4);
parts.push(header, jsonHeader, json);
if (bin) {
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(bin.length, 0);
  binHeader.writeUInt32LE(BIN_CHUNK, 4);
  parts.push(binHeader, bin);
}
const out = Buffer.concat(parts);
out.writeUInt32LE(out.length, 8);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out);
console.log(`wrote ${OUT} ${out.length} bytes, root scale 0.5, nodes ${gltf.nodes.length}`);
