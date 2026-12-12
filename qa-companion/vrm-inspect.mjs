import fs from "node:fs";

function readGlb(path) {
  const buf = fs.readFileSync(path);
  const magic = buf.readUInt32LE(0);
  if (magic !== 0x46546c67) throw new Error("not a GLB");
  const length = buf.readUInt32LE(8);
  let offset = 12;
  let json = null;
  while (offset < length) {
    const chunkLength = buf.readUInt32LE(offset);
    const chunkType = buf.readUInt32LE(offset + 4);
    const chunk = buf.subarray(offset + 8, offset + 8 + chunkLength);
    if (chunkType === 0x4e4f534a) json = JSON.parse(chunk.toString("utf8"));
    offset += 8 + chunkLength;
  }
  return json;
}

for (const file of process.argv.slice(2)) {
  const json = readGlb(file);
  console.log(`\n===== ${file} =====`);
  console.log("version", json.asset?.version, "extensions", Object.keys(json.extensions ?? {}));
  console.log("nodes", json.nodes?.length, "meshes", json.meshes?.length, "materials", json.materials?.length, "textures", json.textures?.length, "images", json.images?.length);
  console.log("--- NODES WITH MESH ---");
  (json.nodes ?? []).forEach((node, index) => {
    if (node.mesh === undefined) return;
    console.log(index, JSON.stringify(node.name ?? ""), "mesh", node.mesh, "skin", node.skin ?? "-");
  });
  console.log("--- MESHES ---");
  (json.meshes ?? []).forEach((mesh, index) => {
    console.log(index, JSON.stringify(mesh.name ?? ""), mesh.primitives.map((primitive) => `mat=${primitive.material ?? "-"}`).join(" "));
  });
  console.log("--- MATERIALS ---");
  (json.materials ?? []).forEach((material, index) => {
    const pbr = material.pbrMetallicRoughness ?? {};
    const texture = pbr.baseColorTexture?.index ?? "-";
    console.log(index, JSON.stringify(material.name ?? ""), "alpha", material.alphaMode ?? "OPAQUE", "factor", JSON.stringify(pbr.baseColorFactor ?? null), "tex", texture, "double", material.doubleSided ?? false);
  });
  console.log("--- TEXTURES / IMAGES ---");
  (json.textures ?? []).forEach((texture, index) => {
    const image = json.images?.[texture.source];
    console.log("texture", index, "source", texture.source, JSON.stringify(image?.name ?? ""), image?.mimeType ?? "", "bufferView", image?.bufferView ?? "-");
  });
  const vrm = json.extensions?.VRM;
  if (vrm) {
    console.log("--- VRM0 MATERIAL PROPERTIES ---");
    (vrm.materialProperties ?? []).forEach((property, index) => {
      console.log(index, JSON.stringify(property.name ?? ""), "shader", property.shader, "mainTex", property.textureProperties?._MainTex ?? "-", "color", JSON.stringify(property.vectorProperties?._Color ?? null));
    });
    console.log("--- VRM0 FIRST PERSON ---");
    console.log(JSON.stringify(vrm.firstPerson ?? null));
  }
  const vrm1 = json.extensions?.VRMC_vrm;
  if (vrm1) {
    console.log("--- VRM1 MATERIALS ---");
    console.log(JSON.stringify(vrm1.materials ?? null));
    console.log("--- VRM1 META ---");
    console.log(JSON.stringify(vrm1.meta ?? null));
  }
}
