"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { roomItem, type RoomPlacement } from "@/lib/companionCatalog";

export type VrmExpression = "neutral" | "happy" | "sad" | "angry" | "relaxed" | "surprised";
export type VrmMotion = "idle" | "walk" | "sit" | "sleep" | "eat" | "window" | "phone" | "wave";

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
  },
  bottom: {
    jeans: "/models/garments/bottom-jeans.glb",
    skirt: "/models/garments/bottom-skirt.glb",
  },
  dress: { dress: "/models/garments/dress.glb" },
  shoes: {
    sneakers: "/models/garments/shoes-sneakers.glb",
    boots: "/models/garments/shoes-boots.glb",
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

const PRESET: Record<Exclude<VrmExpression, "neutral">, string> = {
  happy: "happy",
  sad: "sad",
  angry: "angry",
  relaxed: "relaxed",
  surprised: "surprised",
};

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
  onError,
  onMotionState,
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
  onError?: (message: string) => void;
  onMotionState?: (state: VrmMotion) => void;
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
  const shopFurnitureRef = useRef<THREE.Group | null>(null);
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
  motionCallbackRef.current = onMotionState;

  useEffect(() => {
    setReady(false);
    setFailed(null);
    const host = mount.current;
    if (!host) return;

    let disposed = false;
    let frame = 0;
    let blinkAt = performance.now() + 2500;
    const baseWardrobe: { mesh: THREE.Mesh; part: "hair" | "tops" | "bottoms" | "shoes" }[] = [];
    const baseMaterials: { material: THREE.Material; part: "hair" | "tops" | "bottoms" | "shoes" }[] = [];
    const bodyMaterials: { material: THREE.MeshStandardMaterial; map: THREE.Texture | null; color: THREE.Color }[] = [];
    const baseHairMaterials: { material: THREE.MeshStandardMaterial; opacity: number; transparent: boolean; depthWrite: boolean; colorWrite: boolean }[] = [];
    const shoeGroups = new Map<THREE.Mesh, { groups: { start: number; count: number; materialIndex?: number }[]; indices: number[] }>();
    const garmentRoot = new THREE.Group();
    garmentRoot.name = "garment-root";
    const garmentCache = new Map<string, THREE.Group>();
    const garmentSkins = new Map<string, THREE.Bone[]>();
    const garmentPending = new Set<string>();
    let sleepBlanket: THREE.Group | null = null;
    new GLTFLoader().load("/models/garments/sleep-blanket.glb", (gltf) => {
      if (disposed) return;
      sleepBlanket = gltf.scene;
      sleepBlanket.visible = false;
      sleepBlanket.position.set(1.55, 0.55, -0.25);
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
    const legCovers = new THREE.Group();
    const legCoverMaterial = new THREE.MeshStandardMaterial({ color: "#f2d6c8", roughness: 0.85 });
    for (const side of [-1, 1]) {
      const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.5, 16), legCoverMaterial);
      cover.position.set(side * 0.1, 0.3, 0);
      legCovers.add(cover);
    }
    legCovers.visible = false;
    scene.add(legCovers);
    const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 30);
    camera.position.set(0, 1.15, 3.4);
    camera.lookAt(0, 0.9, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(palette.hemiSky, palette.hemiGround, 1.7));
    const key = new THREE.DirectionalLight(0xfff1e0, 2.4);
    key.position.set(1.8, 3.2, 2.4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const rim = new THREE.PointLight(palette.rim, 7, 6);
    rim.position.set(-1.8, 1.6, -0.8);
    scene.add(rim);
    const fill = new THREE.PointLight(palette.fill, 5, 5);
    fill.position.set(1.6, 0.7, 1.2);
    scene.add(fill);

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

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 5),
      new THREE.MeshStandardMaterial({ map: floorTexture, roughness: 0.62, metalness: 0.08 }),
    );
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
    const city = new THREE.Mesh(
      new THREE.PlaneGeometry(1.55, 1.15),
      new THREE.MeshStandardMaterial({ map: cityTexture, emissive: 0xffffff, emissiveMap: cityTexture, emissiveIntensity: 0.85, roughness: 0.3 }),
    );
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

    const fixedFurniture = new THREE.Group();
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
    const blanketGeometry = new THREE.PlaneGeometry(1.25, 1.4, 16, 22);
    blanketGeometry.rotateX(-Math.PI / 2);
    const blanketPositions = blanketGeometry.attributes.position;
    for (let index = 0; index < blanketPositions.count; index++) {
      const x = blanketPositions.getX(index);
      const z = blanketPositions.getZ(index);
      // A soft drape over the body: an arch across the chest, sides that
      // fall to the mattress, a raised fold at the waist and a tuck at the feet.
      const arch = Math.max(0, 1 - Math.pow(x / 0.38, 2)) * 0.06;
      const sideDrop = Math.max(0, Math.abs(x) - 0.38) * 0.2;
      const waistFold = Math.exp(-Math.pow((z + 0.35) / 0.11, 2)) * 0.035;
      const footTuck = Math.max(0, z - 0.55) * 0.04;
      blanketPositions.setY(
        index,
        0.012 +
          arch -
          sideDrop +
          waistFold -
          footTuck +
          Math.sin(z * 5.2) * 0.012 +
          Math.cos(x * 8.5) * 0.008,
      );
    }
    blanketGeometry.computeVertexNormals();
    const blanket = new THREE.Mesh(
      blanketGeometry,
      new THREE.MeshStandardMaterial({ color: 0x7c5f9e, roughness: 0.98, side: THREE.DoubleSide }),
    );
    blanket.position.set(1.55, 0.52, 0.0);
    blanket.name = "fixed-blanket";
    fixedFurniture.add(blanket);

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

    const shopFurniture = new THREE.Group();
    shopFurniture.name = "shop-furniture";
    fillShopFurniture(shopFurniture, roomItemsRef.current ?? [], palette);
    room.add(shopFurniture);
    shopFurnitureRef.current = shopFurniture;
    // Fixed furniture is the room. Shop items are additions, never a
    // replacement, so placing one item cannot hide the bed or the desk.
    fixedFurniture.visible = true;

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
      sprite.scale.setScalar(MODEL_HEIGHT * 0.032);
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

        vrm.scene.rotation.y = 0;
        // VRM 0.x uses the opposite forward axis. The helper applies the 180°
        // turn only when metaVersion is "0"; VRM 1 files are left as they are.
        VRMUtils.rotateVRM0(vrm as never);
        vrm.scene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(vrm.scene);
        const size = box.getSize(new THREE.Vector3());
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
              const shoeIndices = object.material.map((material, index) => (/shoe|boot|lace/i.test(material.name || "") ? index : -1)).filter((index) => index >= 0);
              if (shoeIndices.length) shoeGroups.set(object, { groups: object.geometry.groups.map((group: { start: number; count: number; materialIndex?: number }) => ({ ...group })), indices: shoeIndices });
            }
            let meshPart: "hair" | "tops" | "bottoms" | "shoes" | null = /hair/i.test(meshName) ? "hair" : null;
            // VRoid avatars often pack body, top, bottom and shoes into one
            // skinned mesh with separate material groups. Hide the material
            // groups, and hide a dedicated clothing mesh when it has one.
            for (const material of materials) {
              const name = material.name ?? "";
              if (/body/i.test(name) && !/face|outline/i.test(name)) {
                const skin = material as THREE.MeshStandardMaterial;
                bodyMaterials.push({ material: skin, map: skin.map ?? null, color: skin.color?.clone() ?? new THREE.Color("#f2d6c8") });
              }
              const part = /_?hair/i.test(name)
                ? "hair"
                : /tops|_cloth|sleeve|dress|uniform/i.test(name)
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
        // The garment meshes are authored in world units (1.66 m). They must
        // not inherit the avatar's normalisation scale, so they live in the
        // scene and copy the avatar's world transform each frame.
        scene.add(garmentRoot);
        // Update the humanoid once before measuring the rest pose. Without this
        // the bone world matrices can still hold the pre-load values.
        vrm.update(0);
        vrm.scene.updateMatrixWorld(true);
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
    let lastExpression = "";
    const headWorld = new THREE.Vector3();
    const headQuaternion = new THREE.Quaternion();
    const bodyWorld = new THREE.Vector3();
    let motionIndex = 0;
    let motionStarted = performance.now();
    let motionState: VrmMotion = "idle";
    const forcedMotion =
      process.env.NODE_ENV !== "production"
        ? (new URLSearchParams(window.location.search).get("motion") as VrmMotion | null)
        : null;
    if (forcedMotion && MOTION_LABEL[forcedMotion]) motionState = forcedMotion;
    const frontView = new URLSearchParams(window.location.search).get("front") === "1";
    let baseCaptured = false;
    let forcedSent = false;
    let blanketHome: { x: number; y: number; z: number; rx: number } | null = null;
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
      const vrm = vrmRef.current;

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
        const step = forcedMotion ? (forcedStep ?? MOTION_CYCLE[0]) : MOTION_CYCLE[motionIndex];
        if (!forcedMotion && (now - motionStarted) / 1000 >= step.duration) {
          motionIndex = (motionIndex + 1) % MOTION_CYCLE.length;
          motionStarted = now;
          motionState = MOTION_CYCLE[motionIndex].state;
          motionCallbackRef.current?.(motionState);
        }
        const walking = motionState === "walk";
        const sitting = motionState === "sit" || motionState === "eat";
        const sleeping = motionState === "sleep";
        const eating = motionState === "eat";
        const phoning = motionState === "phone";
        const waving = motionState === "wave";
        const atWindow = motionState === "window";
        // The fixed bed is always present. Her feet rest near its foot end, so
        // the head lands on the pillow after the body turns flat.
        const sleepX = 1.55;
        const sleepZ = -0.05;
        const moveTargetX = sleeping ? sleepX : baseX + step.x;
        const moveTargetZ = sleeping ? sleepZ : baseZ + step.z;
        vrm.scene.position.x = THREE.MathUtils.lerp(vrm.scene.position.x, moveTargetX, walking ? 0.045 : 0.08);
        vrm.scene.position.z = THREE.MathUtils.lerp(vrm.scene.position.z, moveTargetZ, walking ? 0.045 : 0.08);
        const bodyY = sleeping ? 0.66 : sitting ? -0.48 : 0;
        vrm.scene.position.y = THREE.MathUtils.lerp(vrm.scene.position.y, baseY + bodyY, 0.08);
        vrm.scene.rotation.x = THREE.MathUtils.lerp(vrm.scene.rotation.x, sleeping ? -Math.PI / 2 : 0, 0.06);
        const facing = frontView ? Math.PI : baseRotationY + userRotationY + (atWindow ? Math.PI : 0);
        vrm.scene.rotation.y = THREE.MathUtils.lerp(vrm.scene.rotation.y, facing, 0.055);
        garmentRoot.position.copy(vrm.scene.position);
        garmentRoot.rotation.set(vrm.scene.rotation.x, vrm.scene.rotation.y - baseRotationY, vrm.scene.rotation.z);
        garmentRoot.scale.setScalar(1);
        phoneProp.visible = phoning;
        if (phoning && rightHandNode) {
          rightHandNode.getWorldPosition(phoneProp.position);
          phoneProp.position.y += 0.03;
        }

        const headNode = head();
        if (headNode && !headBase) headBase = { x: headNode.rotation.x, y: headNode.rotation.y, z: headNode.rotation.z };
        if (headNode && headBase) {
          headNode.rotation.y = headBase.y + Math.sin(now / 1900) * 0.055;
          headNode.rotation.z = headBase.z + Math.sin(now / 2600) * 0.02;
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
        const showShoes = activeShoes === "sneakers" || activeShoes === "boots";
        const load = (type: keyof typeof GARMENT_URLS, value: string) => {
          const url = (GARMENT_URLS[type] as Record<string, string>)[value];
          if (url) loadGarment(`${type}:${value}`, url);
        };
        if (showTop) load("top", activeTop);
        if (showBottom) load("bottom", activeBottom);
        if (showDress) load("dress", activeDress);
        if (showShoes) load("shoes", activeShoes);
        if (activeHair !== "original") load("hair", activeHair);
        const wanted = new Set<string>();
        if (showTop) wanted.add(`top:${activeTop}`);
        if (showBottom) wanted.add(`bottom:${activeBottom}`);
        if (showDress) wanted.add(`dress:${activeDress}`);
        if (showShoes) wanted.add(`shoes:${activeShoes}`);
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
        const hideBaseTop = showDress || showTop;
        const hideBaseBottom = showDress || showBottom;
        const hideBaseHair = activeHair !== "original";
        const hideBaseShoes = activeShoes !== "original" || showDress || showBottom;
        // The bundled bodies paint lace boots into the skin texture. A plain
        // skin material under the new shoe mesh removes that texture cleanly.
        const clearBodyTexture = hideBaseShoes || hideBaseTop || hideBaseBottom || showDress;
        for (const entry of bodyMaterials) {
          if (clearBodyTexture) {
            entry.material.map = null;
            entry.material.color.set("#f2d6c8");
          } else {
            entry.material.map = entry.map;
            entry.material.color.copy(entry.color);
          }
          entry.material.needsUpdate = true;
        }
        for (const [mesh, entry] of shoeGroups) {
          mesh.geometry.groups = hideBaseShoes ? entry.groups.filter((group) => !entry.indices.includes(group.materialIndex ?? 0)) : entry.groups;
        }
        if (hideBaseShoes) {
          vrm.scene.traverse((object) => {
            if (!(object instanceof THREE.Mesh)) return;
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            if (object.name.includes("Bodybaked_5") || materials.some((material) => /shoes/i.test(material.name || ""))) {
              object.visible = false;
            }
          });
        }
        for (const entry of baseWardrobe) {
          const natural =
            (entry.part === "hair" && !hideBaseHair) ||
            (entry.part === "tops" && !hideBaseTop) ||
            (entry.part === "bottoms" && !hideBaseBottom) ||
            (entry.part === "shoes" && !hideBaseShoes);
          entry.mesh.visible = sleeping || natural;
        }
        for (const entry of baseHairMaterials) {
          entry.material.opacity = hideBaseHair ? 0 : entry.opacity;
          entry.material.transparent = hideBaseHair ? true : entry.transparent;
          entry.material.depthWrite = hideBaseHair ? false : entry.depthWrite;
          entry.material.colorWrite = hideBaseHair ? false : entry.colorWrite;
          entry.material.needsUpdate = true;
        }
        if (hideBaseHair) {
          vrm.scene.traverse((object) => {
            if (object instanceof THREE.Mesh && (/hair/i.test(object.name) || (Array.isArray(object.material) ? object.material.some((m) => /hair/i.test(m.name || "")) : /hair/i.test(object.material?.name || "")))) object.visible = false;
          });
        }
        for (const entry of baseMaterials) {
          const bodyMaterial = /body|skin|face|eye|hair|brow|lash|mouth|teeth|tongue|ear|nose|head/i.test(entry.material.name || "");
          const natural = showDress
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
          headNode.rotation.y = headBase.y + 0.55;
        }
        if (eating && headNode && headBase) {
          headNode.rotation.x = headBase.x + 0.18;
        }
        if (phoning && headNode && headBase) {
          headNode.rotation.x = headBase.x + 0.14;
        }


        if (sleepBlanket) sleepBlanket.visible = sleeping;
        legCovers.visible = !sleeping && (showDress || (showBottom && activeBottom === "skirt"));
        const bedBlanket = room.getObjectByName("fixed-blanket") as THREE.Mesh | null;
        if (bedBlanket) {
          bedBlanket.visible = false;
          if (!blanketHome) {
            blanketHome = { x: bedBlanket.position.x, y: bedBlanket.position.y, z: bedBlanket.position.z, rx: bedBlanket.rotation.x };
          }
          const blanketX = sleeping ? 1.55 : blanketHome.x;
          const blanketY = sleeping ? 0.78 : blanketHome.y;
          // Her head rests at the pillow (z -1.68). The blanket starts below it
          // and covers the torso and legs, instead of only the foot end.
          const blanketZ = sleeping ? -0.1 : blanketHome.z;
          bedBlanket.position.x = THREE.MathUtils.lerp(bedBlanket.position.x, blanketX, 0.06);
          bedBlanket.position.y = THREE.MathUtils.lerp(bedBlanket.position.y, blanketY, 0.06);
          bedBlanket.position.z = THREE.MathUtils.lerp(bedBlanket.position.z, blanketZ, 0.06);
          bedBlanket.rotation.x = THREE.MathUtils.lerp(bedBlanket.rotation.x, sleeping ? 0 : blanketHome.rx, 0.06);
          bedBlanket.scale.z = THREE.MathUtils.lerp(bedBlanket.scale.z, sleeping ? 1.02 : 1, 0.06);
          bedBlanket.scale.x = THREE.MathUtils.lerp(bedBlanket.scale.x, sleeping ? 0.96 : 1, 0.06);
          bedBlanket.scale.y = THREE.MathUtils.lerp(bedBlanket.scale.y, sleeping ? 1 : 1, 0.06);
        }

        // Move the frame to the bed while she sleeps. The fixed bed sits at the
        // right edge of the loft, so a fixed camera would hide her completely.
        const focusX = sleeping ? 1.55 : atWindow ? 0.8 : 0;
        camera.position.x = THREE.MathUtils.lerp(camera.position.x, sleeping ? 1.55 : atWindow ? 0.7 : 0, 0.05);
        camera.position.z = THREE.MathUtils.lerp(camera.position.z, sleeping ? 4.05 : atWindow ? 3.0 : 3.4, 0.05);
        camera.position.y = THREE.MathUtils.lerp(camera.position.y, sleeping ? 2.0 : 1.15, 0.05);
        camera.lookAt(focusX, sleeping ? 0.55 : 0.95, sleeping ? -1.0 : atWindow ? -1.2 : 0);

        const manager = vrm.expressionManager;
        if (manager) {
          const wanted = expressionRef.current;
          if (wanted !== lastExpression) {
            for (const preset of Object.values(PRESET)) manager.setValue(preset, 0);
            if (wanted !== "neutral") manager.setValue(PRESET[wanted], 0.82);
            lastExpression = wanted;
          }
          if (now >= blinkAt) {
            manager.setValue("blink", 1);
            setTimeout(() => {
              if (!disposed) manager.setValue("blink", 0);
            }, 105);
            blinkAt = now + 2600 + Math.random() * 3800;
          }
        }
        vrm.update(dt);

        // Retarget the garment skeleton to the avatar skeleton by bone name.
        // The garment was bound to the Vivi rest pose, so copying world matrices
        // also scales it from Vivi's native height to the normalised avatar.
        for (const [key, bones] of garmentSkins) {
          if (!garmentCache.get(key)?.visible) continue;
          for (const bone of bones) {
            const source = vrm.scene.getObjectByName(bone.name);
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
              .addScaledVector(up, MODEL_HEIGHT * 0.04)
              .addScaledVector(forward, MODEL_HEIGHT * 0.055)
              .addScaledVector(right, (index === 0 ? -1 : 1) * MODEL_HEIGHT * 0.031);
          }
          const opacity = blushRef.current * 0.95;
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
      const rect = host.getBoundingClientRect();
      const nx = ((event.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((event.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      lookTarget.position.x = THREE.MathUtils.clamp(nx * 1.1, -1.1, 1.1);
      lookTarget.position.y = THREE.MathUtils.clamp(1.3 - ny * 0.35, 0.95, 1.65);
    };

    let dragging = false;
    let lastX = 0;
    const down = (event: PointerEvent) => {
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
      camera.lookAt(0, 0.9, 0);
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
