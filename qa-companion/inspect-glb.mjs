import fs from "node:fs";

function readGlb(file) {
  const buffer = fs.readFileSync(file);
  const magic = buffer.readUInt32LE(0);
  if (magic !== 0x46546c67) throw new Error("not a glb");
  const version = buffer.readUInt32LE(4);
  const length = buffer.readUInt32LE(8);
  let offset = 12;
  let json = null;
  while (offset < length) {
    const chunkLength = buffer.readUInt32LE(offset);
    const chunkType = buffer.readUInt32LE(offset + 4);
    const data = buffer.subarray(offset + 8, offset + 8 + chunkLength);
    if (chunkType === 0x4e4f534a) json = JSON.parse(data.toString("utf8"));
    offset += 8 + chunkLength;
  }
  return { version, json };
}

for (const file of process.argv.slice(2)) {
  const { json } = readGlb(file);
  const meshes = (json.meshes ?? []).map((mesh) => ({
    name: mesh.name,
    primitives: mesh.primitives.length,
    attrs: Object.keys(mesh.primitives[0]?.attributes ?? {}),
  }));
  const skins = (json.skins ?? []).map((skin) => ({
    name: skin.name,
    joints: skin.joints.length,
    skeleton: skin.skeleton,
    jointNames: skin.joints.slice(0, 8).map((index) => json.nodes[index]?.name),
  }));
  const nodeNames = (json.nodes ?? []).map((node) => node.name).filter(Boolean);
  const accessors = json.accessors ?? [];
  const positions = [];
  for (const mesh of json.meshes ?? []) {
    for (const primitive of mesh.primitives) {
      const accessor = accessors[primitive.attributes.POSITION];
      if (accessor) positions.push({ min: accessor.min, max: accessor.max, count: accessor.count });
    }
  }
  console.log(
    JSON.stringify(
      {
        file,
        meshes,
        skins,
        nodeCount: nodeNames.length,
        nodeNames: nodeNames.slice(0, 40),
        positions,
        extensions: json.extensionsUsed,
      },
      null,
      1,
    ),
  );
}
