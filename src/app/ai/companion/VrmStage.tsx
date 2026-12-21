"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildProceduralGarments, disposeProceduralGarments, type ProceduralGarments } from "./proceduralGarments";
import { buildBodyCloud, measureGarmentFit, sampleBodySurface, type BodyCloud, type BodySurface } from "./garmentFit";
import { buildBodyGarments, type BodyGarmentSet } from "./bodyGarments";
import { roomItem, type RoomPlacement } from "@/lib/companionCatalog";

export type VrmExpression =
  | "neutral"
  | "smile"
  | "softSmile"
  | "blush"
  | "surprised"
  | "shy"
  | "sleep"
  | "happy"
  | "relaxed"
  | "sad"
  | "angry";
export type VrmMotion = "idle" | "walk" | "sit" | "sleep" | "eat" | "window" | "phone" | "wave";
export type TimeOfDay = "morning" | "day" | "evening" | "night";

const MOTION_CYCLE: { state: VrmMotion; duration: number; x: number; z: number }[] = [
  { state: "idle", duration: 4, x: 0, z: 0 },
  { state: "walk", duration: 2.4, x: 0.65, z: -1.25 },
  { state: "window", duration: 5, x: 0.65, z: -1.25 },
  { state: "walk", duration: 2.4, x: -0.3, z: -0.3 },
  { state: "eat", duration: 5, x: -0.45, z: -0.72 },
  { state: "walk", duration: 2.4, x: -0.45, z: -0.72 },
  { state: "sit", duration: 5, x: -0.45, z: -0.72 },
  { state: "walk", duration: 2.4, x: 0, z: 0 },
  { state: "wave", duration: 3, x: 0, z: 0 },
  { state: "walk", duration: 2.4, x: 1.55, z: -1.1 },
  { state: "sleep", duration: 7, x: 1.55, z: -1.1 },
  { state: "walk", duration: 2.4, x: 0, z: 0 },
  { state: "phone", duration: 5, x: 0, z: 0 },
  { state: "idle", duration: 4, x: 0, z: 0 },
];

const GARMENT_URLS = {
  top: {
    tee: "/models/garments/top-tee.glb",
    hoodie: "/models/garments/top-hoodie.glb",
    jacket: "/models/garments/top-jacket.glb",
    cardigan: "/models/garments/top-cardigan.glb",
  },
  bottom: {
    jeans: "/models/garments/bottom-jeans.glb",
    skirt: "/models/garments/bottom-skirt.glb",
    cargo: "/models/garments/bottom-cargo.glb",
  },
  dress: {
    dress: "/models/garments/dress.glb",
    slip: "/models/garments/dress-slip.glb",
  },
  shoes: {
    sneakers: "/models/garments/shoes-sneakers.glb",
    boots: "/models/garments/shoes-boots.glb",
    loafers: "/models/garments/shoes-loafers.glb",
  },
  hair: {
    bob: "/models/garments/hair-bob.glb",
    long: "/models/garments/hair-long.glb",
    twin: "/models/garments/hair-twin.glb",
  },
} as const;

export const MOTION_LABEL: Record<VrmMotion, string> = {
  idle: "idle",
  walk: "walking",
  sit: "sitting",
  sleep: "sleeping",
  eat: "eating",
  window: "at the window",
  phone: "on the phone",
  wave: "waving",
};

// The hour changes what she does, not only the light. Morning is breakfast,
// day is a walk, evening is the window, and night is sleep.
const TIME_MOTION: Record<TimeOfDay, VrmMotion> = {
  morning: "eat",
  day: "walk",
  evening: "window",
  // She stands, idles and breathes at night. The old lying pose read as a
  // blob over the mattress because the body only rotated flat without limb
  // placement. Sleep motion stays available from the activity controls.
  night: "idle",
};

export type VrmAppearance = {
  hairColor?: string;
  eyeColor?: string;
  outfitColor?: string;
};

const ROOM_PALETTES = {
  loft: {
    floorBase: "#120d1d", floorA: "#1a1328", floorB: "#160f22",
    wallA: "#211a36", wallB: "#0d0a18",
    rugA: "#2a1b46", rugB: "#171025", rugC: "#0a0712",
    skyA: "#101a3f", skyB: "#2b1a52", skyC: "#06060f",
    window: "#67e8f9", rim: 0x22d3ee, fill: 0xa855f7,
    hemiSky: 0xbfd4ff, hemiGround: 0x1b1029,
  },
  garden: {
    floorBase: "#0e1710", floorA: "#142318", floorB: "#101c14",
    wallA: "#12251a", wallB: "#07110b",
    rugA: "#1d3326", rugB: "#12251a", rugC: "#08130d",
    skyA: "#071a18", skyB: "#12352b", skyC: "#030a08",
    window: "#86efac", rim: 0x34d399, fill: 0xfbbf24,
    hemiSky: 0xd9f99d, hemiGround: 0x0b1f14,
  },
  arcade: {
    floorBase: "#100a1f", floorA: "#1a1030", floorB: "#140c26",
    wallA: "#241044", wallB: "#08040f",
    rugA: "#3b0f52", rugB: "#210b33", rugC: "#0d0518",
    skyA: "#1a0638", skyB: "#4c1d95", skyC: "#05020c",
    window: "#f472b6", rim: 0xf472b6, fill: 0x22d3ee,
    hemiSky: 0xf0abfc, hemiGround: 0x120718,
  },
} as const;

function tintAvatar(vrm: VrmCore, appearance: VrmAppearance) {
  vrm.scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      const name = material.name || "";
      const color = (material as THREE.MeshStandardMaterial).color;
      if (!(color instanceof THREE.Color)) continue;
      if (appearance.hairColor && /_HAIR/i.test(name)) color.set(appearance.hairColor);
      if (appearance.eyeColor && /EyeIris|EyeExtra/i.test(name)) color.set(appearance.eyeColor);
      if (appearance.outfitColor && /_CLOTH/i.test(name)) color.set(appearance.outfitColor);
    }
  });
}

type VrmCore = {
  scene: THREE.Group;
  update: (delta: number) => void;
  expressionManager?: {
    setValue: (name: string, value: number) => void;
    getExpression?: (name: string) => unknown;
  };
  humanoid?: {
    getNormalizedBoneNode: (name: string) => THREE.Object3D | null;
    update?: () => void;
  };
  lookAt?: { target?: THREE.Object3D | null };
};

// Targets are normalized blendshape weights. They are eased every frame, so
// a picked expression, a reaction and sleep all blend instead of popping.
const EXPRESSION_TARGETS: Record<VrmExpression, Record<string, number>> = {
  neutral: {},
  smile: { happy: 0.72 },
  softSmile: { relaxed: 0.58, happy: 0.18 },
  blush: { happy: 0.28, relaxed: 0.2 },
  surprised: { surprised: 0.86 },
  shy: { relaxed: 0.7, happy: 0.14 },
  sleep: { relaxed: 0.6 },
  happy: { happy: 0.72 },
  relaxed: { relaxed: 0.58, happy: 0.18 },
  sad: { sad: 0.7 },
  angry: { angry: 0.65 },
};

const EXPRESSION_BLUSH: Record<VrmExpression, number> = {
  neutral: 0.05,
  smile: 0.16,
  softSmile: 0.12,
  blush: 0.92,
  surprised: 0.1,
  shy: 0.74,
  sleep: 0,
  happy: 0.16,
  relaxed: 0.12,
  sad: 0.05,
  angry: 0.2,
};

const TIME_PALETTES: Record<TimeOfDay, {
  background: string;
  floor: string;
  wall: string;
  key: number;
  keyIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rim: number;
  rimIntensity: number;
  window: number;
  windowIntensity: number;
  exposure: number;
  city: number;
}> = {
  morning: {
    background: "#6e7a86", floor: "#f0d5bd", wall: "#ffe8d2", key: 0xffe2bd, keyIntensity: 2.7,
    hemiSky: 0xffe8d1, hemiGround: 0x5d463d, hemiIntensity: 2.0, rim: 0xffb27a, rimIntensity: 4,
    window: 0xffd5ad, windowIntensity: 7, exposure: 1.18, city: 0.38,
  },
  day: {
    background: "#7895b2", floor: "#e8edf4", wall: "#e9f3ff", key: 0xfff8e8, keyIntensity: 3.3,
    hemiSky: 0xd9efff, hemiGround: 0x4b5262, hemiIntensity: 2.5, rim: 0x9ddcff, rimIntensity: 3.3,
    window: 0xd2efff, windowIntensity: 9, exposure: 1.12, city: 0.5,
  },
  evening: {
    background: "#342034", floor: "#c49b91", wall: "#f0b7a0", key: 0xffc08a, keyIntensity: 2.4,
    hemiSky: 0xffd1bb, hemiGround: 0x35203b, hemiIntensity: 1.8, rim: 0xf472b6, rimIntensity: 6,
    window: 0xff9e76, windowIntensity: 7, exposure: 1.1, city: 0.72,
  },
  night: {
    background: "#0d1024", floor: "#ffffff", wall: "#ffffff", key: 0xd6e4ff, keyIntensity: 2.1,
    hemiSky: 0xbfd4ff, hemiGround: 0x1b1029, hemiIntensity: 1.45, rim: 0x8b5cf6, rimIntensity: 6,
    window: 0x67e8f9, windowIntensity: 4.5, exposure: 1.02, city: 0.9,
  },
};

function getLocalHour() {
  if (typeof window === "undefined") return new Date().getHours();
  const override = Number(new URLSearchParams(window.location.search).get("hour"));
  if (Number.isFinite(override) && override >= 0 && override <= 23) return override;
  return new Date().getHours();
}

function timeOfDayFor(hour: number): TimeOfDay {
  if (hour >= 5 && hour < 11) return "morning";
  if (hour >= 11 && hour < 17) return "day";
  if (hour >= 17 && hour < 22) return "evening";
  return "night";
}

function buildRoomItem(id: string, palette: (typeof ROOM_PALETTES)[keyof typeof ROOM_PALETTES]): THREE.Group {
  const group = new THREE.Group();
  const mat = (color: number, roughness = 0.8) => new THREE.MeshStandardMaterial({ color, roughness });
  const box = (w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  if (id === "sofa") {
    box(0.95, 0.22, 0.55, 0x3b2a5c, 0, 0.22, 0);
    box(0.95, 0.5, 0.12, 0x2b1d44, 0, 0.48, -0.24);
    box(0.12, 0.35, 0.55, 0x2b1d44, -0.44, 0.4, 0);
    box(0.12, 0.35, 0.55, 0x2b1d44, 0.44, 0.4, 0);
    box(0.4, 0.1, 0.4, 0x5b4a78, -0.22, 0.36, 0.02);
    box(0.4, 0.1, 0.4, 0x5b4a78, 0.22, 0.36, 0.02);
  } else if (id === "bed") {
    box(1.1, 0.22, 1.8, 0x241a33, 0, 0.16, 0);
    box(1.02, 0.18, 1.7, 0x3b2a5c, 0, 0.34, 0);
    box(0.55, 0.12, 0.3, 0x6b5a88, 0, 0.46, -0.68);
    const bedBlanket = box(1.02, 0.08, 0.8, 0x4c3570, 0, 0.45, 0.35);
    bedBlanket.name = "bed-blanket";
  } else if (id === "desk") {
    box(1.2, 0.06, 0.55, 0x2a1c33, 0, 0.76, 0);
    for (const x of [-0.52, 0.52]) for (const z of [-0.2, 0.2]) box(0.05, 0.76, 0.05, 0x17121f, x, 0.38, z);
    box(0.55, 0.34, 0.04, 0x101018, 0, 1.02, -0.12);
    box(0.48, 0.27, 0.02, 0x1b2a4a, 0, 1.02, -0.09);
  } else if (id === "chair") {
    box(0.55, 0.08, 0.5, 0x3a2a4d, 0, 0.44, 0);
    box(0.55, 0.55, 0.07, 0x3a2a4d, 0, 0.72, -0.24);
    for (const x of [-0.2, 0.2]) for (const z of [-0.16, 0.16]) box(0.05, 0.44, 0.05, 0x17121f, x, 0.22, z);
  } else if (id === "table") {
    box(0.6, 0.06, 0.45, 0x2a1c33, 0, 0.7, 0);
    for (const x of [-0.22, 0.22]) for (const z of [-0.15, 0.15]) box(0.045, 0.7, 0.045, 0x17121f, x, 0.35, z);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.07, 0.07, 16), mat(0xf4f1e8, 0.45));
    bowl.position.set(0, 0.77, 0);
    group.add(bowl);
  } else if (id === "gaming") {
    box(1.25, 0.06, 0.55, 0x1d1828, 0, 0.76, 0);
    for (const x of [-0.55, 0.55]) for (const z of [-0.2, 0.2]) box(0.05, 0.76, 0.05, 0x0d0b12, x, 0.38, z);
    box(0.85, 0.42, 0.04, 0x0b0b12, 0, 1.06, -0.12);
    box(0.76, 0.34, 0.02, palette.fill, 0, 1.06, -0.09);
    box(0.18, 0.42, 0.35, 0x15121f, 0.5, 0.22, 0.05);
    box(0.14, 0.3, 0.01, palette.rim, 0.5, 0.24, 0.23);
    box(0.45, 0.03, 0.16, 0x2a2438, 0, 0.8, 0.1);
  } else if (id === "peripherals") {
    box(0.45, 0.03, 0.16, 0x2a2438, 0, 0.8, 0);
    box(0.08, 0.04, 0.12, 0x1a1724, 0.3, 0.8, 0.02);
    box(0.16, 0.18, 0.12, 0x1a1724, -0.28, 0.84, 0.02);
  } else if (id === "petbed") {
    const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.12, 20), mat(0x5b4a78, 0.95));
    bed.position.y = 0.08;
    group.add(bed);
    const cat = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), mat(0x1a1520, 0.9));
    cat.scale.set(1.2, 0.7, 1);
    cat.position.set(0, 0.18, 0);
    group.add(cat);
    for (const x of [-0.06, 0.06]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.07, 4), mat(0x1a1520, 0.9));
      ear.position.set(x, 0.28, 0.02);
      group.add(ear);
    }
  } else if (id === "crib") {
    box(0.8, 0.12, 1.1, 0x3b2a5c, 0, 0.35, 0);
    box(0.75, 0.1, 1.0, 0x6b5a88, 0, 0.44, 0);
    for (const x of [-0.38, 0.38]) for (const z of [-0.5, 0.5]) box(0.05, 0.7, 0.05, 0x241a33, x, 0.35, z);
    box(0.8, 0.04, 0.04, 0x241a33, 0, 0.68, -0.5);
    box(0.8, 0.04, 0.04, 0x241a33, 0, 0.68, 0.5);
  } else if (id === "plant") {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.2, 12), mat(0x2a1c33, 0.7));
    pot.position.y = 0.1;
    group.add(pot);
    for (let i = 0; i < 5; i++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), mat(0x2f6b4f, 0.9));
      leaf.scale.set(0.5, 1.4, 0.5);
      leaf.position.set(Math.cos(i * 1.3) * 0.1, 0.3 + i * 0.04, Math.sin(i * 1.3) * 0.1);
      leaf.rotation.z = Math.cos(i) * 0.4;
      group.add(leaf);
    }
  } else if (id === "lamp") {
    box(0.04, 1.2, 0.04, 0x17121f, 0, 0.6, 0);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.28, 16, 1, true), mat(0xf4e6c8, 0.6));
    shade.position.y = 1.25;
    group.add(shade);
    const light = new THREE.PointLight(palette.window, 2.2, 3);
    light.position.set(0, 1.2, 0);
    group.add(light);
  } else if (id === "poster") {
    box(0.55, 0.75, 0.03, 0x17121f, 0, 1.55, 0);
    box(0.48, 0.68, 0.01, palette.fill, 0, 1.55, 0.02);
  } else if (id === "rug") {
    const rug = new THREE.Mesh(new THREE.CircleGeometry(0.8, 32), mat(0x2a1b46, 0.98));
    rug.rotation.x = -Math.PI / 2;
    rug.position.y = 0.012;
    group.add(rug);
  } else if (id === "arcade") {
    box(0.6, 1.5, 0.45, 0x1a1030, 0, 0.75, 0);
    box(0.5, 0.38, 0.02, 0x0b0b12, 0, 1.2, 0.23);
    box(0.44, 0.3, 0.01, palette.rim, 0, 1.2, 0.25);
    box(0.5, 0.08, 0.25, 0x2a1b46, 0, 0.95, 0.25);
    box(0.08, 0.04, 0.04, 0xf472b6, -0.1, 0.98, 0.3);
    box(0.08, 0.04, 0.04, 0x22d3ee, 0.1, 0.98, 0.3);
  }
  return group;
}

type RoomPalette = (typeof ROOM_PALETTES)[keyof typeof ROOM_PALETTES];

/** Rebuilds placed furniture without touching the avatar, camera or room shell. */
function fillShopFurniture(group: THREE.Group, layout: RoomPlacement[], palette: RoomPalette) {
  for (const child of [...group.children]) {
    group.remove(child);
    child.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) material.dispose();
    });
  }
  for (const placement of layout) {
    const item = roomItem(placement.itemId);
    if (!item) continue;
    const placed = buildRoomItem(item.id, palette);
    placed.position.set(placement.x, 0, placement.z);
    placed.rotation.y = placement.rotation;
    group.add(placed);
  }
}

function geometrySignature(geometry: THREE.BufferGeometry) {
  return Object.keys(geometry.attributes)
    .sort()
    .map((name) => `${name}:${geometry.attributes[name].itemSize}:${geometry.attributes[name].normalized ? 1 : 0}`)
    .join("|");
}

function sameMatrix(a: THREE.Matrix4, b: THREE.Matrix4) {
  return a.elements.every((value, index) => Math.abs(value - b.elements[index]) < 1e-5);
}

/** Merge static room boxes that share a material. This keeps the room exactly
 * the same while removing a draw call for every leg, bar and trim piece. */
function mergeStaticMeshes(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map<string, THREE.Mesh[]>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object instanceof THREE.SkinnedMesh) return;
    if (!object.visible) return;
    if (Array.isArray(object.material) || !(object.material instanceof THREE.MeshStandardMaterial)) return;
    if (object.material.transparent || object.material.opacity < 1) return;
    if (object.userData.dynamic) return;
    if (Object.keys(object.geometry.morphAttributes).length) return;
    const key = `${object.material.uuid}|${geometrySignature(object.geometry)}|${object.castShadow ? 1 : 0}|${object.receiveShadow ? 1 : 0}`;
    const list = groups.get(key) ?? [];
    list.push(object);
    groups.set(key, list);
  });
  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue;
    const geometries = meshes.map((mesh) => mesh.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, mesh.matrixWorld)));
    const merged = mergeGeometries(geometries, false);
    for (const geometry of geometries) geometry.dispose();
    if (!merged) continue;
    const first = meshes[0];
    const firstMaterial = first.material as THREE.Material;
    const mesh = new THREE.Mesh(merged, firstMaterial);
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    mesh.visible = first.visible;
    mesh.layers.mask = first.layers.mask;
    mesh.renderOrder = first.renderOrder;
    mesh.name = `merged-${firstMaterial.name || "room"}`;
    root.add(mesh);
    for (const original of meshes) original.parent?.remove(original);
  }
}

/** Merge skinned hair and clothing meshes that already share one skeleton and
 * one material. Vertex positions, skin weights and materials are unchanged. */
function mergeSkinnedByMaterial(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const identity = new THREE.Matrix4();
  const groups = new Map<string, THREE.SkinnedMesh[]>();
  root.traverse((object) => {
    if (!(object instanceof THREE.SkinnedMesh) || !object.skeleton) return;
    if (!object.visible) return;
    if (Array.isArray(object.material) || !object.material || object.material.transparent) return;
    if (!object.matrix.equals(identity)) return;
    if (Object.keys(object.geometry.morphAttributes).length) return;
    const key = [object.skeleton.uuid, object.material.uuid, object.parent?.uuid, geometrySignature(object.geometry)].join("|");
    const list = groups.get(key) ?? [];
    list.push(object);
    groups.set(key, list);
  });
  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue;
    const first = meshes[0];
    if (!meshes.every((mesh) => sameMatrix(mesh.bindMatrix, first.bindMatrix) && sameMatrix(mesh.bindMatrixInverse, first.bindMatrixInverse))) continue;
    const merged = mergeGeometries(meshes.map((mesh) => mesh.geometry), false);
    if (!merged) continue;
    const firstMaterial = first.material as THREE.Material;
    const mesh = new THREE.SkinnedMesh(merged, firstMaterial);
    mesh.name = `merged-${firstMaterial.name || "skinned"}`;
    mesh.bind(first.skeleton, first.bindMatrix);
    mesh.bindMatrixInverse.copy(first.bindMatrixInverse);
    mesh.frustumCulled = false;
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    mesh.visible = first.visible;
    mesh.layers.mask = first.layers.mask;
    mesh.renderOrder = first.renderOrder;
    first.parent?.add(mesh);
    for (const original of meshes) original.parent?.remove(original);
  }
}

export default function VrmStage({
  url,
  expression,
  blush,
  name,
  appearance,
  roomTheme,
  accessory,
  hairStyle,
  outfitStyle,
  top,
  bottom,
  dress,
  shoes,
  roomItems,
  reactionSignal,
  activitySignal,
  sleeping = false,
  onError,
  onMotionState,
  onTimeOfDay,
}: {
  url: string;
  expression: VrmExpression;
  blush: number;
  name: string;
  appearance?: VrmAppearance;
  roomTheme?: string;
  accessory?: string;
  hairStyle?: string;
  outfitStyle?: string;
  top?: string;
  bottom?: string;
  dress?: string;
  shoes?: string;
  roomItems?: RoomPlacement[];
  reactionSignal?: number;
  activitySignal?: number;
  sleeping?: boolean;
  onError?: (message: string) => void;
  onMotionState?: (state: VrmMotion) => void;
  onTimeOfDay?: (time: TimeOfDay) => void;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const vrmRef = useRef<VrmCore | null>(null);
  const expressionRef = useRef(expression);
  const blushRef = useRef(blush);
  const appearanceRef = useRef(appearance);
  const accessoryRef = useRef(accessory);
  const hairStyleRef = useRef(hairStyle);
  const outfitStyleRef = useRef(outfitStyle);
  const topRef = useRef(top);
  const bottomRef = useRef(bottom);
  const dressRef = useRef(dress);
  const shoesRef = useRef(shoes);
  const roomItemsRef = useRef(roomItems);
  const reactionRef = useRef(reactionSignal ?? 0);
  const activityRef = useRef(activitySignal ?? 0);
  const sleepingRef = useRef(sleeping);
  sleepingRef.current = sleeping;
  const timeCallbackRef = useRef(onTimeOfDay);
  const shopFurnitureRef = useRef<THREE.Group | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const bodyCloudRef = useRef<BodyCloud | null>(null);
  const bodySurfaceRef = useRef<BodySurface | null>(null);
  const bodyGarmentsRef = useRef<BodyGarmentSet | null>(null);
  const motionCallbackRef = useRef(onMotionState);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  expressionRef.current = expression;
  blushRef.current = blush;
  appearanceRef.current = appearance;
  accessoryRef.current = accessory;
  hairStyleRef.current = hairStyle;
  outfitStyleRef.current = outfitStyle;
  topRef.current = top;
  bottomRef.current = bottom;
  dressRef.current = dress;
  shoesRef.current = shoes;
  roomItemsRef.current = roomItems;
  reactionRef.current = reactionSignal ?? 0;
  activityRef.current = activitySignal ?? 0;
  timeCallbackRef.current = onTimeOfDay;
  motionCallbackRef.current = onMotionState;

  useEffect(() => {
    setReady(false);
    setFailed(null);
    const host = mount.current;
    if (!host) return;

    let disposed = false;
    let frame = 0;
    let nextBlinkAt = performance.now() + 2400;
    let blinkClosingAt = 0;
    let blinkBlend = 0;
    let lastReactionSignal = reactionRef.current;
    let lastActivitySignal = activityRef.current;
    let lastActivity = performance.now();
    let greetingUntil = 0;
    let reactionUntil = 0;
    let nextGlanceAt = performance.now() + 6000;
    let glanceUntil = 0;
    let glanceX = 0;
    const baseWardrobe: { mesh: THREE.Mesh; part: "hair" | "tops" | "bottoms" | "shoes" }[] = [];
    const baseMaterials: { material: THREE.Material; part: "hair" | "tops" | "bottoms" | "shoes" }[] = [];
    const bodyMaterialMaps = new Map<THREE.MeshStandardMaterial, { map: THREE.Texture | null; color: THREE.Color }>();
    const baseHairMaterials: { material: THREE.MeshStandardMaterial; opacity: number; transparent: boolean; depthWrite: boolean; colorWrite: boolean }[] = [];
    const shoeGroups = new Map<THREE.Mesh, { groups: { start: number; count: number; materialIndex?: number }[]; indices: number[] }>();
    const garmentRoot = new THREE.Group();
    garmentRoot.name = "garment-root";
    const garmentCache = new Map<string, THREE.Object3D>();
    const garmentSkins = new Map<string, THREE.Bone[]>();
    const garmentPending = new Set<string>();
    const garmentRestPositions = new Map<string, Map<string, THREE.Vector3>>();
    const garmentBoneMaps = new Map<string, Map<string, THREE.Object3D>>();
    let avatarRestPositions: Map<string, THREE.Vector3> | null = null;
    let sleepBlanket: THREE.Group | null = null;
    new GLTFLoader().load("/models/garments/sleep-blanket.glb", (gltf) => {
      if (disposed) return;
      sleepBlanket = gltf.scene;
      sleepBlanket.visible = false;
      // The blanket is authored as a flat slab above its own origin. Place it
      // over the body on the mattress, from the chest to the feet.
      sleepBlanket.position.set(1.55, 0.36, -1.18);
      sleepBlanket.scale.set(1.5, 1.5, 0.72);
      scene.add(sleepBlanket);
    });
    const loadGarment = (key: string, url: string) => {
      if (garmentCache.has(key) || garmentPending.has(key)) return;
      garmentPending.add(key);
      new GLTFLoader().load(
        url,
        (gltf) => {
          if (disposed) return;
          const object = gltf.scene;
          object.name = key;
          object.traverse((child) => {
            child.frustumCulled = false;
            if (child instanceof THREE.Mesh) {
              child.castShadow = true;
              child.receiveShadow = true;
            }
          });
          object.visible = false;
          object.updateMatrixWorld(true);
          object.traverse((child) => {
            if (child instanceof THREE.Mesh) child.userData.miraveilGarmentKey = key;
          });
          const restPositions = new Map<string, THREE.Vector3>();
          object.traverse((child) => {
            if (child instanceof THREE.Bone) {
              const point = new THREE.Vector3();
              child.getWorldPosition(point);
              restPositions.set(child.name, point);
            }
          });
          garmentRestPositions.set(key, restPositions);
          const skinned = object.getObjectByProperty("isSkinnedMesh", true) as THREE.SkinnedMesh | undefined;
          if (skinned) {
            scene.add(object);
            garmentSkins.set(key, skinned.skeleton.bones);
          } else {
            garmentRoot.add(object);
          }
          garmentCache.set(key, object);
          garmentPending.delete(key);
        },
        undefined,
        () => {
          garmentPending.delete(key);
          onError?.(`The ${key.replace(":", " ")} garment could not load.`);
        },
      );
    };
    const palette = ROOM_PALETTES[(roomTheme as keyof typeof ROOM_PALETTES) ?? "loft"] ?? ROOM_PALETTES.loft;
    const scene = new THREE.Scene();
    sceneRef.current = scene;
    const legCovers = new THREE.Group();
    const legCoverMaterial = new THREE.MeshStandardMaterial({ color: "#f2d6c8", roughness: 0.85 });
    for (const side of [-1, 1]) {
      const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.5, 16), legCoverMaterial);
      cover.position.set(side * 0.1, 0.3, 0);
      legCovers.add(cover);
    }
    legCovers.visible = false;
    scene.add(legCovers);
    // Room shot: 1.5 m high, 2.6 m from her, aimed at her chest (1.15 m).
    // A 40 degree vertical field of view shows 1.89 m at that distance, so a
    // 1.66 m character fits with space above her head and below her feet.
    const CAMERA_FOV = 40;
    const CAMERA_POSITION = new THREE.Vector3(0, 1.5, 2.6);
    const CAMERA_TARGET = new THREE.Vector3(0, 1.15, 0);
    const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.01, 30);
    camera.position.copy(CAMERA_POSITION);
    camera.lookAt(CAMERA_TARGET);

    const lowPower = typeof window !== "undefined" && window.matchMedia("(max-width: 700px)").matches;
    const initialHour = getLocalHour();
    let timeState = timeOfDayFor(initialHour);
    let lastTimeCheck = performance.now();
    timeCallbackRef.current?.(timeState);
    const renderer = new THREE.WebGLRenderer({
      antialias: !lowPower,
      alpha: false,
      powerPreference: "high-performance",
    });
    const maxScale = Math.min(lowPower ? 1.15 : 1.75, 2, window.devicePixelRatio);
    let qualityScale = maxScale;
    let qualityFrames = 0;
    let qualityLow = 0;
    let qualitySince = performance.now();
    const qualityWarmupUntil = performance.now() + 6000;
    renderer.setPixelRatio(qualityScale);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !lowPower;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    host.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(palette.hemiSky, palette.hemiGround, lowPower ? 1.35 : 1.6);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff1e0, 2.2);
    key.position.set(1.8, 3.2, 2.4);
    key.castShadow = !lowPower;
    key.shadow.mapSize.set(512, 512);
    key.shadow.bias = -0.001;
    scene.add(key);
    const rim = new THREE.PointLight(palette.rim, 5.5, 6);
    rim.position.set(-1.8, 1.6, -0.8);
    scene.add(rim);

    // The room is built from real textured geometry, so the avatar stands in a
    // place instead of floating on a flat backdrop. Every surface is original.
    const makeTexture = (
      width: number,
      height: number,
      draw: (context: CanvasRenderingContext2D, w: number, h: number) => void,
      repeatX = 1,
      repeatY = 1,
    ) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (context) draw(context, width, height);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(repeatX, repeatY);
      texture.anisotropy = 4;
      return texture;
    };

    const floorTexture = makeTexture(
      512,
      512,
      (context, width, height) => {
        context.fillStyle = palette.floorBase;
        context.fillRect(0, 0, width, height);
        const plank = height / 8;
        for (let row = 0; row < 8; row++) {
          context.fillStyle = row % 2 ? palette.floorA : palette.floorB;
          context.fillRect(0, row * plank, width, plank - 2);
          context.strokeStyle = "rgba(0,0,0,0.45)";
          context.beginPath();
          context.moveTo(0, row * plank);
          context.lineTo(width, row * plank);
          context.stroke();
          for (let grain = 0; grain < 18; grain++) {
            context.strokeStyle = `rgba(255,255,255,${0.012 + Math.random() * 0.018})`;
            context.beginPath();
            const y = row * plank + Math.random() * plank;
            context.moveTo(0, y);
            context.bezierCurveTo(width * 0.3, y + 1, width * 0.7, y - 1, width, y);
            context.stroke();
          }
        }
      },
      2,
      2,
    );

    const wallTexture = makeTexture(256, 256, (context, width, height) => {
      const gradient = context.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, palette.wallA);
      gradient.addColorStop(1, palette.wallB);
      context.fillStyle = gradient;
      context.fillRect(0, 0, width, height);
      for (let dot = 0; dot < 400; dot++) {
        context.fillStyle = `rgba(255,255,255,${Math.random() * 0.025})`;
        context.fillRect(Math.random() * width, Math.random() * height, 1, 1);
      }
    }, 2, 1);

    const cityTexture = makeTexture(512, 512, (context, width, height) => {
      const sky = context.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, palette.skyA);
      sky.addColorStop(0.55, palette.skyB);
      sky.addColorStop(1, palette.skyC);
      context.fillStyle = sky;
      context.fillRect(0, 0, width, height);
      context.fillStyle = "rgba(255,255,255,0.7)";
      for (let star = 0; star < 70; star++) context.fillRect(Math.random() * width, Math.random() * height * 0.45, 1.5, 1.5);

      if (roomTheme === "garden") {
        context.fillStyle = "rgba(240,253,244,0.9)";
        context.beginPath();
        context.arc(width * 0.78, height * 0.2, 34, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = "rgba(6,20,12,0.95)";
        for (let tree = 0; tree < 12; tree++) {
          const x = tree * 48 + Math.random() * 18;
          const top = height * 0.55 + Math.random() * 40;
          context.beginPath();
          context.moveTo(x, height);
          context.lineTo(x + 22, top);
          context.lineTo(x + 44, height);
          context.closePath();
          context.fill();
        }
        context.strokeStyle = "rgba(253,224,71,0.8)";
        context.lineWidth = 1.5;
        context.beginPath();
        context.moveTo(0, height * 0.38);
        context.bezierCurveTo(width * 0.3, height * 0.5, width * 0.7, height * 0.3, width, height * 0.44);
        context.stroke();
        for (let light = 0; light < 16; light++) {
          context.fillStyle = "rgba(253,224,71,0.9)";
          context.beginPath();
          context.arc(light * 32 + 12, height * 0.4 + Math.sin(light) * 14, 2.2, 0, Math.PI * 2);
          context.fill();
        }
        return;
      }

      if (roomTheme === "arcade") {
        context.strokeStyle = "rgba(244,114,182,0.35)";
        context.lineWidth = 1;
        for (let x = 0; x < width; x += 32) {
          context.beginPath();
          context.moveTo(x, height);
          context.lineTo(width / 2, height * 0.36);
          context.stroke();
        }
        for (let y = height * 0.36; y < height; y += 26) {
          context.beginPath();
          context.moveTo(0, y);
          context.lineTo(width, y);
          context.stroke();
        }
        for (let sign = 0; sign < 8; sign++) {
          context.fillStyle = sign % 2 ? "rgba(34,211,238,0.7)" : "rgba(244,114,182,0.7)";
          context.fillRect(20 + sign * 58, 40 + (sign % 3) * 34, 34, 12);
        }
        return;
      }

      for (let building = 0; building < 22; building++) {
        const buildingWidth = 18 + Math.random() * 34;
        const buildingHeight = 90 + Math.random() * 210;
        const x = Math.random() * width;
        const y = height - buildingHeight;
        context.fillStyle = "rgba(4,5,12,0.94)";
        context.fillRect(x, y, buildingWidth, buildingHeight);
        for (let wy = y + 10; wy < height - 8; wy += 12) {
          for (let wx = x + 5; wx < x + buildingWidth - 5; wx += 9) {
            if (Math.random() > 0.45) {
              context.fillStyle = Math.random() > 0.5 ? "rgba(103,232,249,0.75)" : "rgba(251,191,36,0.65)";
              context.fillRect(wx, wy, 3, 4);
            }
          }
        }
      }
    });

    const rugTexture = makeTexture(256, 256, (context, width, height) => {
      const gradient = context.createRadialGradient(width / 2, height / 2, 8, width / 2, height / 2, width / 2);
      gradient.addColorStop(0, palette.rugA);
      gradient.addColorStop(0.7, palette.rugB);
      gradient.addColorStop(1, palette.rugC);
      context.fillStyle = gradient;
      context.fillRect(0, 0, width, height);
      context.strokeStyle = "rgba(167,139,250,0.2)";
      for (let ring = 20; ring < 120; ring += 18) {
        context.beginPath();
        context.arc(width / 2, height / 2, ring, 0, Math.PI * 2);
        context.stroke();
      }
    });

    const room = new THREE.Group();
    scene.add(room);

    const floorMaterial = new THREE.MeshStandardMaterial({ map: floorTexture, roughness: 0.62, metalness: 0.08 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.001, -0.6);
    floor.receiveShadow = true;
    room.add(floor);

    const wallMaterial = new THREE.MeshStandardMaterial({ map: wallTexture, roughness: 0.94, metalness: 0.02 });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.2), wallMaterial);
    backWall.position.set(0, 1.6, -2.05);
    backWall.receiveShadow = true;
    room.add(backWall);

    const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(5, 3.2), wallMaterial);
    sideWall.rotation.y = Math.PI / 2;
    sideWall.position.set(-2.55, 1.6, -0.5);
    sideWall.receiveShadow = true;
    room.add(sideWall);

    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 1.5),
      new THREE.MeshStandardMaterial({ map: rugTexture, roughness: 0.98 }),
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.006, 0.15);
    rug.receiveShadow = true;
    room.add(rug);

    const frameMaterial = new THREE.MeshStandardMaterial({ color: 0x080710, roughness: 0.45, metalness: 0.5 });
    const windowFrame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.35, 0.1), frameMaterial);
    windowFrame.position.set(1.2, 1.62, -2.0);
    room.add(windowFrame);
    const cityMaterial = new THREE.MeshStandardMaterial({ map: cityTexture, emissive: 0xffffff, emissiveMap: cityTexture, emissiveIntensity: 0.85, roughness: 0.3 });
    const city = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.15), cityMaterial);
    city.position.set(1.2, 1.62, -1.94);
    room.add(city);
    const windowBarV = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.2, 0.04), frameMaterial);
    windowBarV.position.set(1.2, 1.62, -1.92);
    room.add(windowBarV);
    const windowBarH = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.035, 0.04), frameMaterial);
    windowBarH.position.set(1.2, 1.62, -1.92);
    room.add(windowBarH);
    const windowLight = new THREE.PointLight(palette.window, 4.5, 5);
    windowLight.position.set(1.2, 1.55, -1.2);
    room.add(windowLight);

    // A cheap contact shadow grounds the avatar on phones, where the dynamic
    // shadow map is off. The ellipse follows her feet and costs one quad.
    const contactCanvas = document.createElement("canvas");
    contactCanvas.width = 128;
    contactCanvas.height = 128;
    const contactContext = contactCanvas.getContext("2d");
    if (contactContext) {
      const gradient = contactContext.createRadialGradient(64, 64, 4, 64, 64, 62);
      gradient.addColorStop(0, "rgba(0,0,0,0.42)");
      gradient.addColorStop(0.55, "rgba(0,0,0,0.14)");
      gradient.addColorStop(1, "rgba(0,0,0,0)");
      contactContext.fillStyle = gradient;
      contactContext.fillRect(0, 0, 128, 128);
    }
    const contactTexture = new THREE.CanvasTexture(contactCanvas);
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.85, 0.55),
      new THREE.MeshBasicMaterial({ map: contactTexture, transparent: true, depthWrite: false, opacity: 0.9 }),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.008;
    room.add(contactShadow);

    const applyTimeOfDay = (next: TimeOfDay) => {
      const light = TIME_PALETTES[next];
      scene.background = new THREE.Color(light.background);
      floorMaterial.color.set(light.floor);
      wallMaterial.color.set(light.wall);
      cityMaterial.emissiveIntensity = light.city;
      hemi.color.set(light.hemiSky);
      hemi.groundColor.set(light.hemiGround);
      hemi.intensity = light.hemiIntensity;
      key.color.set(light.key);
      key.intensity = light.keyIntensity;
      rim.color.set(light.rim);
      rim.intensity = light.rimIntensity;
      windowLight.color.set(light.window);
      windowLight.intensity = light.windowIntensity;
      renderer.toneMappingExposure = light.exposure;
    };
    applyTimeOfDay(timeState);

    // QA proof light: a soft front fill, so the cloth colours, skin and gaps are
    // clear in the dark room. The live page never sets the flag.
    if (new URLSearchParams(window.location.search).get("fill") === "1") {
      const fillLight = new THREE.DirectionalLight(0xffffff, 1.1);
      fillLight.position.set(0, 1.6, 3.2);
      scene.add(fillLight);
    }

    // QA proof view: hide the desk, bed, chair and table so the feet are clear.
    const hideFurniture = new URLSearchParams(window.location.search).get("furniture") === "0";
    const fixedFurniture = new THREE.Group();
    fixedFurniture.visible = !hideFurniture;
    room.add(fixedFurniture);

    const deskWood = new THREE.MeshStandardMaterial({ color: 0x2a1c33, roughness: 0.6, metalness: 0.1 });
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.06, 0.55), deskWood);
    desk.position.set(-1.35, 0.78, -1.5);
    desk.castShadow = true;
    fixedFurniture.add(desk);
    for (const x of [-0.6, 0.6]) {
      for (const z of [-0.22, 0.22]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.78, 0.05), frameMaterial);
        leg.position.set(-1.35 + x, 0.39, -1.5 + z);
        fixedFurniture.add(leg);
      }
    }
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.04), frameMaterial);
    monitor.position.set(-1.35, 1.06, -1.62);
    fixedFurniture.add(monitor);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.55, 0.31),
      new THREE.MeshStandardMaterial({ color: 0x101a30, emissive: palette.fill, emissiveIntensity: 0.7, roughness: 0.25 }),
    );
    screen.position.set(-1.35, 1.06, -1.59);
    fixedFurniture.add(screen);

    const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.28, 1.9), frameMaterial);
    bedFrame.position.set(1.55, 0.16, -1.1);
    bedFrame.castShadow = true;
    fixedFurniture.add(bedFrame);
    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.2, 1.8),
      new THREE.MeshStandardMaterial({ color: 0x2b2440, roughness: 0.95 }),
    );
    mattress.position.set(1.55, 0.39, -1.1);
    mattress.castShadow = true;
    mattress.receiveShadow = true;
    fixedFurniture.add(mattress);
    const pillow = new THREE.Mesh(
      new THREE.BoxGeometry(0.82, 0.14, 0.34),
      new THREE.MeshStandardMaterial({ color: 0xe4dcf0, roughness: 0.9 }),
    );
    pillow.position.set(1.55, 0.54, -1.68);
    fixedFurniture.add(pillow);
    // A chair and a small table give the sit and eat states a real place to
    // happen. They sit near the centre so the character stays in frame.
    const chairMaterial = new THREE.MeshStandardMaterial({ color: 0x3a2a4d, roughness: 0.75 });
    const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.09, 0.52), chairMaterial);
    chairSeat.position.set(-0.45, 0.45, -0.72);
    chairSeat.castShadow = true;
    fixedFurniture.add(chairSeat);
    const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.62, 0.07), chairMaterial);
    chairBack.position.set(-0.45, 0.76, -0.99);
    chairBack.castShadow = true;
    fixedFurniture.add(chairBack);
    for (const x of [-0.22, 0.22]) {
      for (const z of [-0.18, 0.18]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.45, 0.05), frameMaterial);
        leg.position.set(-0.45 + x, 0.225, -0.72 + z);
        fixedFurniture.add(leg);
      }
    }

    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.46), deskWood);
    tableTop.position.set(-0.3, 0.55, 0.55);
    tableTop.castShadow = true;
    fixedFurniture.add(tableTop);
    for (const x of [-0.24, 0.24]) {
      for (const z of [-0.16, 0.16]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.72, 0.045), frameMaterial);
        leg.position.set(-0.3 + x, 0.27, 0.55 + z);
        fixedFurniture.add(leg);
      }
    }
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.075, 0.07, 18),
      new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.45 }),
    );
    bowl.position.set(-0.3, 0.62, 0.55);
    fixedFurniture.add(bowl);
    const food = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.8 }),
    );
    food.position.set(-0.3, 0.64, 0.55);
    fixedFurniture.add(food);

    // The sofa is part of the original loft. Shop items are added around it;
    // they never replace this seat, the bed, the desk or the window.
    const fixedSofa = buildRoomItem("sofa", palette);
    fixedSofa.name = "fixed-sofa";
    fixedSofa.position.set(-0.8, 0, 0.48);
    fixedSofa.rotation.y = 0.18;
    fixedFurniture.add(fixedSofa);
    // The QA furniture view needs the props as separate meshes, so it can hide
    // them. The live room always takes the merged fast path.
    if (!hideFurniture) mergeStaticMeshes(room);

    const shopFurniture = new THREE.Group();
    shopFurniture.name = "shop-furniture";
    fillShopFurniture(shopFurniture, roomItemsRef.current ?? [], palette);
    shopFurniture.visible = !hideFurniture;
    room.add(shopFurniture);
    shopFurnitureRef.current = shopFurniture;
    // Fixed furniture is the room. Shop items are additions, never a
    // replacement, so placing one item cannot hide the bed or the desk.
    fixedFurniture.visible = !hideFurniture;

    // Small 3D accessories follow the head bone in world space. They are built
    // once and toggled by visibility, so changing an accessory never reloads the
    // 3D model.
    const accessoryGroups: Record<string, THREE.Group> = {};
    const addAccessory = (name: string) => {
      const group = new THREE.Group();
      group.visible = false;
      scene.add(group);
      accessoryGroups[name] = group;
      return group;
    };

    const glasses = addAccessory("glasses");
    const glassesFrame = new THREE.MeshStandardMaterial({ color: 0x0b0b12, roughness: 0.35, metalness: 0.75 });
    for (const x of [-0.043, 0.043]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.005, 8, 20), glassesFrame);
      rim.position.set(x, 0.02, 0.075);
      glasses.add(rim);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.006, 0.006), glassesFrame);
    bridge.position.set(0, 0.02, 0.075);
    glasses.add(bridge);

    const headphones = addAccessory("headphones");
    const headphoneMaterial = new THREE.MeshStandardMaterial({ color: 0x181822, roughness: 0.4, metalness: 0.5 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.011, 8, 24, Math.PI), headphoneMaterial);
    band.position.set(0, 0.02, 0);
    headphones.add(band);
    for (const x of [-0.115, 0.115]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.022, 16), headphoneMaterial);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(x, -0.01, 0);
      headphones.add(cup);
      const glow = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.024, 16),
        new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 0.8, roughness: 0.3 }),
      );
      glow.rotation.z = Math.PI / 2;
      glow.position.set(x, -0.01, 0);
      headphones.add(glow);
    }

    const ribbon = addAccessory("ribbon");
    const ribbonMaterial = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.5, metalness: 0.05 });
    for (const side of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.095, 4), ribbonMaterial);
      loop.position.set(side * 0.035, 0, 0);
      loop.rotation.z = side * 0.55;
      loop.rotation.x = -0.2;
      ribbon.add(loop);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 12), ribbonMaterial);
    knot.position.set(0, 0, 0.012);
    ribbon.add(knot);

    // Wardrobe overlays are real 3D meshes. They are built once and switched
    // by visibility, so changing hair or clothes never reloads the VRM.
    const hairMaterial = new THREE.MeshStandardMaterial({ color: 0x2a2033, roughness: 0.55 });
    const outfitMaterial = new THREE.MeshStandardMaterial({ color: 0x3b2a5a, roughness: 0.72, side: THREE.DoubleSide });
    const trimMaterial = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.6 });
    const hairGroups: Record<string, THREE.Group> = {};
    const outfitGroups: Record<string, THREE.Group> = {};
    const makeHair = (style: string) => {
      const group = new THREE.Group();
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.125, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.64), hairMaterial);
      cap.position.y = 0.075;
      group.add(cap);
      // A rounded back mass reads as hair rather than a helmet. Side locks
      // and a soft fringe frame the face without hiding the eyes.
      const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.108, style === "long" ? 0.18 : 0.06, 6, 14), hairMaterial);
      back.scale.set(1.08, 1, 0.92);
      back.position.set(0, style === "long" ? -0.1 : -0.02, -0.045);
      group.add(back);
      for (const side of [-1, 1]) {
        const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, style === "long" ? 0.28 : 0.12, 4, 10), hairMaterial);
        lock.position.set(side * 0.108, style === "long" ? -0.13 : -0.035, 0.005);
        lock.rotation.z = side * 0.08;
        group.add(lock);
      }
      for (const x of [-0.065, 0, 0.065]) {
        const fringe = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.055, 4, 8), hairMaterial);
        fringe.position.set(x, 0.055, 0.102);
        fringe.rotation.x = -0.15;
        group.add(fringe);
      }
      if (style === "long") {
        const fall = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.26, 6, 14), hairMaterial);
        fall.scale.set(1.15, 1, 0.6);
        fall.position.set(0, -0.23, -0.08);
        group.add(fall);
      } else if (style === "twin") {
        for (const side of [-1, 1]) {
          const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.26, 5, 10), hairMaterial);
          tail.position.set(side * 0.155, -0.12, -0.025);
          tail.rotation.z = side * 0.18;
          group.add(tail);
        }
      }
      return group;
    };
    for (const style of ["bob", "long", "twin"]) {
      const group = makeHair(style);
      group.visible = false;
      scene.add(group);
      hairGroups[style] = group;
    }
    const makeOutfit = (style: string) => {
      const group = new THREE.Group();
      // One continuous lathed garment follows the neck, chest, waist and hips.
      // This avoids the gaps and box panels that a set of cylinders leaves.
      const flare = style === "dress" ? 0.32 : style === "uniform" ? 0.29 : 0.3;
      const profile = [
        new THREE.Vector2(0.07, 0.31),
        new THREE.Vector2(0.125, 0.245),
        new THREE.Vector2(0.165, 0.12),
        new THREE.Vector2(0.15, -0.04),
        new THREE.Vector2(0.14, -0.16),
        new THREE.Vector2(0.17, -0.28),
        new THREE.Vector2(0.24, -0.46),
        new THREE.Vector2(flare, -0.61),
      ];
      const garment = new THREE.Mesh(new THREE.LatheGeometry(profile, 32), outfitMaterial);
      group.add(garment);
      const hem = new THREE.Mesh(new THREE.TorusGeometry(flare - 0.01, 0.012, 6, 28), trimMaterial);
      hem.position.y = -0.61;
      hem.rotation.x = Math.PI / 2;
      group.add(hem);
      const neckline = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.008, 6, 24), trimMaterial);
      neckline.position.y = 0.305;
      neckline.rotation.x = Math.PI / 2;
      group.add(neckline);

      if (style === "hoodie") {
        const hood = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.038, 8, 20, Math.PI), outfitMaterial);
        hood.position.set(0, 0.3, -0.07);
        hood.rotation.x = Math.PI / 2;
        group.add(hood);
        for (const side of [-1, 1]) {
          const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.25, 6, 12), outfitMaterial);
          sleeve.position.set(side * 0.195, 0.07, 0.01);
          sleeve.rotation.z = side * 0.25;
          group.add(sleeve);
        }
        const pocket = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 6, 18, Math.PI), outfitMaterial);
        pocket.position.set(0, -0.2, 0.15);
        pocket.rotation.set(Math.PI / 2, 0, Math.PI);
        group.add(pocket);
      } else if (style === "street") {
        const belt = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.015, 6, 24), trimMaterial);
        belt.position.y = -0.17;
        belt.rotation.x = Math.PI / 2;
        group.add(belt);
        for (const side of [-1, 1]) {
          const cap = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.11, 6, 12), outfitMaterial);
          cap.position.set(side * 0.18, 0.2, 0.01);
          cap.rotation.z = side * 0.42;
          group.add(cap);
        }
        const zip = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.2, 0.01), trimMaterial);
        zip.position.set(0, 0.1, 0.163);
        group.add(zip);
      } else if (style === "uniform") {
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 6, 24, Math.PI), trimMaterial);
        collar.position.set(0, 0.31, 0.02);
        collar.rotation.set(Math.PI / 2, 0, Math.PI);
        group.add(collar);
      }
      return group;
    };
    for (const style of ["street", "hoodie", "dress", "uniform"]) {
      const group = makeOutfit(style);
      group.visible = false;
      scene.add(group);
      outfitGroups[style] = group;
    }
    // Eye contact: a target in front of the avatar, moved by the pointer.
    const lookTarget = new THREE.Object3D();
    lookTarget.position.set(0, 1.3, 2.1);
    scene.add(lookTarget);

    // Cheek blush is drawn in the 3D scene, not at a fixed page position, so it
    // follows the head bone for every imported model.
    const MODEL_HEIGHT = 1.66;
    const blushCanvas = document.createElement("canvas");
    blushCanvas.width = 128;
    blushCanvas.height = 128;
    const blushContext = blushCanvas.getContext("2d");
    if (blushContext) {
      const gradient = blushContext.createRadialGradient(64, 64, 3, 64, 64, 62);
      gradient.addColorStop(0, "rgba(255, 128, 158, 0.95)");
      gradient.addColorStop(0.55, "rgba(255, 96, 140, 0.5)");
      gradient.addColorStop(1, "rgba(255, 96, 140, 0)");
      blushContext.fillStyle = gradient;
      blushContext.fillRect(0, 0, 128, 128);
    }
    const blushTexture = new THREE.CanvasTexture(blushCanvas);
    blushTexture.colorSpace = THREE.SRGBColorSpace;
    const blushMaterial = new THREE.SpriteMaterial({
      map: blushTexture,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
    });
    const blushSprites = [-1, 1].map(() => {
      const sprite = new THREE.Sprite(blushMaterial);
      sprite.renderOrder = 30;
      sprite.scale.setScalar(MODEL_HEIGHT * 0.025);
      sprite.visible = false;
      scene.add(sprite);
      return sprite;
    });

    let leftArmNode: THREE.Object3D | null = null;
    let rightArmNode: THREE.Object3D | null = null;
    let leftLowerNode: THREE.Object3D | null = null;
    let rightLowerNode: THREE.Object3D | null = null;
    let hipsNode: THREE.Object3D | null = null;
    let leftLegNode: THREE.Object3D | null = null;
    let rightLegNode: THREE.Object3D | null = null;
    let leftKneeNode: THREE.Object3D | null = null;
    let rightKneeNode: THREE.Object3D | null = null;
    let rightHandNode: THREE.Object3D | null = null;
    let leftFootNode: THREE.Object3D | null = null;
    let rightFootNode: THREE.Object3D | null = null;
    let procedural: ProceduralGarments | null = null;
    const skirtBones: THREE.Bone[] = [];
    let leftArmBase: { x: number; y: number; z: number } | null = null;
    let rightArmBase: { x: number; y: number; z: number } | null = null;
    let leftLowerBase: { x: number; y: number; z: number } | null = null;
    let rightLowerBase: { x: number; y: number; z: number } | null = null;
    let hipsBase: { x: number; y: number; z: number } | null = null;
    let leftLegBase: { x: number; y: number; z: number } | null = null;
    let rightLegBase: { x: number; y: number; z: number } | null = null;
    let leftKneeBase: { x: number; y: number; z: number } | null = null;
    let rightKneeBase: { x: number; y: number; z: number } | null = null;

    // A small phone prop is shown only in the phone state. It sits in front of
    // the chest, where the raised hand meets it.
    const phoneProp = new THREE.Group();
    const phoneBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.14, 0.012),
      new THREE.MeshStandardMaterial({ color: 0x11121c, roughness: 0.35, metalness: 0.55 }),
    );
    phoneProp.add(phoneBody);
    const phoneScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.062, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x22d3ee, emissiveIntensity: 0.9, roughness: 0.2 }),
    );
    phoneScreen.position.z = 0.007;
    phoneProp.add(phoneScreen);
    phoneProp.position.set(0.16, 1.18, 0.16);
    phoneProp.rotation.set(-0.25, -0.35, 0.1);
    phoneProp.visible = false;
    scene.add(phoneProp);

    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));
    loader.load(
      url,
      (gltf) => {
        if (disposed) return;
        const vrm = gltf.userData.vrm as VrmCore | undefined;
        if (!vrm) {
          setFailed("This file is not a VRM avatar.");
          onError?.("This file has no VRM data.");
          return;
        }
        try {
          const utils = VRMUtils as unknown as {
            removeUnnecessaryVertices?: (object: THREE.Object3D) => void;
            removeUnnecessaryJoints?: (object: THREE.Object3D) => void;
            combineSkeletons?: (object: THREE.Object3D) => void;
          };
          utils.removeUnnecessaryVertices?.(gltf.scene);
          utils.removeUnnecessaryJoints?.(gltf.scene);
          utils.combineSkeletons?.(gltf.scene);
        } catch {
          /* Older VRM files can skip cleanup. */
        }
        mergeSkinnedByMaterial(gltf.scene);

        vrm.scene.rotation.y = 0;
        // VRM 0.x uses the opposite forward axis. The helper applies the 180°
        // turn only when metaVersion is "0"; VRM 1 files are left as they are.
        VRMUtils.rotateVRM0(vrm as never);
        vrm.scene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(vrm.scene);
        const size = box.getSize(new THREE.Vector3());
        // Keep the height the file was authored at for the QA report, then
        // normalise every avatar to 1.66 m. The room, the garments, the blush
        // sprites and the blanket are all authored at that height, so a file
        // with a wrong root scale still fits them.
        const authoredHeight = size.y;
        if (size.y > 0.01) {
          const scale = 1.66 / size.y;
          vrm.scene.scale.setScalar(scale);
          vrm.scene.updateMatrixWorld(true);
        }
        const framed = new THREE.Box3().setFromObject(vrm.scene);
        const centre = framed.getCenter(new THREE.Vector3());
        vrm.scene.position.x -= centre.x;
        vrm.scene.position.z -= centre.z;
        vrm.scene.position.y -= framed.min.y;
        vrm.scene.traverse((object) => {
          object.frustumCulled = false;
          if (object instanceof THREE.SkinnedMesh) {
            object.castShadow = true;
            object.receiveShadow = true;
          }
          if (object instanceof THREE.Mesh) {
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            const meshName = object.name ?? "";
            if (Array.isArray(object.material)) {
              const shoeIndices = object.material.map((material, index) => (/shoe|boot|lace|stocking|sock/i.test(material.name || "") ? index : -1)).filter((index) => index >= 0);
              if (shoeIndices.length) shoeGroups.set(object, { groups: object.geometry.groups.map((group: { start: number; count: number; materialIndex?: number }) => ({ ...group })), indices: shoeIndices });
            }
            let meshPart: "hair" | "tops" | "bottoms" | "shoes" | null = /hair/i.test(meshName) ? "hair" : null;
            // VRoid avatars often pack body, top, bottom and shoes into one
            // skinned mesh with separate material groups. Hide the material
            // groups, and hide a dedicated clothing mesh when it has one.
            for (const material of materials) {
              const name = material.name ?? "";
              const part = /_?hair/i.test(name)
                ? "hair"
                : /tops|sleeve|dress|uniform/i.test(name)
                  ? "tops"
                  : /bottoms|skirt|pants|shorts/i.test(name)
                    ? "bottoms"
                    : /shoes|socks?|stockings?|boots?/i.test(name)
                      ? "shoes"
                      : null;
              if (part) {
                baseMaterials.push({ material, part });
                if (!meshPart) meshPart = part;
                if (part === "hair" && !baseHairMaterials.some((entry) => entry.material === material)) {
                  const hairMat = material as THREE.MeshStandardMaterial;
                  baseHairMaterials.push({ material: hairMat, opacity: hairMat.opacity, transparent: hairMat.transparent, depthWrite: hairMat.depthWrite, colorWrite: hairMat.colorWrite });
                }
              }
            }
            if (meshPart) baseWardrobe.push({ mesh: object, part: meshPart });
          }
        });
        scene.add(vrm.scene);
        vrmRef.current = vrm;
        // Report the height the file was authored at, before normalisation.
        vrm.scene.updateMatrixWorld(true);
        const avatarHeight = new THREE.Box3()
          .setFromObject(vrm.scene)
          .getSize(new THREE.Vector3()).y;
        const roomQa = {
          avatarHeight: Number(avatarHeight.toFixed(3)),
          avatarScale: Number(vrm.scene.scale.x.toFixed(3)),
          importedHeight: Number(authoredHeight.toFixed(3)),
          camera: {
            fov: camera.fov,
            position: CAMERA_POSITION.toArray(),
            target: CAMERA_TARGET.toArray(),
          },
        };
        (window as unknown as { __miraveilRoom?: typeof roomQa }).__miraveilRoom = roomQa;
        console.info(
          `[miraveil] avatar height ${roomQa.avatarHeight} m (imported ${roomQa.importedHeight} m, scale ${roomQa.avatarScale}); camera ${roomQa.camera.fov}° at ${roomQa.camera.position.join(", ")} looking at ${roomQa.camera.target.join(", ")}`,
        );
        // The base materials are collected during this load. Force the next
        // frame to re-apply the texture and wardrobe hiding to them.
        lastClearBodyTexture = null;
        lastHideBaseShoes = null;
        lastHideBaseHair = null;
        // The garment meshes are authored in world units (1.66 m). They must
        // not inherit the avatar's normalisation scale, so they live in the
        // scene and copy the avatar's world transform each frame.
        scene.add(garmentRoot);
        // Update the humanoid once before measuring the rest pose. Without this
        // the bone world matrices can still hold the pre-load values.
        vrm.update(0);
        vrm.scene.updateMatrixWorld(true);
        avatarRestPositions = new Map();
        vrm.scene.traverse((object) => {
          if (object instanceof THREE.Bone) {
            const point = new THREE.Vector3();
            object.getWorldPosition(point);
            avatarRestPositions?.set(object.name, point);
            if (/skirt/i.test(object.name)) {
              object.userData.miraveilBaseScale = object.scale.clone();
              skirtBones.push(object);
            }
          }
        });
        procedural = buildProceduralGarments(vrm, scene);
        for (const [key, list] of Object.entries(procedural)) {
          for (const mesh of list) mesh.userData.miraveilGarmentKey = key;
        }
        leftArmNode = vrm.humanoid?.getNormalizedBoneNode("leftUpperArm") ?? null;
        rightArmNode = vrm.humanoid?.getNormalizedBoneNode("rightUpperArm") ?? null;
        leftLowerNode = vrm.humanoid?.getNormalizedBoneNode("leftLowerArm") ?? null;
        rightLowerNode = vrm.humanoid?.getNormalizedBoneNode("rightLowerArm") ?? null;
        hipsNode = vrm.humanoid?.getNormalizedBoneNode("hips") ?? null;
        leftLegNode = vrm.humanoid?.getNormalizedBoneNode("leftUpperLeg") ?? null;
        rightLegNode = vrm.humanoid?.getNormalizedBoneNode("rightUpperLeg") ?? null;
        leftKneeNode = vrm.humanoid?.getNormalizedBoneNode("leftLowerLeg") ?? null;
        rightKneeNode = vrm.humanoid?.getNormalizedBoneNode("rightLowerLeg") ?? null;
        rightHandNode = vrm.humanoid?.getNormalizedBoneNode("rightHand") ?? null;
        leftFootNode = vrm.humanoid?.getNormalizedBoneNode("leftFoot") ?? null;
        rightFootNode = vrm.humanoid?.getNormalizedBoneNode("rightFoot") ?? null;
        // Some VRM files rest in a T-pose, others already rest with their arms
        // down. Measure the rest pose, then test both rotation directions and
        // keep the one that actually lowers the hand. Bone roll differs between
        // VRM files, so a fixed sign can raise an A-pose character's arms.
        const lowerArm = (arm: THREE.Object3D | null, lower: THREE.Object3D | null) => {
          if (!arm) return null;
          const base = { x: arm.rotation.x, y: arm.rotation.y, z: arm.rotation.z };
          if (!lower) return base;
          const upperWorld = new THREE.Vector3();
          const lowerWorld = new THREE.Vector3();
          arm.getWorldPosition(upperWorld);
          lower.getWorldPosition(lowerWorld);
          if (upperWorld.y - lowerWorld.y > 0.08) return base;
          arm.rotation.z = base.z + 0.25;
          arm.updateWorldMatrix(true, true);
          lower.getWorldPosition(lowerWorld);
          const plusDrop = upperWorld.y - lowerWorld.y;
          arm.rotation.z = base.z - 0.25;
          arm.updateWorldMatrix(true, true);
          lower.getWorldPosition(lowerWorld);
          const minusDrop = upperWorld.y - lowerWorld.y;
          const sign = plusDrop > minusDrop ? 1 : -1;
          arm.rotation.z = base.z + sign * 1.15;
          return { x: base.x, y: base.y, z: arm.rotation.z };
        };
        leftArmBase = lowerArm(leftArmNode, leftLowerNode);
        rightArmBase = lowerArm(rightArmNode, rightLowerNode);
        if (leftLowerNode) leftLowerBase = { x: leftLowerNode.rotation.x, y: leftLowerNode.rotation.y, z: leftLowerNode.rotation.z };
        if (rightLowerNode) rightLowerBase = { x: rightLowerNode.rotation.x, y: rightLowerNode.rotation.y, z: rightLowerNode.rotation.z };
        if (hipsNode) hipsBase = { x: hipsNode.rotation.x, y: hipsNode.rotation.y, z: hipsNode.rotation.z };
        if (leftLegNode) leftLegBase = { x: leftLegNode.rotation.x, y: leftLegNode.rotation.y, z: leftLegNode.rotation.z };
        if (rightLegNode) rightLegBase = { x: rightLegNode.rotation.x, y: rightLegNode.rotation.y, z: rightLegNode.rotation.z };
        if (leftKneeNode) leftKneeBase = { x: leftKneeNode.rotation.x, y: leftKneeNode.rotation.y, z: leftKneeNode.rotation.z };
        if (rightKneeNode) rightKneeBase = { x: rightKneeNode.rotation.x, y: rightKneeNode.rotation.y, z: rightKneeNode.rotation.z };
        if (vrm.lookAt) vrm.lookAt.target = lookTarget;
        if (appearanceRef.current) tintAvatar(vrm, appearanceRef.current);
        bodySurfaceRef.current = sampleBodySurface(vrm.scene);
        bodyCloudRef.current = buildBodyCloud(vrm.scene);
        bodyGarmentsRef.current = buildBodyGarments(vrm.scene);
        greetingUntil = performance.now() + 2800;
        setReady(true);
      },
      undefined,
      (error) => {
        if (disposed) return;
        const message = error instanceof Error ? error.message : "The VRM could not be loaded.";
        setFailed(message);
        onError?.(message);
      },
    );

    const head = () => vrmRef.current?.humanoid?.getNormalizedBoneNode("head") ?? null;
    const spine = () => vrmRef.current?.humanoid?.getNormalizedBoneNode("spine") ?? null;
    let headBase: { x: number; y: number; z: number } | null = null;
    let spineBase: { x: number; y: number; z: number } | null = null;

    const clock = new THREE.Clock();
    const expressionWeights = new Map<string, number>();
    const headWorld = new THREE.Vector3();
    const headQuaternion = new THREE.Quaternion();
    const bodyWorld = new THREE.Vector3();
    let motionStarted = performance.now();
    let motionState: VrmMotion = "idle";
    // The query hook is also used by the 390 px visual tests. It never changes
    // the normal page, but it lets a test hold one pose for a clean screenshot.
    const requestedMotion = new URLSearchParams(window.location.search).get("motion") as VrmMotion | null;
    const forcedMotion = requestedMotion;
    if (forcedMotion && MOTION_LABEL[forcedMotion]) motionState = forcedMotion;
    const frontView = new URLSearchParams(window.location.search).get("front") === "1";
    // QA proof view of the feet: a low, close camera so the shoes fill the shot.
    const feetView = new URLSearchParams(window.location.search).get("view") === "feet";
    // The two proof views follow the avatar, so a walk cycle and a sit stay in
    // the frame without changing where the motion puts her.
    const proofView = frontView || feetView;
    let baseCaptured = false;
    let forcedSent = false;
    let lastClearBodyTexture: boolean | null = null;
    let lastHideBaseHair: boolean | null = null;
    let lastHideBaseShoes: boolean | null = null;
    let lastWardrobeKey = "";
    const hiddenBaseHairMeshes = new Set<THREE.Mesh>();
    const hiddenBaseShoeMeshes = new Set<THREE.Mesh>();
    let baseX = 0;
    let baseY = 0;
    let baseZ = 0;
    let baseRotationY = 0;
    let userRotationY = 0;

    const aimBone = (bone: THREE.Object3D | null, child: THREE.Object3D | null, desired: THREE.Vector3) => {
      if (!bone || !child || !bone.parent) return;
      const bonePos = new THREE.Vector3();
      const childPos = new THREE.Vector3();
      bone.getWorldPosition(bonePos);
      child.getWorldPosition(childPos);
      const current = childPos.sub(bonePos);
      if (current.lengthSq() < 0.00001) return;
      const delta = new THREE.Quaternion().setFromUnitVectors(current.normalize(), desired.clone().normalize());
      const boneWorld = bone.getWorldQuaternion(new THREE.Quaternion());
      const desiredWorld = delta.multiply(boneWorld);
      const parentWorld = bone.parent.getWorldQuaternion(new THREE.Quaternion());
      bone.quaternion.copy(parentWorld.invert().multiply(desiredWorld));
      bone.updateWorldMatrix(true, true);
    };

    function animate() {
      frame = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const now = performance.now();
      const wardrobeKey = `${hairStyleRef.current}|${topRef.current}|${bottomRef.current}|${dressRef.current}|${shoesRef.current}`;
      if (wardrobeKey !== lastWardrobeKey) {
        lastWardrobeKey = wardrobeKey;
        qualityScale = maxScale;
        qualityLow = 0;
        qualityFrames = 0;
        qualitySince = now;
        renderer.setPixelRatio(maxScale);
      }
      qualityFrames += 1;
      if (now < qualityWarmupUntil) {
        qualityFrames = 0;
        qualitySince = now;
        qualityLow = 0;
      } else if (now - qualitySince >= 1200) {
        const measured = qualityFrames / ((now - qualitySince) / 1000);
        qualityFrames = 0;
        qualitySince = now;
        if (measured < 59) {
          qualityLow += 1;
          if (qualityLow >= 2 && qualityScale > 0.6) {
            qualityScale = Math.max(0.6, qualityScale - 0.1);
            renderer.setPixelRatio(qualityScale);
          }
        } else {
          qualityLow = 0;
        }
      }
      const vrm = vrmRef.current;

      if (reactionRef.current !== lastReactionSignal) {
        lastReactionSignal = reactionRef.current;
        reactionUntil = now + 2600;
        lastActivity = now;
      }
      if (activityRef.current !== lastActivitySignal) {
        lastActivitySignal = activityRef.current;
        lastActivity = now;
      }
      if (now - lastTimeCheck > 30_000) {
        lastTimeCheck = now;
        const nextTime = timeOfDayFor(getLocalHour());
        if (nextTime !== timeState) {
          timeState = nextTime;
          applyTimeOfDay(timeState);
          timeCallbackRef.current?.(timeState);
        }
      }
      const greeting = now < greetingUntil;
      const reacting = now < reactionUntil;

      if (vrm) {
        if (!baseCaptured) {
          baseX = vrm.scene.position.x;
          baseY = vrm.scene.position.y;
          baseZ = vrm.scene.position.z;
          baseRotationY = vrm.scene.rotation.y;
          baseCaptured = true;
          motionStarted = now;
        }
        if (forcedMotion && !forcedSent) {
          forcedSent = true;
          motionCallbackRef.current?.(forcedMotion);
        }
        const forcedStep = forcedMotion ? MOTION_CYCLE.find((item) => item.state === forcedMotion) : undefined;
        const timeMotion = TIME_MOTION[timeState];
        if (!forcedMotion && motionState !== timeMotion) {
          motionState = timeMotion;
          motionStarted = now;
          motionCallbackRef.current?.(motionState);
        }
        const step = forcedMotion
          ? (forcedStep ?? MOTION_CYCLE[0])
          : (MOTION_CYCLE.find((item) => item.state === timeMotion) ?? MOTION_CYCLE[0]);
        const activeMotion: VrmMotion = forcedMotion
          ? (forcedStep?.state ?? motionState)
          : greeting || reacting
            ? "wave"
            : timeMotion;
        const sitting = activeMotion === "sit" || activeMotion === "eat";
        const sleeping = activeMotion === "sleep" || sleepingRef.current;
        // Walk to the bed first, then lie down. The legs and arms swing while
        // she crosses the room instead of sliding flat from where she stood.
        const bedOnly = sleeping && Math.hypot(vrm.scene.position.x - 1.55, vrm.scene.position.z + 0.18) > 0.22;
        const walking = activeMotion === "walk" || bedOnly;
        const eating = activeMotion === "eat";
        const phoning = activeMotion === "phone";
        const waving = activeMotion === "wave" || reacting;
        const atWindow = activeMotion === "window";
        const nightSleep = sleeping;
        const effectiveExpression: VrmExpression = reacting
          ? "surprised"
          : greeting
            ? "smile"
            : nightSleep
              ? "sleep"
              : expressionRef.current;
        const effectiveBlush = reacting
          ? Math.max(blushRef.current, 0.28)
          : greeting
            ? Math.max(blushRef.current, 0.22)
            : Math.max(blushRef.current, EXPRESSION_BLUSH[effectiveExpression]);
        // The fixed bed is always present. Her feet rest near its foot end, so
        // The scene origin is at her feet, so the head lands near z - 1.66.
        // z = -0.18 puts the head on the pillow at -1.84 and the feet just
        // inside the foot end of the bed. The old -0.9 pushed the head and
        // torso past the headboard, which left only the legs on the mattress.
        const sleepX = 1.55;
        const sleepZ = -0.18;
        const moveTargetX = sleeping ? sleepX : baseX + step.x;
        const moveTargetZ = sleeping ? sleepZ : baseZ + step.z;
        vrm.scene.position.x = THREE.MathUtils.lerp(vrm.scene.position.x, moveTargetX, walking ? 0.045 : 0.08);
        vrm.scene.position.z = THREE.MathUtils.lerp(vrm.scene.position.z, moveTargetZ, walking ? 0.045 : 0.08);
        // The mattress top is 0.49 m. Her back sits on it when the body is
        // flat, and the pillow lifts the head a little.
        const bodyY = sleeping ? 0.62 : sitting ? -0.48 : 0;
        // QA sit proof: the seated pose puts the feet 0.27 m under the floor, so
        // their shoes are hidden. Lift the body for the shoe shot only. The live
        // pose is unchanged.
        const proofLift = feetView && sitting ? 0.27 : 0;
        vrm.scene.position.y = THREE.MathUtils.lerp(vrm.scene.position.y, baseY + bodyY + proofLift, 0.08);
        vrm.scene.rotation.x = THREE.MathUtils.lerp(vrm.scene.rotation.x, sleeping ? -Math.PI / 2 : 0, 0.06);
        // Publish the live lying transform so a browser test can fail when the
        // pose regresses instead of only taking a screenshot.
        const roomQa = (window as unknown as { __miraveilRoom?: { lying?: boolean; bodyRotationX?: number; body?: number[] } }).__miraveilRoom;
        if (roomQa) {
          roomQa.lying = sleeping;
          roomQa.bodyRotationX = Number(vrm.scene.rotation.x.toFixed(3));
          roomQa.body = vrm.scene.position.toArray().map((value: number) => Number(value.toFixed(3)));
        }
        const facing = frontView ? Math.PI : baseRotationY + userRotationY + (atWindow ? 0.55 : 0);
        vrm.scene.rotation.y = THREE.MathUtils.lerp(vrm.scene.rotation.y, facing, 0.055);
        garmentRoot.position.copy(vrm.scene.position);
        garmentRoot.rotation.set(vrm.scene.rotation.x, vrm.scene.rotation.y - baseRotationY, vrm.scene.rotation.z);
        garmentRoot.scale.setScalar(1);
        contactShadow.visible = !sleeping;
        contactShadow.position.x = THREE.MathUtils.lerp(contactShadow.position.x, vrm.scene.position.x, 0.12);
        contactShadow.position.z = THREE.MathUtils.lerp(contactShadow.position.z, vrm.scene.position.z, 0.12);
        phoneProp.visible = phoning;
        if (phoning && rightHandNode) {
          rightHandNode.getWorldPosition(phoneProp.position);
          phoneProp.position.y += 0.03;
        }

        const headNode = head();
        if (headNode && !headBase) headBase = { x: headNode.rotation.x, y: headNode.rotation.y, z: headNode.rotation.z };
        if (headNode && headBase) {
          if (now > nextGlanceAt) {
            glanceUntil = now + 1400 + Math.random() * 2200;
            glanceX = Math.random() > 0.5 ? 0.55 : -0.55;
            nextGlanceAt = now + 6500 + Math.random() * 5500;
          }
          const expressionNow = effectiveExpression;
          const gazeYaw = now < glanceUntil ? glanceX : Math.sin(now / 2300) * 0.045;
          const shyDrop = expressionNow === "shy" ? 0.12 : expressionNow === "sad" ? 0.08 : 0;
          headNode.rotation.y = THREE.MathUtils.lerp(headNode.rotation.y, headBase.y + gazeYaw, 0.06);
          headNode.rotation.x = THREE.MathUtils.lerp(headNode.rotation.x, headBase.x + shyDrop, 0.06);
          headNode.rotation.z = THREE.MathUtils.lerp(headNode.rotation.z, headBase.z + Math.sin(now / 2600) * 0.015, 0.06);
        }
        if (headNode) {
          headNode.updateWorldMatrix(true, false);
          const selectedAccessory = accessoryRef.current ?? "none";
          for (const [name, group] of Object.entries(accessoryGroups)) {
            group.visible = !sleeping && name === selectedAccessory;
            if (!group.visible) continue;
            // The avatar is framed at a fixed height, so place the accessory in
            // world space above the head. This keeps it visible across VRM files
            // whose head-bone axes differ.
            group.quaternion.identity();
            if (name === "ribbon") group.position.set(0, 1.68, 0.04);
            else if (name === "glasses") group.position.set(0, 1.47, 0.14);
            else group.position.set(0, 1.62, 0.02);
          }
        }
        const activeHair = hairStyleRef.current ?? "original";
        const activeTop = topRef.current ?? "original";
        const activeBottom = bottomRef.current ?? "original";
        const activeDress = dressRef.current ?? "original";
        const activeOutfit = outfitStyleRef.current ?? "original";
        const activeShoes = shoesRef.current ?? "none";
        const showTop = activeTop !== "original" && activeDress === "original";
        const showBottom = activeBottom !== "original" && activeDress === "original";
        const showDress = activeDress !== "original";
        const defaultShoes = activeShoes === "original";
        const useOriginalBoots = activeShoes === "boots";
        const showShoes = activeShoes === "sneakers" || activeShoes === "loafers" || defaultShoes;
        const legacy = new URLSearchParams(window.location.search).get("legacy") === "1";
        const needsTee = showBottom && !showTop && !showDress;
        const load = (type: keyof typeof GARMENT_URLS, value: string) => {
          const url = (GARMENT_URLS[type] as Record<string, string>)[value];
          if (url) loadGarment(`${type}:${value}`, url);
        };
        if (legacy) {
          if (showTop && (activeTop === "tee" || activeTop === "hoodie")) load("top", activeTop);
          if (showBottom && (activeBottom === "skirt" || activeBottom === "jeans" || activeBottom === "cargo")) load("bottom", activeBottom);
          if (showShoes && !defaultShoes) load("shoes", activeShoes);
        } else {
          if (showTop && activeTop === "hoodie") load("top", "hoodie");
          if (showBottom && activeBottom === "skirt") load("bottom", "skirt");
          if (showShoes && !defaultShoes && activeShoes !== "sneakers") load("shoes", activeShoes);
        }
        if (showDress && activeDress === "dress") load("dress", activeDress);
        if (activeHair !== "original") load("hair", activeHair);
        const wanted = new Set<string>();
        if (legacy) {
          if (showTop && (activeTop === "tee" || activeTop === "hoodie")) wanted.add(`top:${activeTop}`);
          if (showBottom && (activeBottom === "skirt" || activeBottom === "jeans" || activeBottom === "cargo")) wanted.add(`bottom:${activeBottom}`);
          if (showShoes && !defaultShoes) wanted.add(`shoes:${activeShoes}`);
        } else {
          if (showTop && activeTop === "hoodie") wanted.add("top:hoodie");
          if (showBottom && activeBottom === "skirt") wanted.add("bottom:skirt");
          if (showShoes && !defaultShoes && activeShoes !== "sneakers") wanted.add(`shoes:${activeShoes}`);
        }
        if (showDress && activeDress === "dress") wanted.add(`dress:${activeDress}`);
        if (activeHair !== "original") wanted.add(`hair:${activeHair}`);
        for (const [key, object] of garmentCache) {
          const isHair = key.startsWith("hair:");
          object.visible = wanted.has(key) && (!sleeping || isHair);
        }
        // The old procedural hair and outfit are kept only as a fallback for
        // saved legacy outfits. The new wardrobe uses the GLB meshes above.
        for (const group of Object.values(hairGroups)) group.visible = false;
        for (const [style, group] of Object.entries(outfitGroups)) {
          group.visible = !sleeping && style === activeOutfit && !showTop && !showBottom && !showDress;
        }
        const spineNode = spine();
        if (spineNode) {
          spineNode.getWorldPosition(bodyWorld);
          const outfit = outfitGroups[activeOutfit];
          if (outfit) {
            outfit.position.copy(bodyWorld);
            outfit.quaternion.identity();
          }
        }
        // One avatar, one hairstyle, one top, one bottom or dress, one pair of
        // shoes. The base layer stays only where no GLB garment covers it.
        // A top alone can sit over the avatar's own skirt. A bottom alone can
        // sit under the avatar's own bodice. When both are chosen, the GLB set
        // replaces the base layer completely.
        // With nothing chosen the companion wears a neutral fitted default
        // (tee, jeans, sneakers). This keeps body-only avatars like Vivi
        // dressed in the creator preview instead of showing a bare base body.
        const defaultLook = !showTop && !showBottom && !showDress && activeOutfit === "original";
        const hideBaseTop = showDress || showTop || showBottom || defaultLook;
        const hideBaseBottom = showDress || showBottom || defaultLook;
        const hideBaseHair = activeHair !== "original";
        const hideBaseShoes = activeShoes === "none" || activeShoes === "sneakers" || activeShoes === "loafers" || defaultShoes || defaultLook;
        // The bundled bodies paint lace boots into the skin texture. A plain
        // skin material under the new shoe mesh removes that texture cleanly.
        const keepOriginalShoes = useOriginalBoots || (activeShoes === "original" && !defaultShoes);
        const clearBodyTexture = !keepOriginalShoes && (hideBaseShoes || hideBaseTop || hideBaseBottom || showDress);
        if (clearBodyTexture) {
          // Run every frame and find the materials now: the VRM loader can
          // replace or re-texture them after the scene is added.
          vrm.scene.traverse((object) => {
            if (!(object instanceof THREE.Mesh)) return;
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            for (const material of materials) {
              const name = material.name ?? "";
              if (!/body|sock|stocking/i.test(name) || /face|outline/i.test(name)) continue;
              const skin = material as THREE.MeshStandardMaterial;
              if (!bodyMaterialMaps.has(skin)) {
                bodyMaterialMaps.set(skin, { map: skin.map ?? null, color: skin.color?.clone() ?? new THREE.Color("#f2d6c8") });
              }
              skin.map = null;
              skin.color.set("#f2d6c8");
              skin.needsUpdate = true;
            }
          });
        } else if (lastClearBodyTexture !== false) {
          for (const [material, entry] of bodyMaterialMaps) {
            material.map = entry.map;
            material.color.copy(entry.color);
            material.needsUpdate = true;
          }
          bodyMaterialMaps.clear();
        }
        lastClearBodyTexture = clearBodyTexture;
        if (typeof window !== "undefined") {
          (window as unknown as { __miraveilClearInfo?: unknown }).__miraveilClearInfo = {
            clear: clearBodyTexture,
            matched: bodyMaterialMaps.size,
            shoes: activeShoes,
          };
        }
        if (lastHideBaseShoes !== hideBaseShoes) {
          for (const [mesh, entry] of shoeGroups) {
            mesh.geometry.groups = hideBaseShoes ? entry.groups.filter((group) => !entry.indices.includes(group.materialIndex ?? 0)) : entry.groups;
          }
          if (hideBaseShoes) {
            vrm.scene.traverse((object) => {
              if (!(object instanceof THREE.Mesh)) return;
              const materials = Array.isArray(object.material) ? object.material : [object.material];
              if (materials.some((material) => /shoes/i.test(material.name || ""))) {
                hiddenBaseShoeMeshes.add(object);
                object.visible = false;
              }
            });
          } else {
            for (const mesh of hiddenBaseShoeMeshes) mesh.visible = true;
            hiddenBaseShoeMeshes.clear();
          }
          lastHideBaseShoes = hideBaseShoes;
        }
        for (const entry of baseWardrobe) {
          const natural = showDress || showBottom
            ? true
            : (entry.part === "hair" && !hideBaseHair) ||
              (entry.part === "tops" && !hideBaseTop) ||
              (entry.part === "bottoms" && !hideBaseBottom) ||
              (entry.part === "shoes" && !hideBaseShoes);
          entry.mesh.visible = sleeping || natural;
        }
        if (lastHideBaseHair !== hideBaseHair) {
          for (const entry of baseHairMaterials) {
            entry.material.opacity = hideBaseHair ? 0 : entry.opacity;
            entry.material.transparent = hideBaseHair ? true : entry.transparent;
            entry.material.depthWrite = hideBaseHair ? false : entry.depthWrite;
            entry.material.colorWrite = hideBaseHair ? false : entry.colorWrite;
            entry.material.needsUpdate = true;
          }
          if (hideBaseHair) {
            vrm.scene.traverse((object) => {
              if (object instanceof THREE.Mesh && (/hair/i.test(object.name) || (Array.isArray(object.material) ? object.material.some((m) => /hair/i.test(m.name || "")) : /hair/i.test(object.material?.name || "")))) {
                hiddenBaseHairMeshes.add(object);
                object.visible = false;
              }
            });
          } else {
            for (const mesh of hiddenBaseHairMeshes) mesh.visible = true;
            hiddenBaseHairMeshes.clear();
          }
          lastHideBaseHair = hideBaseHair;
        }
        for (const entry of baseMaterials) {
          const bodyMaterial = /body|skin|face|eye|hair|brow|lash|mouth|teeth|tongue|ear|nose|head/i.test(entry.material.name || "");
          const natural = showDress || showBottom
            ? bodyMaterial
            : (entry.part === "hair" && !hideBaseHair) ||
              (entry.part === "tops" && !hideBaseTop) ||
              (entry.part === "bottoms" && !hideBaseBottom) ||
              (entry.part === "shoes" && !hideBaseShoes);
          entry.material.visible = sleeping || natural;
          if (entry.part === "shoes") (entry.material as THREE.MeshStandardMaterial).colorWrite = sleeping || natural;
        }
        hairMaterial.color.set(appearanceRef.current?.hairColor ?? "#2a2033");
        outfitMaterial.color.set(appearanceRef.current?.outfitColor ?? "#3b2a5a");
        if (spineNode && !spineBase) spineBase = { x: spineNode.rotation.x, y: spineNode.rotation.y, z: spineNode.rotation.z };
        if (spineNode && spineBase) {
          spineNode.rotation.z = spineBase.z + Math.sin(now / 3200) * 0.012;
          spineNode.rotation.x = spineBase.x + Math.sin(now / 2100) * 0.008;
        }

        // A soft idle cycle: shoulders breathe, arms swing a little and the hips
        // shift their weight. The avatar is never left in a frozen T-pose.
        if (leftArmNode && leftArmBase) {
          leftArmNode.rotation.z = leftArmBase.z + Math.sin(now / 2400) * 0.055;
          leftArmNode.rotation.x = leftArmBase.x + Math.sin(now / 3100) * 0.045;
        }
        if (rightArmNode && rightArmBase) {
          rightArmNode.rotation.z = rightArmBase.z - Math.sin(now / 2600) * 0.05;
          rightArmNode.rotation.x = rightArmBase.x + Math.sin(now / 2900 + 1.1) * 0.04;
        }
        if (leftLowerNode && leftLowerBase) {
          leftLowerNode.rotation.z = leftLowerBase.z + Math.sin(now / 2800) * 0.035;
        }
        if (rightLowerNode && rightLowerBase) {
          rightLowerNode.rotation.z = rightLowerBase.z - Math.sin(now / 3000 + 0.8) * 0.03;
        }
        if (hipsNode && hipsBase) {
          hipsNode.rotation.z = hipsBase.z + Math.sin(now / 3300) * 0.014;
          hipsNode.position.x = Math.sin(now / 3300) * 0.004;
        }
        // Lying on her back: bring the arms in to her sides. The A-pose rest
        // angle leaves them spread out, which reads as a fall, not sleep.
        if (sleeping && leftArmNode && leftArmBase) {
          leftArmNode.rotation.x = THREE.MathUtils.lerp(leftArmNode.rotation.x, leftArmBase.x - 0.1, 0.08);
          leftArmNode.rotation.z = THREE.MathUtils.lerp(leftArmNode.rotation.z, leftArmBase.z + 0.32, 0.08);
        }
        if (sleeping && rightArmNode && rightArmBase) {
          rightArmNode.rotation.x = THREE.MathUtils.lerp(rightArmNode.rotation.x, rightArmBase.x - 0.1, 0.08);
          rightArmNode.rotation.z = THREE.MathUtils.lerp(rightArmNode.rotation.z, rightArmBase.z - 0.32, 0.08);
        }

        // Body state machine. Every target is blended into the current pose so
        // the character never snaps between standing, walking, sitting and lying.
        const swing = walking ? Math.sin(now / 120) * 0.55 : 0;
        if (leftLegNode && leftLegBase) {
          leftLegNode.rotation.x = THREE.MathUtils.lerp(
            leftLegNode.rotation.x,
            leftLegBase.x + (sitting ? 1.2 : swing),
            0.12,
          );
        }
        if (rightLegNode && rightLegBase) {
          rightLegNode.rotation.x = THREE.MathUtils.lerp(
            rightLegNode.rotation.x,
            rightLegBase.x + (sitting ? 1.2 : -swing),
            0.12,
          );
        }
        if (leftKneeNode && leftKneeBase) {
          leftKneeNode.rotation.x = THREE.MathUtils.lerp(
            leftKneeNode.rotation.x,
            leftKneeBase.x + (sitting ? -1.35 : walking ? Math.max(0, -swing) * 0.9 : 0),
            0.12,
          );
        }
        if (rightKneeNode && rightKneeBase) {
          rightKneeNode.rotation.x = THREE.MathUtils.lerp(
            rightKneeNode.rotation.x,
            rightKneeBase.x + (sitting ? -1.35 : walking ? Math.max(0, swing) * 0.9 : 0),
            0.12,
          );
        }
        if (sitting && leftArmNode && leftArmBase) {
          leftArmNode.rotation.x = THREE.MathUtils.lerp(leftArmNode.rotation.x, leftArmBase.x - 0.95, 0.1);
          leftArmNode.rotation.z = THREE.MathUtils.lerp(leftArmNode.rotation.z, leftArmBase.z + 0.25, 0.1);
        }
        if (sitting && rightArmNode && rightArmBase) {
          rightArmNode.rotation.x = THREE.MathUtils.lerp(rightArmNode.rotation.x, rightArmBase.x - 0.95, 0.1);
          rightArmNode.rotation.z = THREE.MathUtils.lerp(rightArmNode.rotation.z, rightArmBase.z - 0.25, 0.1);
        }
        if (sitting && leftLowerNode && leftLowerBase) {
          leftLowerNode.rotation.x = THREE.MathUtils.lerp(leftLowerNode.rotation.x, leftLowerBase.x - 1.1, 0.1);
        }
        if (sitting && rightLowerNode && rightLowerBase) {
          rightLowerNode.rotation.x = THREE.MathUtils.lerp(rightLowerNode.rotation.x, rightLowerBase.x - 1.1, 0.1);
        }
        if (eating && leftArmNode && leftArmBase) {
          leftArmNode.rotation.x = THREE.MathUtils.lerp(leftArmNode.rotation.x, leftArmBase.x - 0.75, 0.1);
          leftArmNode.rotation.z = THREE.MathUtils.lerp(leftArmNode.rotation.z, leftArmBase.z, 0.1);
        }
        if (eating && rightArmNode && rightArmBase) {
          rightArmNode.rotation.x = THREE.MathUtils.lerp(rightArmNode.rotation.x, rightArmBase.x - 0.75, 0.1);
          rightArmNode.rotation.z = THREE.MathUtils.lerp(rightArmNode.rotation.z, rightArmBase.z, 0.1);
        }
        if (eating && leftLowerNode && leftLowerBase) {
          leftLowerNode.rotation.x = THREE.MathUtils.lerp(leftLowerNode.rotation.x, leftLowerBase.x - 0.55, 0.1);
        }
        if (eating && rightLowerNode && rightLowerBase) {
          rightLowerNode.rotation.x = THREE.MathUtils.lerp(rightLowerNode.rotation.x, rightLowerBase.x - 0.55, 0.1);
        }
        if (phoning && rightArmNode && rightArmBase) {
          rightArmNode.rotation.x = THREE.MathUtils.lerp(rightArmNode.rotation.x, rightArmBase.x + 1.25, 0.1);
          rightArmNode.rotation.z = THREE.MathUtils.lerp(rightArmNode.rotation.z, rightArmBase.z + 0.5, 0.1);
        }
        if (phoning && rightLowerNode && rightLowerBase) {
          rightLowerNode.rotation.x = THREE.MathUtils.lerp(rightLowerNode.rotation.x, rightLowerBase.x - 1.75, 0.1);
        }
        if (phoning) {
          aimBone(rightArmNode, rightLowerNode, new THREE.Vector3(-0.15, 0.25, 0.75));
          aimBone(rightLowerNode, rightHandNode, new THREE.Vector3(0.1, 0.5, 0.6));
        }
        if (waving && rightArmNode && rightArmBase) {
          // Lift the arm in front of the body, then up beside the head. The old
          // z-only target left the arm out to the side like a T-pose.
          rightArmNode.rotation.x = THREE.MathUtils.lerp(rightArmNode.rotation.x, rightArmBase.x + 2.35, 0.12);
          rightArmNode.rotation.z = THREE.MathUtils.lerp(rightArmNode.rotation.z, rightArmBase.z + 0.15, 0.12);
        }
        if (waving && rightLowerNode && rightLowerBase) {
          rightLowerNode.rotation.x = THREE.MathUtils.lerp(rightLowerNode.rotation.x, rightLowerBase.x - 0.55, 0.12);
        }
        if (waving) {
          aimBone(rightArmNode, rightLowerNode, new THREE.Vector3(-0.2, 1, 0.05));
          aimBone(rightLowerNode, rightHandNode, new THREE.Vector3(-0.12, 1, 0.08));
        }
        if (atWindow && headNode && headBase) {
          headNode.rotation.y = THREE.MathUtils.lerp(headNode.rotation.y, headBase.y + 0.35, 0.055);
        }
        if (eating && headNode && headBase) {
          headNode.rotation.x = THREE.MathUtils.lerp(headNode.rotation.x, headBase.x + 0.18, 0.06);
        }
        if (phoning && headNode && headBase) {
          headNode.rotation.x = THREE.MathUtils.lerp(headNode.rotation.x, headBase.x + 0.14, 0.06);
        }
        if (effectiveExpression === "shy" && headNode && headBase) {
          headNode.rotation.x = THREE.MathUtils.lerp(headNode.rotation.x, headBase.x + 0.12, 0.055);
          headNode.rotation.z = THREE.MathUtils.lerp(headNode.rotation.z, headBase.z - 0.045, 0.055);
        }


        if (sleepBlanket) sleepBlanket.visible = sleeping;
        const hideBaseSkirt = showBottom || showDress;
        for (const bone of skirtBones) {
          const baseScale = bone.userData.miraveilBaseScale as THREE.Vector3 | undefined;
          if (baseScale) bone.scale.copy(baseScale).multiplyScalar(hideBaseSkirt ? 0.001 : 1);
        }
        // The trousers now come from the continuous GLB meshes, fitted to the
        // body. The old rigid bone segments stay hidden so they cannot tear.
        // The legacy switch is only for the before/after QA measurement.
        procedural?.jeans.forEach((mesh) => { mesh.visible = legacy && !sleeping && showBottom && activeBottom === "jeans"; });
        procedural?.cargo.forEach((mesh) => { mesh.visible = legacy && !sleeping && showBottom && activeBottom === "cargo"; });
        procedural?.slip.forEach((mesh) => { mesh.visible = !sleeping && showDress && activeDress === "slip"; });
        procedural?.jacket.forEach((mesh) => { mesh.visible = !sleeping && showTop && activeTop === "jacket"; });
        procedural?.cardigan.forEach((mesh) => { mesh.visible = !sleeping && showTop && activeTop === "cardigan"; });
        procedural?.tee.forEach((mesh) => { mesh.visible = legacy && !sleeping && showBottom && !showTop && !showDress; });
        procedural?.shoes.forEach((mesh) => { mesh.visible = !sleeping && defaultShoes; });
        const bodyGarments = bodyGarmentsRef.current;
        if (bodyGarments) {
          if (bodyGarments.tee) bodyGarments.tee.visible = !legacy && !sleeping && ((showTop && activeTop === "tee") || needsTee || defaultLook);
          if (bodyGarments.jeans) bodyGarments.jeans.visible = !legacy && !sleeping && ((showBottom && activeBottom === "jeans") || defaultLook);
          if (bodyGarments.cargo) bodyGarments.cargo.visible = !legacy && !sleeping && showBottom && activeBottom === "cargo";
          if (bodyGarments.sneakers) bodyGarments.sneakers.visible = !legacy && !sleeping && (activeShoes === "sneakers" || (defaultLook && activeShoes === "original"));
          if (bodyGarments.teeTube) bodyGarments.teeTube.visible = bodyGarments.tee?.visible ?? false;
        }
        legCovers.visible = !sleeping && (showDress || (showBottom && activeBottom === "skirt"));
        // Move the frame to the bed while she sleeps. The fixed bed sits at the
        // right edge of the loft, so a fixed camera would hide her completely.
        // Keep the requested 2.6 m distance and chest-height aim as she moves.
        // A fixed z made her small at the window and off-centre while walking.
        const focusX = vrm.scene.position.x;
        const focusZ = vrm.scene.position.z;
        const cameraZ = THREE.MathUtils.clamp(focusZ + CAMERA_POSITION.z, 0.9, 3.6);
        if (proofView) {
          // Track the avatar in every pose, so the feet stay in the frame when
          // she sits and the body stays close when the walk cycle plays.
          const at = vrm.scene.position;
          camera.position.x = THREE.MathUtils.lerp(camera.position.x, at.x, 0.08);
          camera.position.y = THREE.MathUtils.lerp(camera.position.y, feetView ? 0.55 : 1.2, 0.08);
          camera.position.z = THREE.MathUtils.lerp(camera.position.z, at.z + (feetView ? 2.0 : 3.7), 0.08);
          camera.lookAt(at.x, feetView ? 0.24 : 0.83, at.z);
        } else {
          // Fixed room shot: 1.5 m high, 2.6 m back, aimed at her chest.
          // The old 1.15 m camera at 3.4 m sat below chest height and the
          // sleeping pose moved the frame onto the bed, which put the body
          // across the lens. Keep the same framing for every pose.
          // While she lies on the bed, move to the side of the bed and aim at
          // the middle of the body. A camera at the foot end looked straight
          // down the body and the blanket filled the frame.
          // A portrait screen is narrow, so step further back to keep the whole
          // bed in the frame.
          const sleepDistance = camera.aspect < 0.9 ? 3.4 : 3.2;
          camera.position.x = THREE.MathUtils.lerp(camera.position.x, sleeping ? focusX - sleepDistance : focusX, 0.06);
          camera.position.y = THREE.MathUtils.lerp(camera.position.y, sleeping ? 2.1 : CAMERA_POSITION.y, 0.08);
          camera.position.z = THREE.MathUtils.lerp(camera.position.z, sleeping ? focusZ - 0.83 : cameraZ, 0.06);
          camera.lookAt(focusX, sleeping ? 0.45 : CAMERA_TARGET.y, sleeping ? focusZ - 0.83 : focusZ);
        }

        const manager = vrm.expressionManager;
        if (manager) {
          const targets = EXPRESSION_TARGETS[effectiveExpression] ?? {};
          const ease = 1 - Math.exp(-dt * 7.5);
          const setExpression = (name: string, value: number) => {
            try {
              // VRM 0.x sample files keep the surprised morph as a custom
              // expression named "Surprised". Resolve names case-insensitively
              // before falling back to the preset setter.
              const lookup = manager as unknown as {
                getExpression?: (key: string) => { weight: number } | null;
              };
              const expression =
                lookup.getExpression?.(name) ??
                lookup.getExpression?.(name.charAt(0).toUpperCase() + name.slice(1));
              if (expression) expression.weight = value;
              else manager.setValue(name, value);
            } catch {
              /* Older VRMs can omit one preset. The rest still blend. */
            }
          };
          for (const preset of ["happy", "relaxed", "surprised", "sad", "angry"]) {
            const target = targets[preset] ?? 0;
            const current = expressionWeights.get(preset) ?? 0;
            const next = Math.abs(target - current) < 0.004 ? target : THREE.MathUtils.lerp(current, target, ease);
            expressionWeights.set(preset, next);
            setExpression(preset, next);
          }
          if (effectiveExpression === "sleep") {
            blinkBlend = 1;
            blinkClosingAt = 0;
          } else if (reacting) {
            blinkBlend = 0;
            blinkClosingAt = 0;
          } else if (blinkClosingAt) {
            const elapsed = now - blinkClosingAt;
            blinkBlend = elapsed < 75 ? 1 : elapsed < 165 ? 0.12 : 0;
            if (elapsed >= 165) blinkClosingAt = 0;
          } else {
            blinkBlend = 0;
            if (now >= nextBlinkAt) {
              blinkClosingAt = now;
              nextBlinkAt = now + 2400 + Math.random() * 3800;
            }
          }
          setExpression("blink", blinkBlend);
        }
        vrm.update(dt);

        // Retarget the garment skeleton to the avatar skeleton by bone name.
        // The garment was bound to the Vivi rest pose, so copying world matrices
        // also scales it from Vivi's native height to the normalised avatar.
        for (const [key, bones] of garmentSkins) {
          if (!garmentCache.get(key)?.visible) continue;
          let boneMap = garmentBoneMaps.get(key);
          if (!boneMap) {
            boneMap = new Map();
            const rest = garmentRestPositions.get(key);
            for (const bone of bones) {
              const exact = vrm.scene.getObjectByName(bone.name);
              if (exact) {
                boneMap.set(bone.name, exact);
                continue;
              }
              const point = rest?.get(bone.name);
              if (!point || !avatarRestPositions) continue;
              let nearest: string | null = null;
              let nearestDistance = Number.POSITIVE_INFINITY;
              for (const [name, position] of avatarRestPositions) {
                const distance = point.distanceToSquared(position);
                if (distance < nearestDistance) {
                  nearestDistance = distance;
                  nearest = name;
                }
              }
              const source = nearest ? vrm.scene.getObjectByName(nearest) : null;
              if (source) boneMap.set(bone.name, source);
            }
            garmentBoneMaps.set(key, boneMap);
          }
          for (const bone of bones) {
            const source = boneMap.get(bone.name);
            if (!source || !bone.parent) continue;
            source.updateWorldMatrix(true, false);
            bone.parent.updateWorldMatrix(true, false);
            const inverse = new THREE.Matrix4().copy(bone.parent.matrixWorld).invert();
            bone.matrix.copy(inverse.multiply(source.matrixWorld));
            bone.matrix.decompose(bone.position, bone.quaternion, bone.scale);
          }
        }

        const blushHead = head();
        if (blushHead) {
          blushHead.updateWorldMatrix(true, false);
          blushHead.getWorldPosition(headWorld);
          blushHead.getWorldQuaternion(headQuaternion);
          const right = new THREE.Vector3(1, 0, 0).applyQuaternion(headQuaternion);
          const up = new THREE.Vector3(0, 1, 0).applyQuaternion(headQuaternion);
          const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(headQuaternion);
          for (let index = 0; index < blushSprites.length; index++) {
            blushSprites[index].position
              .copy(headWorld)
              .addScaledVector(up, MODEL_HEIGHT * 0.03)
              .addScaledVector(forward, MODEL_HEIGHT * 0.068)
              .addScaledVector(right, (index === 0 ? -1 : 1) * MODEL_HEIGHT * 0.027);
          }
          const opacity = effectiveBlush * 0.9;
          blushMaterial.opacity = opacity;
          for (const sprite of blushSprites) sprite.visible = opacity > 0.02;
        }
      }
      renderer.render(scene, camera);
    }
    animate();

    const resize = () => {
      const width = host.clientWidth || 1;
      const height = host.clientHeight || 1;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);

    const track = (event: PointerEvent) => {
      lastActivity = performance.now();
      const rect = host.getBoundingClientRect();
      const nx = ((event.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((event.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      lookTarget.position.x = THREE.MathUtils.clamp(nx * 1.1, -1.1, 1.1);
      lookTarget.position.y = THREE.MathUtils.clamp(1.3 - ny * 0.35, 0.95, 1.65);
    };

    let dragging = false;
    let lastX = 0;
    const down = (event: PointerEvent) => {
      lastActivity = performance.now();
      dragging = true;
      lastX = event.clientX;
      host.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (!dragging || !vrmRef.current) return;
      const delta = (event.clientX - lastX) / 180;
      lastX = event.clientX;
      userRotationY += delta;
    };
    const up = () => {
      dragging = false;
    };
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      camera.position.z = THREE.MathUtils.clamp(camera.position.z + event.deltaY * 0.0015, 1.4, 5.2);
      camera.lookAt(0, CAMERA_TARGET.y, 0);
    };
    host.addEventListener("pointerdown", down);
    host.addEventListener("pointermove", track);
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerup", up);
    host.addEventListener("pointercancel", up);
    host.addEventListener("wheel", wheel, { passive: false });

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      host.removeEventListener("pointerdown", down);
      host.removeEventListener("pointermove", track);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerup", up);
      host.removeEventListener("pointercancel", up);
      host.removeEventListener("wheel", wheel);
      vrmRef.current = null;
      shopFurnitureRef.current = null;
      blushMaterial.dispose();
      blushTexture.dispose();
      if (procedural) {
        disposeProceduralGarments(procedural);
        procedural = null;
      }
      bodyGarmentsRef.current?.dispose();
      bodyGarmentsRef.current = null;
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry?.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) {
            for (const value of Object.values(material)) {
              if (value instanceof THREE.Texture) value.dispose();
            }
            material.dispose();
          }
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [url, onError, roomTheme]);

  // QA hook: reports how many garment vertices sit inside the skin or float
  // off it. It is read-only and does not change the room.
  useEffect(() => {
    const report = () => {
      const scene = sceneRef.current;
      const cloud = bodyCloudRef.current;
      const avatar = vrmRef.current?.scene;
      if (!scene || !cloud || !avatar) return [];
      const groups = new Map<string, THREE.Mesh[]>();
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh) || !object.visible) return;
        const key = object.userData.miraveilGarmentKey as string | undefined;
        if (!key) return;
        const list = groups.get(key) ?? [];
        list.push(object);
        groups.set(key, list);
      });
      const out: {
        key: string;
        vertices: number;
        penetrating: number;
        floating: number;
        maxPenetration: number;
        maxGap: number;
      }[] = [];
      for (const [key, meshes] of groups) {
        let vertices = 0;
        let penetrating = 0;
        let floating = 0;
        let maxPenetration = 0;
        let maxGap = 0;
        for (const mesh of meshes) {
          const result = measureGarmentFit(mesh, cloud, avatar);
          vertices += result.vertices;
          penetrating += result.penetrating;
          floating += result.floating;
          maxPenetration = Math.max(maxPenetration, result.maxPenetration);
          maxGap = Math.max(maxGap, result.maxGap);
        }
        out.push({ key, vertices, penetrating, floating, maxPenetration, maxGap });
      }
      return out;
    };
    (window as unknown as { __miraveilFitReport?: () => unknown }).__miraveilFitReport = report;
    (window as unknown as { __miraveilFitDebug?: () => unknown }).__miraveilFitDebug = () => {
      const cloud = bodyCloudRef.current;
      const scene = sceneRef.current;
      if (!cloud || !scene) return null;
      let first: unknown = null;
      scene.traverse((object) => {
        if (first || !(object instanceof THREE.Mesh) || !object.visible || !object.userData.miraveilGarmentKey) return;
        const attribute = object.geometry.attributes.position;
        if (!attribute) return;
        const point = new THREE.Vector3();
        if (object instanceof THREE.SkinnedMesh) object.getVertexPosition(0, point);
        else point.fromBufferAttribute(attribute, 0);
        object.localToWorld(point);
        first = {
          key: object.userData.miraveilGarmentKey,
          vertex: point.toArray(),
          count: attribute.count,
          position: object.matrixWorld.elements.slice(12, 15),
        };
      });
      return { cloudPoints: cloud.positions.length / 3, cell: cloud.cell, first };
    };
    return () => {
      delete (window as unknown as { __miraveilFitReport?: () => unknown }).__miraveilFitReport;
      delete (window as unknown as { __miraveilFitDebug?: () => unknown }).__miraveilFitDebug;
    };
  }, []);

  useEffect(() => {
    const group = shopFurnitureRef.current;
    if (!group) return;
    const palette = ROOM_PALETTES[(roomTheme as keyof typeof ROOM_PALETTES) ?? "loft"] ?? ROOM_PALETTES.loft;
    fillShopFurniture(group, roomItems ?? [], palette);
  }, [roomItems, roomTheme]);

  useEffect(() => {
    if (vrmRef.current) tintAvatar(vrmRef.current, appearance ?? {});
  }, [appearance, ready]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-[20px] border border-white/[0.08] bg-[radial-gradient(circle_at_50%_12%,#1c1740_0%,#090812_58%,#05050a_100%)]">
      <div ref={mount} className="absolute inset-0 touch-none" aria-label={`${name} in 3D`} />
      {!ready && !failed && (
        <div className="absolute inset-0 grid place-items-center">
          <div className="flex flex-col items-center gap-3">
            <div className="eclipse-loader" />
            <p className="text-[0.68rem] text-[#8b8b9e]">Loading avatar</p>
          </div>
        </div>
      )}
      {failed && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center">
          <div>
            <p className="text-sm text-rose-200">This VRM did not load.</p>
            <p className="mt-1 text-[0.7rem] text-[#8b8b9e]">{failed}</p>
          </div>
        </div>
      )}
      {ready && <span className="absolute bottom-2 left-3 text-[0.58rem] uppercase tracking-[0.16em] text-white/25">VRM · local file</span>}
    </div>
  );
}
