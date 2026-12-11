import * as THREE from "three";

/**
 * Body-fitted garments.
 *
 * The wardrobe GLBs are authored on one body. A tee cut for Vivi tears open on
 * Shibu, and trousers cut for Vivi float at Vita's waist. These four garments
 * are therefore built from the avatar's own skin surface: the cloth is a shell
 * over the skin with a small air gap, a closed hem at every opening, and the
 * skin weights of the body underneath. The result fits every companion and
 * follows every pose, because it deforms exactly like the skin it covers.
 *
 * The colours and the garment shapes stay the same: a dark fitted tee, blue
 * denim jeans, khaki cargo trousers and dark sneakers.
 */

export type BodyGarmentSet = {
  tee: THREE.SkinnedMesh | null;
  jeans: THREE.SkinnedMesh | null;
  cargo: THREE.SkinnedMesh | null;
  sneakers: THREE.SkinnedMesh | null;
  /** Closed fitted tube over the torso, so no skin shows at the chest. */
  teeTube: THREE.SkinnedMesh | null;
  /** Cloth over the crotch, where the baked outfit leaves a gap. */
  crotchPatch: THREE.Mesh | null;
  cargoPatch: THREE.Mesh | null;
  dispose: () => void;
};

type Region = {
  bones: RegExp;
  minY?: number;
  maxY?: number;
  /** Arm bones ignore the vertical band, because the arms hang below it. */
  arms?: RegExp;
};

type ShellOptions = {
  region: Region;
  offset: number;
  color: number;
  roughness: number;
  metalness?: number;
  /** Small holes inside this box are capped; the garment openings stay open. */
  capBand?: { minY: number; maxY: number; maxX: number };
  /** Largest hole perimeter to cap, in metres. */
  capPerimeter?: number;
};

function bodyMeshes(avatar: THREE.Object3D): THREE.SkinnedMesh[] {
  const meshes: THREE.SkinnedMesh[] = [];
  avatar.traverse((object) => {
    if (!(object instanceof THREE.SkinnedMesh)) return;
    if (/hair|face|eye/i.test(object.name ?? "")) return;
    if (!/body/i.test(object.name ?? "")) return;
    meshes.push(object);
  });
  return meshes;
}

function materialName(mesh: THREE.SkinnedMesh, index: number): string {
  if (Array.isArray(mesh.material)) return mesh.material[index]?.name ?? "";
  return mesh.material?.name ?? "";
}

/** Only skin triangles. Baked tops, skirts, underwear and boots are excluded. */
function skinVertices(mesh: THREE.SkinnedMesh): Set<number> | null {
  const geometry = mesh.geometry;
  const groups = geometry.groups;
  if (!groups.length) {
    return /_skin/i.test(materialName(mesh, 0)) ? null : new Set<number>();
  }
  const keep = new Set<number>();
  const index = geometry.index;
  let found = false;
  for (const group of groups) {
    const name = materialName(mesh, group.materialIndex ?? 0);
    if (!/_skin/i.test(name) || /face|eye|lash|brow|mouth/i.test(name)) continue;
    found = true;
    const end = group.start + group.count;
    if (index) {
      for (let cursor = group.start; cursor < end; cursor++) keep.add(index.getX(cursor));
    } else {
      for (let cursor = group.start; cursor < end; cursor++) keep.add(cursor);
    }
  }
  return found ? keep : new Set<number>();
}

function findBone(avatar: THREE.Object3D, name: string): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  avatar.traverse((object) => {
    if (found) return;
    if (object.name === name) found = object;
  });
  return found;
}

function bonePoint(avatar: THREE.Object3D, name: string): THREE.Vector3 | null {
  const found = findBone(avatar, name);
  if (!found) return null;
  const point = new THREE.Vector3();
  found.getWorldPosition(point);
  return point;
}

function buildShell(avatar: THREE.Object3D, meshes: THREE.SkinnedMesh[], options: ShellOptions): THREE.SkinnedMesh | null {
  const positions: number[] = [];
  const normals: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const worldPositions: number[] = [];
  const worldNormals: number[] = [];
  const map = new Map<string, number>();
  const triangles: number[] = [];
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const anchor = meshes[0];
  const anchorInverse = anchor.matrixWorld.clone().invert();

  const addVertex = (meshIndex: number, vertex: number, gap: number) => {
    const key = `${meshIndex}:${vertex}`;
    const existing = map.get(key);
    if (existing !== undefined) return existing;
    const mapped = positions.length / 3;
    map.set(key, mapped);
    const mesh = meshes[meshIndex];
    const position = mesh.geometry.attributes.position;
    const normalAttribute = mesh.geometry.attributes.normal;
    const skinIndex = mesh.geometry.attributes.skinIndex;
    const skinWeight = mesh.geometry.attributes.skinWeight;
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    point.fromBufferAttribute(position, vertex).applyMatrix4(mesh.matrixWorld);
    normal.fromBufferAttribute(normalAttribute, vertex).applyMatrix3(normalMatrix).normalize();
    worldPositions.push(point.x, point.y, point.z);
    worldNormals.push(normal.x, normal.y, normal.z);
    const local = point.clone().addScaledVector(normal, gap).applyMatrix4(anchorInverse);
    positions.push(local.x, local.y, local.z);
    normals.push(normal.x, normal.y, normal.z);
    for (let slot = 0; slot < 4; slot++) {
      skinIndices.push(skinIndex.getComponent(vertex, slot));
      skinWeights.push(skinWeight.getComponent(vertex, slot));
    }
    return mapped;
  };

  for (let meshIndex = 0; meshIndex < meshes.length; meshIndex++) {
    const mesh = meshes[meshIndex];
    const geometry = mesh.geometry;
    const position = geometry.attributes.position;
    const normalAttribute = geometry.attributes.normal;
    const skinIndex = geometry.attributes.skinIndex;
    const skinWeight = geometry.attributes.skinWeight;
    if (!position || !normalAttribute || !skinIndex || !skinWeight) continue;
    const keep = skinVertices(mesh);
    if (keep && keep.size === 0) continue;
    const index = geometry.index;
    const count = position.count;
    const worldMatrix = mesh.matrixWorld;
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(worldMatrix);
    const boneNames = mesh.skeleton.bones.map((bone) => bone.name);
    const include = new Uint8Array(count);
    for (let vertex = 0; vertex < count; vertex++) {
      if (keep && !keep.has(vertex)) continue;
      point.fromBufferAttribute(position, vertex).applyMatrix4(worldMatrix);
      let best = -1;
      let bestWeight = -1;
      for (let slot = 0; slot < 4; slot++) {
        const weight = skinWeight.getComponent(vertex, slot);
        if (weight > bestWeight) {
          bestWeight = weight;
          best = skinIndex.getComponent(vertex, slot);
        }
      }
      const name = best >= 0 ? (boneNames[best] ?? "") : "";
      const isArm = options.region.arms ? options.region.arms.test(name) : false;
      const inBand =
        isArm ||
        ((options.region.minY === undefined || point.y >= options.region.minY) &&
          (options.region.maxY === undefined || point.y <= options.region.maxY));
      include[vertex] = options.region.bones.test(name) && inBand ? 1 : 0;
    }
    const triangleCount = index ? index.count / 3 : count / 3;
    for (let triangle = 0; triangle < triangleCount; triangle++) {
      const a = index ? index.getX(triangle * 3) : triangle * 3;
      const b = index ? index.getX(triangle * 3 + 1) : triangle * 3 + 1;
      const c = index ? index.getX(triangle * 3 + 2) : triangle * 3 + 2;
      if (!include[a] || !include[b] || !include[c]) continue;
      triangles.push(addVertex(meshIndex, a, options.offset), addVertex(meshIndex, b, options.offset), addVertex(meshIndex, c, options.offset));
    }
  }
  if (!triangles.length) return null;

  // Cap small holes in the skin (some bodies split the chest into its own
  // mesh, and the seam leaves a ring). Large openings stay open.
  const boundaryLoops = (indices: number[]) => {
    const edges = new Map<string, { a: number; b: number; count: number }>();
    for (let triangle = 0; triangle < indices.length; triangle += 3) {
      const pairs: [number, number][] = [
        [indices[triangle], indices[triangle + 1]],
        [indices[triangle + 1], indices[triangle + 2]],
        [indices[triangle + 2], indices[triangle]],
      ];
      for (const [a, b] of pairs) {
        const key = a < b ? `${a}:${b}` : `${b}:${a}`;
        const entry = edges.get(key);
        if (entry) entry.count += 1;
        else edges.set(key, { a, b, count: 1 });
      }
    }
    const next = new Map<number, number[]>();
    for (const edge of edges.values()) {
      if (edge.count !== 1) continue;
      const forward = next.get(edge.a) ?? [];
      forward.push(edge.b);
      next.set(edge.a, forward);
      const backward = next.get(edge.b) ?? [];
      backward.push(edge.a);
      next.set(edge.b, backward);
    }
    const loops: number[][] = [];
    const seen = new Set<string>();
    for (const edge of edges.values()) {
      if (edge.count !== 1) continue;
      const key = edge.a < edge.b ? `${edge.a}:${edge.b}` : `${edge.b}:${edge.a}`;
      if (seen.has(key)) continue;
      const loop: number[] = [edge.a];
      let current = edge.b;
      seen.add(key);
      for (let guard = 0; guard < 4000; guard++) {
        loop.push(current);
        const candidates = next.get(current) ?? [];
        let advanced = false;
        for (const candidate of candidates) {
          const candidateKey = current < candidate ? `${current}:${candidate}` : `${candidate}:${current}`;
          if (seen.has(candidateKey)) continue;
          seen.add(candidateKey);
          current = candidate;
          advanced = true;
          break;
        }
        if (!advanced) break;
        if (current === loop[0]) break;
      }
      if (loop.length >= 3) loops.push(loop);
    }
    return loops;
  };

  const loops = boundaryLoops(triangles);
  const capped = new Set<number>();
  for (const loop of loops) {
    let perimeter = 0;
    for (let index = 0; index < loop.length; index++) {
      const a = loop[index];
      const b = loop[(index + 1) % loop.length];
      perimeter += Math.hypot(
        worldPositions[a * 3] - worldPositions[b * 3],
        worldPositions[a * 3 + 1] - worldPositions[b * 3 + 1],
        worldPositions[a * 3 + 2] - worldPositions[b * 3 + 2],
      );
    }
    if (perimeter > (options.capPerimeter ?? 0.5)) continue;
    const center = new THREE.Vector3();
    const centerNormal = new THREE.Vector3();
    for (const vertex of loop) {
      center.add(new THREE.Vector3(worldPositions[vertex * 3], worldPositions[vertex * 3 + 1], worldPositions[vertex * 3 + 2]));
      centerNormal.add(new THREE.Vector3(worldNormals[vertex * 3], worldNormals[vertex * 3 + 1], worldNormals[vertex * 3 + 2]));
    }
    center.divideScalar(loop.length);
    centerNormal.normalize();
    if (options.capBand) {
      if (center.y < options.capBand.minY || center.y > options.capBand.maxY || Math.abs(center.x) > options.capBand.maxX) continue;
    }
    for (const vertex of loop) capped.add(vertex);
    const centerIndex = positions.length / 3;
    const localCenter = center.clone().addScaledVector(centerNormal, options.offset + 0.012).applyMatrix4(anchorInverse);
    positions.push(localCenter.x, localCenter.y, localCenter.z);
    normals.push(centerNormal.x, centerNormal.y, centerNormal.z);
    worldPositions.push(center.x, center.y, center.z);
    worldNormals.push(centerNormal.x, centerNormal.y, centerNormal.z);
    const first = loop[0];
    for (let slot = 0; slot < 4; slot++) {
      skinIndices.push(skinIndices[first * 4 + slot]);
      skinWeights.push(skinWeights[first * 4 + slot]);
    }
    for (let index = 0; index < loop.length; index++) {
      triangles.push(centerIndex, loop[index], loop[(index + 1) % loop.length]);
    }
  }

  // A thin rim folds the cloth edge back to the skin, so the waist, neck,
  // wrists and ankles have no visible gap.
  const edges = new Map<string, { a: number; b: number; count: number }>();
  for (let triangle = 0; triangle < triangles.length; triangle += 3) {
    const pairs: [number, number][] = [
      [triangles[triangle], triangles[triangle + 1]],
      [triangles[triangle + 1], triangles[triangle + 2]],
      [triangles[triangle + 2], triangles[triangle]],
    ];
    for (const [a, b] of pairs) {
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      const entry = edges.get(key);
      if (entry) entry.count += 1;
      else edges.set(key, { a, b, count: 1 });
    }
  }
  const rim: number[] = [];
  for (const edge of edges.values()) {
    if (edge.count !== 1) continue;
    if (capped.has(edge.a) && capped.has(edge.b)) continue;
    const a = edge.a;
    const b = edge.b;
    const a2 = positions.length / 3;
    const rimA = new THREE.Vector3(
      worldPositions[a * 3] + worldNormals[a * 3] * 0.0015,
      worldPositions[a * 3 + 1] + worldNormals[a * 3 + 1] * 0.0015,
      worldPositions[a * 3 + 2] + worldNormals[a * 3 + 2] * 0.0015,
    ).applyMatrix4(anchorInverse);
    positions.push(rimA.x, rimA.y, rimA.z);
    normals.push(worldNormals[a * 3], worldNormals[a * 3 + 1], worldNormals[a * 3 + 2]);
    for (let slot = 0; slot < 4; slot++) {
      skinIndices.push(skinIndices[a * 4 + slot]);
      skinWeights.push(skinWeights[a * 4 + slot]);
    }
    const b2 = positions.length / 3;
    const rimB = new THREE.Vector3(
      worldPositions[b * 3] + worldNormals[b * 3] * 0.0015,
      worldPositions[b * 3 + 1] + worldNormals[b * 3 + 1] * 0.0015,
      worldPositions[b * 3 + 2] + worldNormals[b * 3 + 2] * 0.0015,
    ).applyMatrix4(anchorInverse);
    positions.push(rimB.x, rimB.y, rimB.z);
    normals.push(worldNormals[b * 3], worldNormals[b * 3 + 1], worldNormals[b * 3 + 2]);
    for (let slot = 0; slot < 4; slot++) {
      skinIndices.push(skinIndices[b * 4 + slot]);
      skinWeights.push(skinWeights[b * 4 + slot]);
    }
    rim.push(a, b, b2, a, b2, a2);
  }
  const allTriangles = triangles.concat(rim);

  const shellGeometry = new THREE.BufferGeometry();
  shellGeometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  shellGeometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  shellGeometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndices, 4));
  shellGeometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeights, 4));
  shellGeometry.setIndex(allTriangles);
  shellGeometry.computeBoundingSphere();

  const material = new THREE.MeshStandardMaterial({
    color: options.color,
    roughness: options.roughness,
    metalness: options.metalness ?? 0,
    side: THREE.DoubleSide,
  });
  const shell = new THREE.SkinnedMesh(shellGeometry, material);
  shell.name = "body-garment";
  shell.castShadow = true;
  shell.receiveShadow = true;
  shell.frustumCulled = false;
  // The shell is a sibling of the body mesh with the same local transform, so
  // it moves with the avatar root exactly like the skin does.
  shell.position.copy(anchor.position);
  shell.quaternion.copy(anchor.quaternion);
  shell.scale.copy(anchor.scale);
  shell.bind(anchor.skeleton, anchor.bindMatrix);
  anchor.parent?.add(shell);
  return shell;
}

type SkinSample = { x: number; y: number; z: number; si: number[]; sw: number[] };

function collectSkinSamples(meshes: THREE.SkinnedMesh[]): SkinSample[] {
  const samples: SkinSample[] = [];
  const point = new THREE.Vector3();
  for (const mesh of meshes) {
    const keep = skinVertices(mesh);
    if (keep && keep.size === 0) continue;
    const position = mesh.geometry.attributes.position;
    const skinIndex = mesh.geometry.attributes.skinIndex;
    const skinWeight = mesh.geometry.attributes.skinWeight;
    if (!position || !skinIndex || !skinWeight) continue;
    for (let vertex = 0; vertex < position.count; vertex++) {
      if (keep && !keep.has(vertex)) continue;
      point.fromBufferAttribute(position, vertex).applyMatrix4(mesh.matrixWorld);
      const si: number[] = [];
      const sw: number[] = [];
      for (let slot = 0; slot < 4; slot++) {
        si.push(skinIndex.getComponent(vertex, slot));
        sw.push(skinWeight.getComponent(vertex, slot));
      }
      samples.push({ x: point.x, y: point.y, z: point.z, si, sw });
    }
  }
  return samples;
}

/** A closed ellipse tube from the hips to the neck. It covers the chest
 * cutouts of the baked outfit, which leave holes in the skin itself. */
function buildTorsoTube(avatar: THREE.Object3D, meshes: THREE.SkinnedMesh[], color: number, roughness: number): THREE.SkinnedMesh | null {
  const hips = bonePoint(avatar, "J_Bip_C_Hips");
  const neck = bonePoint(avatar, "J_Bip_C_Neck");
  const hipY = hips?.y ?? 0.95;
  const neckY = neck?.y ?? 1.45;
  const samples = collectSkinSamples(meshes).filter(
    (sample) => Math.abs(sample.x) < 0.19 && sample.y > hipY - 0.05 && sample.y < neckY + 0.05,
  );
  if (samples.length < 50) return null;
  const rings = 20;
  const segments = 28;
  const positions: number[] = [];
  const normals: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];
  const anchor = meshes[0];
  const anchorInverse = anchor.matrixWorld.clone().invert();
  let last = { cx: 0, rx: 0.15, cz: 0, rz: 0.1 };
  for (let ring = 0; ring < rings; ring++) {
    const y = hipY + 0.02 + (neckY - 0.04 - hipY) * (ring / (rings - 1));
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const sample of samples) {
      if (Math.abs(sample.y - y) > 0.035) continue;
      minX = Math.min(minX, sample.x);
      maxX = Math.max(maxX, sample.x);
      minZ = Math.min(minZ, sample.z);
      maxZ = Math.max(maxZ, sample.z);
    }
    if (!Number.isFinite(minX)) {
      minX = last.cx - last.rx;
      maxX = last.cx + last.rx;
      minZ = last.cz - last.rz;
      maxZ = last.cz + last.rz;
    }
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const band = samples.filter((sample) => Math.abs(sample.y - y) <= 0.035);
    last = { cx, rx: (maxX - minX) / 2, cz, rz: (maxZ - minZ) / 2 };
    for (let segment = 0; segment < segments; segment++) {
      const angle = (segment / segments) * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      // Follow the body outline in this direction, so a breast or a hip
      // cannot poke through the tube.
      let reach = 0.05;
      for (const sample of band) {
        const projection = (sample.x - cx) * cos + (sample.z - cz) * sin;
        if (projection > reach) reach = projection;
      }
      const radius = reach + 0.012;
      const x = cx + cos * radius;
      const z = cz + sin * radius;
      let best = 0;
      let bestDistance = Infinity;
      for (let index = 0; index < band.length; index++) {
        const sample = band[index];
        const distance = (sample.x - x) ** 2 + (sample.y - y) ** 2 + (sample.z - z) ** 2;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = index;
        }
      }
      const sample = band[best] ?? samples[0];
      const local = new THREE.Vector3(x, y, z).applyMatrix4(anchorInverse);
      positions.push(local.x, local.y, local.z);
      normals.push(cos, 0, sin);
      for (let slot = 0; slot < 4; slot++) {
        skinIndices.push(sample.si[slot]);
        skinWeights.push(sample.sw[slot]);
      }
    }
  }
  for (let ring = 0; ring < rings - 1; ring++) {
    for (let segment = 0; segment < segments; segment++) {
      const next = (segment + 1) % segments;
      const a = ring * segments + segment;
      const b = ring * segments + next;
      const c = (ring + 1) * segments + segment;
      const d = (ring + 1) * segments + next;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeights, 4));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  const material = new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide });
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = "tee-tube";
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.position.copy(anchor.position);
  mesh.quaternion.copy(anchor.quaternion);
  mesh.scale.copy(anchor.scale);
  mesh.bind(anchor.skeleton, anchor.bindMatrix);
  anchor.parent?.add(mesh);
  return mesh;
}

export function buildBodyGarments(avatar: THREE.Object3D): BodyGarmentSet {
  avatar.updateMatrixWorld(true);
  const meshes = bodyMeshes(avatar);
  if (typeof window !== "undefined") {
    (window as unknown as { __miraveilAllMeshes?: () => unknown }).__miraveilAllMeshes = () => {
      const list: unknown[] = [];
      avatar.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        list.push({
          name: object.name,
          visible: object.visible,
          materials: (Array.isArray(object.material) ? object.material : [object.material]).map((material) => ({
            name: material?.name ?? "",
            visible: material?.visible ?? true,
            hasMap: Boolean((material as THREE.MeshStandardMaterial | undefined)?.map),
          })),
        });
      });
      return list;
    };
    (window as unknown as { __miraveilBodyMeshes?: () => unknown }).__miraveilBodyMeshes = () =>
      meshes.map((mesh) => ({
        name: mesh.name,
        materials: (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((material) => material?.name ?? ""),
        groups: mesh.geometry.groups.length,
        vertices: mesh.geometry.attributes.position?.count ?? 0,
      }));
  }
  const empty: BodyGarmentSet = {
    tee: null,
    jeans: null,
    cargo: null,
    sneakers: null,
    teeTube: null,
    crotchPatch: null,
    cargoPatch: null,
    dispose: () => undefined,
  };
  if (!meshes.length) return empty;

  const neck = bonePoint(avatar, "J_Bip_C_Neck");
  const leftFoot = bonePoint(avatar, "J_Bip_L_Foot");
  const rightFoot = bonePoint(avatar, "J_Bip_R_Foot");
  const ankleY = Math.min(leftFoot?.y ?? 0.08, rightFoot?.y ?? 0.08);
  const neckY = neck?.y ?? 1.45;

  const tee = buildShell(avatar, meshes, {
    region: {
      bones: /Hips|Spine|Chest|Neck|Shoulder|UpperArm|LowerArm/,
      arms: /Shoulder|UpperArm|LowerArm/,
      maxY: neckY - 0.012,
    },
    offset: 0.008,
    color: 0x2b2436,
    roughness: 0.94,
    capBand: { minY: neckY - 0.45, maxY: neckY - 0.02, maxX: 0.2 },
    capPerimeter: 0.9,
  });
  const jeans = buildShell(avatar, meshes, {
    region: { bones: /Hips|UpperLeg|LowerLeg/, minY: ankleY + 0.025 },
    offset: 0.022,
    color: 0x2b3a55,
    roughness: 0.86,
    capBand: { minY: ankleY + 0.2, maxY: neckY - 0.35, maxX: 0.2 },
  });
  const cargo = buildShell(avatar, meshes, {
    region: { bones: /Hips|UpperLeg|LowerLeg/, minY: ankleY + 0.025 },
    offset: 0.026,
    color: 0x6b5a3e,
    roughness: 0.9,
    capBand: { minY: ankleY + 0.2, maxY: neckY - 0.35, maxX: 0.2 },
  });
  const sneakers = buildShell(avatar, meshes, {
    region: { bones: /Foot|Toes|LowerLeg/, maxY: ankleY + 0.15 },
    offset: 0.014,
    color: 0x1a1720,
    roughness: 0.55,
    metalness: 0.05,
  });

  for (const [key, shell] of [
    ["top:tee", tee],
    ["bottom:jeans", jeans],
    ["bottom:cargo", cargo],
    ["shoes:sneakers", sneakers],
  ] as const) {
    if (!shell) continue;
    shell.userData.miraveilGarmentKey = key;
    shell.visible = false;
  }

  const teeTube = buildTorsoTube(avatar, meshes, 0x2b2436, 0.94);
  if (teeTube) {
    teeTube.userData.miraveilGarmentKey = "top:tee";
    teeTube.visible = false;
  }
  const crotchPatch = null;
  const cargoPatch = null;

  return {
    tee,
    jeans,
    cargo,
    sneakers,
    teeTube,
    crotchPatch,
    cargoPatch,
    dispose: () => {
      for (const shell of [tee, jeans, cargo, sneakers, teeTube]) {
        if (!shell) continue;
        shell.removeFromParent();
        shell.geometry.dispose();
        const materials = Array.isArray(shell.material) ? shell.material : [shell.material];
        for (const material of materials) material.dispose();
      }
    },
  };
}
