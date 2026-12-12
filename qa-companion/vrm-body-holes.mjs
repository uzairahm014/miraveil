import fs from "node:fs";

/**
 * Reports boundary loops of the body mesh in a VRM. A baked outfit left holes
 * in the skin (the leotard bottom, the top). The garment shell caps holes that
 * are small enough; this script shows the loop size and position so the cap
 * limits can be set from data.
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

const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const SIZES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const READS = {
  5120: (view, at) => view.readInt8(at),
  5121: (view, at) => view.readUInt8(at),
  5122: (view, at) => view.readInt16LE(at),
  5123: (view, at) => view.readUInt16LE(at),
  5125: (view, at) => view.readUInt32LE(at),
  5126: (view, at) => view.readFloatLE(at),
};

function accessor(json, bin, index) {
  const entry = json.accessors[index];
  const view = json.bufferViews[entry.bufferView];
  const components = COMPONENTS[entry.type];
  const size = SIZES[entry.componentType];
  const stride = view.byteStride ?? components * size;
  const base = bin.subarray((view.byteOffset ?? 0) + (entry.byteOffset ?? 0));
  const read = READS[entry.componentType];
  const values = [];
  for (let item = 0; item < entry.count; item++) {
    for (let part = 0; part < components; part++) {
      values.push(read(base, item * stride + part * size));
    }
  }
  return values;
}

for (const file of process.argv.slice(2)) {
  const { json, bin } = readGlb(file);
  const bodyMeshIndex = json.meshes.findIndex((mesh) => /body/i.test(mesh.name ?? ""));
  const mesh = json.meshes[bodyMeshIndex];
  console.log(`\n===== ${file} =====`);
  mesh.primitives.forEach((primitive, primitiveIndex) => {
    const positions = accessor(json, bin, primitive.attributes.POSITION);
    const indices = primitive.indices !== undefined ? accessor(json, bin, primitive.indices) : null;
    const count = positions.length / 3;
    const triangles = indices ? indices : Array.from({ length: count }, (_, index) => index);
    const edges = new Map();
    for (let triangle = 0; triangle < triangles.length; triangle += 3) {
      const corners = [triangles[triangle], triangles[triangle + 1], triangles[triangle + 2]];
      for (let side = 0; side < 3; side++) {
        const a = corners[side];
        const b = corners[(side + 1) % 3];
        const key = a < b ? `${a}:${b}` : `${b}:${a}`;
        const entry = edges.get(key);
        if (entry) entry.count += 1;
        else edges.set(key, { a, b, count: 1 });
      }
    }
    const next = new Map();
    let open = 0;
    for (const edge of edges.values()) {
      if (edge.count !== 1) continue;
      open += 1;
      if (!next.has(edge.a)) next.set(edge.a, []);
      next.get(edge.a).push(edge.b);
      if (!next.has(edge.b)) next.set(edge.b, []);
      next.get(edge.b).push(edge.a);
    }
    const loops = [];
    const seen = new Set();
    for (const edge of edges.values()) {
      if (edge.count !== 1) continue;
      const key = edge.a < edge.b ? `${edge.a}:${edge.b}` : `${edge.b}:${edge.a}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const loop = [edge.a];
      let current = edge.b;
      for (let guard = 0; guard < 20000; guard++) {
        loop.push(current);
        const candidates = next.get(current) ?? [];
        let moved = false;
        for (const candidate of candidates) {
          const candidateKey = current < candidate ? `${current}:${candidate}` : `${candidate}:${current}`;
          if (seen.has(candidateKey)) continue;
          seen.add(candidateKey);
          current = candidate;
          moved = true;
          break;
        }
        if (current === loop[0]) break;
        if (!moved) break;
      }
      loops.push(loop);
    }
    console.log(`primitive ${primitiveIndex} material ${primitive.material} vertices ${count} triangles ${triangles.length / 3} boundary edges ${open} loops ${loops.length}`);
    loops
      .map((loop) => {
        let perimeter = 0;
        const center = [0, 0, 0];
        for (let index = 0; index < loop.length; index++) {
          const a = loop[index];
          const b = loop[(index + 1) % loop.length];
          perimeter += Math.hypot(
            positions[a * 3] - positions[b * 3],
            positions[a * 3 + 1] - positions[b * 3 + 1],
            positions[a * 3 + 2] - positions[b * 3 + 2],
          );
          center[0] += positions[a * 3];
          center[1] += positions[a * 3 + 1];
          center[2] += positions[a * 3 + 2];
        }
        return { vertices: loop.length, perimeter, center: center.map((value) => value / loop.length) };
      })
      .sort((a, b) => b.perimeter - a.perimeter)
      .forEach((loop) => {
        console.log(
          `  loop verts ${loop.vertices} perimeter ${loop.perimeter.toFixed(3)} center [${loop.center.map((value) => value.toFixed(3)).join(", ")}]`,
        );
      });
  });
}
