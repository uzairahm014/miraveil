import * as THREE from "three";

/**
 * Garment fitting.
 *
 * The wardrobe GLBs are authored on one body (Vivi). The other companions have
 * different shoulder, chest, hip and leg shapes, so a garment copied bone for
 * bone either floats, sinks into the skin or tears at a joint.
 *
 * This module measures the avatar's own skin surface and moves each garment
 * vertex onto that surface with a small air gap. It keeps the garment's own
 * topology, UVs, materials, colours and skin weights, so the existing bone
 * retargeting still animates it. Only the rest shape changes.
 */

export type BodySurface = {
  positions: Float32Array;
  normals: Float32Array;
  dominant: Uint16Array;
  boneNames: string[];
  boneRest: Map<string, THREE.Vector3>;
  grid: Map<string, number[]>;
  cell: number;
  count: number;
};

export type FitOptions = {
  /** Minimum air gap between skin and cloth, in metres. */
  offset: number;
  /** Largest air gap kept for loose cloth, in metres. */
  looseness: number;
  /** Vertices farther than this from the skin are treated as a feature. */
  maxPull: number;
};

const FIT_DEFAULTS: FitOptions = { offset: 0.006, looseness: 0.014, maxPull: 0.06 };

function materialName(material: THREE.Material | THREE.Material[] | undefined, index: number): string {
  if (!material) return "";
  if (Array.isArray(material)) return material[index]?.name ?? "";
  return material.name ?? "";
}

/** Vertices that belong to skin material groups. Baked tops, skirts and boots
 * are excluded so the garment is fitted to the body, not to old clothes. */
function skinVertices(mesh: THREE.SkinnedMesh): Set<number> | null {
  const geometry = mesh.geometry;
  const groups = geometry.groups;
  if (!groups.length) return null;
  const keep = new Set<number>();
  const index = geometry.index;
  let found = false;
  for (const group of groups) {
    const name = materialName(mesh.material, group.materialIndex ?? 0);
    if (!/_skin/i.test(name) || /face|eye|lash|brow|mouth/i.test(name)) continue;
    found = true;
    const end = group.start + group.count;
    if (index) {
      for (let cursor = group.start; cursor < end; cursor++) keep.add(index.getX(cursor));
    } else {
      for (let cursor = group.start; cursor < end; cursor++) keep.add(cursor);
    }
  }
  return found ? keep : null;
}

function bodyMeshes(avatar: THREE.Object3D): THREE.SkinnedMesh[] {
  const meshes: THREE.SkinnedMesh[] = [];
  avatar.traverse((object) => {
    if (!(object instanceof THREE.SkinnedMesh)) return;
    if (/hair|face|eye/i.test(object.name ?? "")) return;
    meshes.push(object);
  });
  const named = meshes.filter((mesh) => /body/i.test(mesh.name ?? ""));
  return named.length ? named : meshes;
}

export function sampleBodySurface(avatar: THREE.Object3D): BodySurface | null {
  avatar.updateMatrixWorld(true);
  const meshes = bodyMeshes(avatar);
  if (!meshes.length) return null;
  const skeleton = meshes[0].skeleton;
  const boneNames: string[] = [];
  const boneRest = new Map<string, THREE.Vector3>();
  skeleton.bones.forEach((bone) => {
    boneNames.push(bone.name);
    const point = new THREE.Vector3();
    bone.getWorldPosition(point);
    boneRest.set(bone.name, point);
  });

  const positions: number[] = [];
  const normals: number[] = [];
  const dominants: number[] = [];
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  for (const mesh of meshes) {
    const position = mesh.geometry.attributes.position;
    const normalAttribute = mesh.geometry.attributes.normal;
    const skinIndex = mesh.geometry.attributes.skinIndex;
    const skinWeight = mesh.geometry.attributes.skinWeight;
    if (!position || !skinIndex || !skinWeight) continue;
    const keep = skinVertices(mesh);
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    for (let vertex = 0; vertex < position.count; vertex++) {
      if (keep && !keep.has(vertex)) continue;
      point.fromBufferAttribute(position, vertex).applyMatrix4(mesh.matrixWorld);
      if (normalAttribute) normal.fromBufferAttribute(normalAttribute, vertex).applyMatrix3(normalMatrix).normalize();
      else normal.set(0, 1, 0);
      let best = -1;
      let bestWeight = -1;
      for (let slot = 0; slot < 4; slot++) {
        const weight = skinWeight.getComponent(vertex, slot);
        if (weight > bestWeight) {
          bestWeight = weight;
          best = skinIndex.getComponent(vertex, slot);
        }
      }
      if (best < 0) continue;
      positions.push(point.x, point.y, point.z);
      normals.push(normal.x, normal.y, normal.z);
      dominants.push(best);
    }
  }
  if (!positions.length) return null;

  const cell = 0.03;
  const grid = new Map<string, number[]>();
  for (let index = 0; index < positions.length / 3; index++) {
    const key = `${Math.floor(positions[index * 3] / cell)},${Math.floor(positions[index * 3 + 1] / cell)},${Math.floor(positions[index * 3 + 2] / cell)}`;
    const list = grid.get(key) ?? [];
    list.push(index);
    grid.set(key, list);
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    dominant: new Uint16Array(dominants),
    boneNames,
    boneRest,
    grid,
    cell,
    count: positions.length / 3,
  };
}

function nearestBodyVertex(
  surface: BodySurface,
  point: THREE.Vector3,
  boneName: string | undefined,
  facing: THREE.Vector3,
): number {
  const cx = Math.floor(point.x / surface.cell);
  const cy = Math.floor(point.y / surface.cell);
  const cz = Math.floor(point.z / surface.cell);
  const search = (filterBone: boolean, filterFacing: boolean) => {
    for (let radius = 0; radius <= 7; radius++) {
      let best = -1;
      let bestDistance = Infinity;
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dz = -radius; dz <= radius; dz++) {
            if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) !== radius) continue;
            const list = surface.grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
            if (!list) continue;
            for (const index of list) {
              if (filterBone && boneName && surface.boneNames[surface.dominant[index]] !== boneName) continue;
              if (filterFacing) {
                const nx = surface.normals[index * 3];
                const ny = surface.normals[index * 3 + 1];
                const nz = surface.normals[index * 3 + 2];
                if (nx * facing.x + ny * facing.y + nz * facing.z < 0.15) continue;
              }
              const px = surface.positions[index * 3];
              const py = surface.positions[index * 3 + 1];
              const pz = surface.positions[index * 3 + 2];
              const distance = (point.x - px) ** 2 + (point.y - py) ** 2 + (point.z - pz) ** 2;
              if (distance < bestDistance) {
                bestDistance = distance;
                best = index;
              }
            }
          }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  };
  const attempts: [boolean, boolean][] = [
    [true, true],
    [true, false],
    [false, true],
    [false, false],
  ];
  for (const [filterBone, filterFacing] of attempts) {
    const found = search(filterBone, filterFacing);
    if (found >= 0) return found;
  }
  return -1;
}

function mapBoneName(name: string, surface: BodySurface, garmentRest: Map<string, THREE.Vector3>): string | undefined {
  if (surface.boneNames.includes(name)) return name;
  const point = garmentRest.get(name);
  if (!point) return undefined;
  let best: string | undefined;
  let bestDistance = Infinity;
  for (const [boneName, bonePoint] of surface.boneRest) {
    const distance = point.distanceToSquared(bonePoint);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = boneName;
    }
  }
  return best;
}

function dominantBoneName(mesh: THREE.SkinnedMesh, vertex: number): string {
  const skinIndex = mesh.geometry.attributes.skinIndex;
  const skinWeight = mesh.geometry.attributes.skinWeight;
  if (!skinIndex || !skinWeight) return "";
  let best = -1;
  let bestWeight = -1;
  for (let slot = 0; slot < 4; slot++) {
    const weight = skinWeight.getComponent(vertex, slot);
    if (weight > bestWeight) {
      bestWeight = weight;
      best = skinIndex.getComponent(vertex, slot);
    }
  }
  return best >= 0 ? (mesh.skeleton.bones[best]?.name ?? "") : "";
}

/**
 * Moves every garment vertex onto the avatar skin with a small air gap. The
 * garment keeps its own skin weights, so the existing retargeting animates it.
 */
export function fitGarmentObject(object: THREE.Object3D, surface: BodySurface, options: Partial<FitOptions> = {}): void {
  object.updateMatrixWorld(true);
  const settings = { ...FIT_DEFAULTS, ...options };
  const garmentRest = new Map<string, THREE.Vector3>();
  object.traverse((child) => {
    if (!(child instanceof THREE.Bone)) return;
    const point = new THREE.Vector3();
    child.getWorldPosition(point);
    garmentRest.set(child.name, point);
  });
  const world = new THREE.Vector3();
  const local = new THREE.Vector3();
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const facing = new THREE.Vector3();
  object.traverse((child) => {
    if (!(child instanceof THREE.SkinnedMesh)) return;
    const geometry = child.geometry;
    const position = geometry.attributes.position;
    const normalAttribute = geometry.attributes.normal;
    if (!position) return;
    const inverse = child.matrixWorld.clone().invert();
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(child.matrixWorld);
    for (let vertex = 0; vertex < position.count; vertex++) {
      world.fromBufferAttribute(position, vertex).applyMatrix4(child.matrixWorld);
      if (normalAttribute) facing.fromBufferAttribute(normalAttribute, vertex).applyMatrix3(normalMatrix).normalize();
      else facing.set(0, 1, 0);
      const dominant = dominantBoneName(child, vertex);
      const mapped = mapBoneName(dominant, surface, garmentRest);
      const nearest = nearestBodyVertex(surface, world, mapped, facing);
      if (nearest < 0) continue;
      point.fromArray(surface.positions, nearest * 3);
      normal.fromArray(surface.normals, nearest * 3);
      const distance = world.clone().sub(point).dot(normal);
      if (distance < settings.offset) {
        world.addScaledVector(normal, settings.offset - distance);
      } else if (distance > settings.offset + settings.looseness && distance <= settings.maxPull) {
        world.addScaledVector(normal, -(distance - settings.offset - settings.looseness));
      } else {
        continue;
      }
      local.copy(world).applyMatrix4(inverse);
      position.setXYZ(vertex, local.x, local.y, local.z);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  });
}

/** A point cloud of the body skin, used by the QA fit report. */
export type BodyCloud = {
  positions: Float32Array;
  normals: Float32Array;
  grid: Map<string, number[]>;
  cell: number;
};

export function buildBodyCloud(avatar: THREE.Object3D): BodyCloud | null {
  const surface = sampleBodySurface(avatar);
  if (!surface) return null;
  const toLocal = avatar.matrixWorld.clone().invert();
  const normalToLocal = new THREE.Matrix3().getNormalMatrix(toLocal);
  const positions = new Float32Array(surface.count * 3);
  const normals = new Float32Array(surface.count * 3);
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  for (let index = 0; index < surface.count; index++) {
    point.fromArray(surface.positions, index * 3).applyMatrix4(toLocal);
    normal.fromArray(surface.normals, index * 3).applyMatrix3(normalToLocal).normalize();
    positions[index * 3] = point.x;
    positions[index * 3 + 1] = point.y;
    positions[index * 3 + 2] = point.z;
    normals[index * 3] = normal.x;
    normals[index * 3 + 1] = normal.y;
    normals[index * 3 + 2] = normal.z;
  }
  const cell = 0.03;
  const grid = new Map<string, number[]>();
  for (let index = 0; index < positions.length / 3; index++) {
    const key = `${Math.floor(positions[index * 3] / cell)},${Math.floor(positions[index * 3 + 1] / cell)},${Math.floor(positions[index * 3 + 2] / cell)}`;
    const list = grid.get(key) ?? [];
    list.push(index);
    grid.set(key, list);
  }
  return { positions, normals, grid, cell };
}

function nearestCloudPoint(cloud: BodyCloud, point: THREE.Vector3): number {
  const cx = Math.floor(point.x / cloud.cell);
  const cy = Math.floor(point.y / cloud.cell);
  const cz = Math.floor(point.z / cloud.cell);
  for (let radius = 0; radius <= 7; radius++) {
    let best = -1;
    let bestDistance = Infinity;
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dz = -radius; dz <= radius; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) !== radius) continue;
          const list = cloud.grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
          if (!list) continue;
          for (const index of list) {
            const px = cloud.positions[index * 3];
            const py = cloud.positions[index * 3 + 1];
            const pz = cloud.positions[index * 3 + 2];
            const distance = (point.x - px) ** 2 + (point.y - py) ** 2 + (point.z - pz) ** 2;
            if (distance < bestDistance) {
              bestDistance = distance;
              best = index;
            }
          }
        }
      }
    }
    if (best >= 0) return best;
  }
  return -1;
}

export type FitMeasurement = {
  vertices: number;
  penetrating: number;
  maxPenetration: number;
  floating: number;
  maxGap: number;
};

/** Counts vertices that sit inside the skin or far off it. */
export function measureGarmentFit(mesh: THREE.Mesh, cloud: BodyCloud, avatar: THREE.Object3D): FitMeasurement {
  const position = mesh.geometry.attributes.position;
  if (!position) return { vertices: 0, penetrating: 0, maxPenetration: 0, floating: 0, maxGap: 0 };
  const step = Math.max(1, Math.floor(position.count / 3500));
  const world = new THREE.Vector3();
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  let vertices = 0;
  let penetrating = 0;
  let floating = 0;
  let maxPenetration = 0;
  let maxGap = 0;
  for (let vertex = 0; vertex < position.count; vertex += step) {
    if (mesh instanceof THREE.SkinnedMesh) mesh.getVertexPosition(vertex, world);
    else world.fromBufferAttribute(position, vertex);
    mesh.localToWorld(world);
    avatar.worldToLocal(world);
    const nearest = nearestCloudPoint(cloud, world);
    if (nearest < 0) continue;
    point.fromArray(cloud.positions, nearest * 3);
    normal.fromArray(cloud.normals, nearest * 3);
    const distance = world.clone().sub(point).dot(normal);
    vertices += 1;
    if (distance < -0.004) {
      penetrating += 1;
      maxPenetration = Math.max(maxPenetration, -distance);
    }
    if (distance > 0.03) {
      floating += 1;
      maxGap = Math.max(maxGap, distance);
    }
  }
  return { vertices, penetrating, maxPenetration, floating, maxGap };
}
