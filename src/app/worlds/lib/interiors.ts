import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { pbrMaterial, type PbrName } from "@/lib/pbr-textures";
import type { Collider, Poi } from "./city-types";
import type { DistrictId } from "./types";

/**
 * Walk-in interiors for the four districts. Each room is built once, parked far
 * from the city at INTERIOR_ORIGIN and shown when the player steps through an
 * "enter" spot. The engine swaps bounds, colliders, POIs and weather while the
 * player is inside. Floors and walls use the same Poly Haven CC0 photo sets as
 * the streets.
 */

export const INTERIOR_ORIGIN = { x: 420, z: 0 };

export type InteriorDef = {
  key: string;
  district: DistrictId;
  name: string;
  subtitle: string;
  colour: string;
  w: number;
  d: number;
  h: number;
  floor: PbrName;
  wall: PbrName;
  floorTint: number;
  wallTint: number;
  light: number;
  lightIntensity: number;
  set: "ramen" | "arcade" | "tea" | "gallery" | "atelier" | "lobby" | "hall" | "veil-arcade";
};

export const INTERIORS: InteriorDef[] = [
  {
    key: "neon-ramen",
    district: "neon-downtown",
    name: "Midnight Ramen",
    subtitle: "Inside the noodle bar",
    colour: "#ffb347",
    w: 13,
    d: 9,
    h: 4.2,
    floor: "tile",
    wall: "plaster",
    floorTint: 0x7d8494,
    wallTint: 0x8a7f86,
    light: 0xffb066,
    lightIntensity: 34,
    set: "ramen",
  },
  {
    key: "neon-arcade",
    district: "neon-downtown",
    name: "Neon Arcade",
    subtitle: "Inside the game centre",
    colour: "#ff4fd8",
    w: 14,
    d: 10,
    h: 4.4,
    floor: "tile",
    wall: "concrete",
    floorTint: 0x4a4f66,
    wallTint: 0x55507a,
    light: 0xff4fd8,
    lightIntensity: 30,
    set: "arcade",
  },
  {
    key: "sakura-tea",
    district: "sakura-district",
    name: "Sakura Tea House",
    subtitle: "Inside the tea room",
    colour: "#86efac",
    w: 12,
    d: 9,
    h: 3.6,
    floor: "wood",
    wall: "plaster",
    floorTint: 0xc9a37c,
    wallTint: 0xf1e2cc,
    light: 0xffcf9a,
    lightIntensity: 30,
    set: "tea",
  },
  {
    key: "sakura-gallery",
    district: "sakura-district",
    name: "Yukata Gallery",
    subtitle: "Inside the fabric shop",
    colour: "#c4b5fd",
    w: 12,
    d: 9,
    h: 3.8,
    floor: "wood",
    wall: "plaster",
    floorTint: 0xb08a6a,
    wallTint: 0xf3e6d4,
    light: 0xffd9e8,
    lightIntensity: 30,
    set: "gallery",
  },
  {
    key: "loft-atelier",
    district: "rooftop-loft",
    name: "Wardrobe Atelier",
    subtitle: "Inside the dressing studio",
    colour: "#c4b5fd",
    w: 11,
    d: 8,
    h: 3.6,
    floor: "wood",
    wall: "brick",
    floorTint: 0x9a8a7c,
    wallTint: 0xb8a59a,
    light: 0xffe0c0,
    lightIntensity: 30,
    set: "atelier",
  },
  {
    key: "loft-lobby",
    district: "rooftop-loft",
    name: "Sky Lobby",
    subtitle: "Inside the penthouse lobby",
    colour: "#7dd3fc",
    w: 12,
    d: 9,
    h: 3.8,
    floor: "tile",
    wall: "plaster",
    floorTint: 0xaeb4c8,
    wallTint: 0xc8ccdc,
    light: 0xcfe6ff,
    lightIntensity: 30,
    set: "lobby",
  },
  {
    key: "aether-hall",
    district: "aetherveil",
    name: "Cast Hall",
    subtitle: "Inside the hall of the seven",
    colour: "#52e6ff",
    w: 15,
    d: 10,
    h: 5.0,
    floor: "tile",
    wall: "plaster",
    floorTint: 0x6f7aa8,
    wallTint: 0x8e93c4,
    light: 0x9fd8ff,
    lightIntensity: 38,
    set: "hall",
  },
  {
    key: "aether-arcade",
    district: "aetherveil",
    name: "Veil Arcade",
    subtitle: "Inside the arcade lounge",
    colour: "#a78bfa",
    w: 13,
    d: 9,
    h: 4.2,
    floor: "tile",
    wall: "concrete",
    floorTint: 0x4c4c78,
    wallTint: 0x5c5590,
    light: 0xa78bfa,
    lightIntensity: 32,
    set: "veil-arcade",
  },
];

/**
 * Local floor spots where visiting residents stand in each room, kept clear of
 * furniture and colliders. The engine picks one spot per resident on duty.
 */
const NPC_SPOTS: Record<string, { x: number; z: number }[]> = {
  "neon-ramen": [{ x: 0, z: 0.4 }, { x: -2.3, z: 1.2 }, { x: 2.3, z: 0.9 }],
  "neon-arcade": [{ x: 0, z: 0.2 }, { x: -2.8, z: -0.2 }, { x: 2.8, z: -0.2 }],
  "sakura-tea": [{ x: 0, z: 0.4 }, { x: -1.5, z: -2.0 }, { x: 1.5, z: -2.0 }],
  "sakura-gallery": [{ x: 0, z: 0.2 }, { x: -1.8, z: -1.4 }, { x: 1.6, z: -1.4 }],
  "loft-atelier": [{ x: 0, z: 0.2 }, { x: -1.5, z: 0.9 }, { x: 1.3, z: -0.9 }],
  "loft-lobby": [{ x: 0, z: -0.8 }, { x: -2.0, z: -2.0 }, { x: 1.0, z: -2.4 }],
  "aether-hall": [{ x: 2.6, z: -0.8 }, { x: -2.6, z: -0.8 }, { x: 2.8, z: 1.8 }],
  "aether-arcade": [{ x: 0, z: 0.4 }, { x: -2.6, z: 0.0 }, { x: 2.6, z: 0.0 }],
};

/** World position for the n-th resident standing inside this room, or null. */
export function interiorNpcSpot(key: string, index: number): { x: number; z: number } | null {
  const spots = NPC_SPOTS[key];
  if (!spots || spots.length === 0) return null;
  const spot = spots[Math.min(Math.max(0, index), spots.length - 1)];
  return { x: INTERIOR_ORIGIN.x + spot.x, z: INTERIOR_ORIGIN.z + spot.z };
}

export function interiorByKey(key: string): InteriorDef | undefined {
  return INTERIORS.find((i) => i.key === key);
}

export function interiorsFor(district: DistrictId): InteriorDef[] {
  return INTERIORS.filter((i) => i.district === district);
}

export type InteriorInstance = {
  def: InteriorDef;
  group: THREE.Group;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  colliders: Collider[];
  pois: Poi[];
  spawn: { x: number; z: number };
  setVisible(visible: boolean): void;
  update(t: number, dt: number): void;
  dispose(): void;
};

/** Builds a room at INTERIOR_ORIGIN. All layout numbers below are local (room centre = 0,0). */
export function buildInterior(def: InteriorDef): InteriorInstance {
  const group = new THREE.Group();
  group.name = `interior-${def.key}`;
  group.position.set(INTERIOR_ORIGIN.x, 0, INTERIOR_ORIGIN.z);
  group.visible = false;

  const { w, d, h } = def;
  const colliders: Collider[] = [];
  const animated: ((t: number, dt: number) => void)[] = [];
  const disposables: { dispose(): void }[] = [];

  const std = (color: number, rough = 0.62, metal = 0.08, emissive?: number, ei = 0) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...(emissive !== undefined ? { emissive, emissiveIntensity: ei } : {}) });
    disposables.push(m);
    return m;
  };
  const glow = (color: number, power = 1.4) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });
    disposables.push(m);
    return m;
  };
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group) => {
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const solid = (minX: number, maxX: number, minZ: number, maxZ: number) => colliders.push({ minX, maxX, minZ, maxZ });

  /* room shell */
  const floorMat = pbrMaterial(def.floor, Math.max(2, w / 2.6), Math.max(2, d / 2.6), { color: def.floorTint, roughness: 0.72, metalness: 0.1 });
  const wallMat = pbrMaterial(def.wall, Math.max(2, w / 3), 1, { color: def.wallTint, roughness: 0.82, metalness: 0.02 });
  const wallMatSide = pbrMaterial(def.wall, Math.max(2, d / 3), 1, { color: def.wallTint, roughness: 0.82, metalness: 0.02 });
  disposables.push(floorMat, wallMat, wallMatSide);
  const shell = add(new THREE.BoxGeometry(w, 0.12, d), floorMat, 0, -0.06, 0);
  shell.receiveShadow = true;
  const wallH = h + 0.4;
  add(new THREE.BoxGeometry(w + 0.6, wallH, 0.3), wallMat, 0, wallH / 2 - 0.3, -d / 2 - 0.15);
  add(new THREE.BoxGeometry(w + 0.6, wallH, 0.3), wallMat, 0, wallH / 2 - 0.3, d / 2 + 0.15);
  add(new THREE.BoxGeometry(0.3, wallH, d + 0.6), wallMatSide, -w / 2 - 0.15, wallH / 2 - 0.3, 0);
  add(new THREE.BoxGeometry(0.3, wallH, d + 0.6), wallMatSide, w / 2 + 0.15, wallH / 2 - 0.3, 0);
  // skirting and ceiling
  const trim = std(0x15161f, 0.5, 0.4);
  add(new THREE.BoxGeometry(w, 0.14, 0.08), trim, 0, 0.08, -d / 2 + 0.05);
  add(new THREE.BoxGeometry(w, 0.14, 0.08), trim, 0, 0.08, d / 2 - 0.05);
  add(new THREE.BoxGeometry(0.08, 0.14, d), trim, -w / 2 + 0.05, 0.08, 0);
  add(new THREE.BoxGeometry(0.08, 0.14, d), trim, w / 2 - 0.05, 0.08, 0);
  add(new THREE.BoxGeometry(w + 0.6, 0.16, d + 0.6), std(0x0a0b13, 0.95, 0.05), 0, h + 0.08, 0);

  /* exit door on the south wall (+z) with a glowing frame and floor pad */
  const door = add(new RoundedBoxGeometry(1.9, 2.5, 0.14, 2, 0.05), std(0x1b1d2a, 0.5, 0.5), 0, 1.25, d / 2 - 0.1);
  door.name = "exit-door";
  add(new THREE.BoxGeometry(2.1, 0.07, 0.1), glow(new THREE.Color(def.colour).getHex(), 1.7), 0, 2.56, d / 2 - 0.12);
  add(new THREE.BoxGeometry(0.07, 2.5, 0.1), glow(new THREE.Color(def.colour).getHex(), 1.7), -1.0, 1.25, d / 2 - 0.12);
  add(new THREE.BoxGeometry(0.07, 2.5, 0.1), glow(new THREE.Color(def.colour).getHex(), 1.7), 1.0, 1.25, d / 2 - 0.12);
  const pad = add(new THREE.RingGeometry(0.62, 0.74, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(def.colour), transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0.03, d / 2 - 1.05);
  pad.rotation.x = -Math.PI / 2;
  disposables.push(pad.material as THREE.Material);
  animated.push((t) => {
    pad.scale.setScalar(1 + Math.sin(t * 2.2) * 0.05);
    (pad.material as THREE.MeshBasicMaterial).opacity = 0.68 + Math.sin(t * 2.2) * 0.16;
  });

  /* lights */
  const lamp1 = new THREE.PointLight(def.light, def.lightIntensity * 0.18, 18, 1.7);
  lamp1.position.set(0, h - 0.5, -d * 0.18);
  const lamp2 = new THREE.PointLight(0xffffff, def.lightIntensity * 0.16, 16, 1.8);
  lamp2.position.set(0, h - 0.7, d * 0.3);
  group.add(lamp1, lamp2, new THREE.AmbientLight(def.light, 0.4));

  /* shared prop helpers */
  const counter = (cx: number, cz: number, cw: number, cd: number, bodyColor: number, topColor: number, height = 1.05) => {
    add(new RoundedBoxGeometry(cw, height, cd, 2, 0.06), std(bodyColor, 0.55, 0.2), cx, height / 2, cz);
    add(new THREE.BoxGeometry(cw + 0.12, 0.07, cd + 0.12), std(topColor, 0.38, 0.12), cx, height + 0.03, cz);
    solid(cx - cw / 2 - 0.06, cx + cw / 2 + 0.06, cz - cd / 2 - 0.06, cz + cd / 2 + 0.06);
  };
  const table = (cx: number, cz: number, tw = 1.0, td = 0.8, th = 0.74, color = 0x3a2a24) => {
    add(new THREE.CylinderGeometry(tw / 2, tw / 2, 0.06, 20), std(color, 0.42, 0.1), cx, th, cz);
    add(new THREE.CylinderGeometry(0.07, 0.12, th, 12), std(0x18181f, 0.5, 0.5), cx, th / 2, cz);
    void td;
    solid(cx - tw / 2, cx + tw / 2, cz - tw / 2, cz + tw / 2);
  };
  const stool = (cx: number, cz: number, color = 0xc23b3b) => {
    add(new THREE.CylinderGeometry(0.2, 0.22, 0.07, 16), std(color, 0.5, 0.1), cx, 0.62, cz);
    add(new THREE.CylinderGeometry(0.04, 0.06, 0.62, 10), std(0x1b1b24, 0.4, 0.7), cx, 0.31, cz);
  };
  const lantern = (lx: number, ly: number, lz: number, color: number, power = 1.8) => {
    const m = add(new THREE.SphereGeometry(0.2, 14, 12), glow(color, power), lx, ly, lz);
    m.scale.set(1, 1.25, 1);
    add(new THREE.CylinderGeometry(0.015, 0.015, 0.55, 6), std(0x1a1a22, 0.6, 0.4), lx, ly + 0.5, lz);
    add(new THREE.CylinderGeometry(0.11, 0.13, 0.05, 12), std(0x1a1a22, 0.6, 0.4), lx, ly + 0.26, lz);
    add(new THREE.CylinderGeometry(0.11, 0.13, 0.05, 12), std(0x1a1a22, 0.6, 0.4), lx, ly - 0.26, lz);
  };
  const strip = (sx: number, sy: number, sz: number, color: number, power = 1.5) => add(new THREE.BoxGeometry(sx, 0.06, sz), glow(color, power), 0, sy, 0);
  const plant = (px: number, pz: number, scale = 1) => {
    add(new THREE.CylinderGeometry(0.26 * scale, 0.2 * scale, 0.42 * scale, 14), std(0x3a2e2a, 0.8, 0.05), px, 0.21 * scale, pz);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const leaf = add(new THREE.SphereGeometry(0.2 * scale, 10, 8), std(0x2f7a4a, 0.7, 0.05), px + Math.cos(a) * 0.2 * scale, (0.62 + (i % 3) * 0.12) * scale, pz + Math.sin(a) * 0.2 * scale);
      leaf.scale.set(0.55, 1.3, 0.55);
      leaf.rotation.z = Math.cos(a) * 0.5;
    }
    solid(px - 0.3 * scale, px + 0.3 * scale, pz - 0.3 * scale, pz + 0.3 * scale);
  };
  const cabinet = (cx: number, cz: number, facing: 1 | -1, color: number, screen: number, phase: number) => {
    // facing 1 = screen faces +z, -1 = screen faces -z
    add(new RoundedBoxGeometry(0.95, 1.9, 0.8, 2, 0.05), std(0x161826, 0.5, 0.35, color, 0.08), cx, 0.95, cz);
    const scr = new THREE.MeshBasicMaterial({ color: new THREE.Color(screen) });
    disposables.push(scr);
    const mesh = add(new THREE.PlaneGeometry(0.74, 0.56), scr, cx, 1.34, cz + facing * 0.41);
    if (facing < 0) mesh.rotation.y = Math.PI;
    const panel = add(new THREE.BoxGeometry(0.8, 0.2, 0.3), std(0x22243a, 0.4, 0.5), cx, 0.98, cz + facing * 0.5);
    void panel;
    const btn = add(new THREE.BoxGeometry(0.06, 0.06, 0.03), glow(color, 1.8), cx - 0.2, 0.98, cz + facing * 0.66);
    const btn2 = add(new THREE.BoxGeometry(0.06, 0.06, 0.03), glow(screen, 1.8), cx + 0.1, 0.98, cz + facing * 0.66);
    void btn;
    void btn2;
    const top = add(new THREE.BoxGeometry(0.99, 0.2, 0.84), glow(color, 1.2), cx, 1.98, cz);
    void top;
    animated.push((t) => {
      const k = 0.62 + Math.sin(t * (2.1 + phase) + phase) * 0.28;
      scr.color.set(screen).multiplyScalar(k + 0.4);
    });
    solid(cx - 0.52, cx + 0.52, cz - 0.45, cz + 0.45);
  };
  const chair = (cx: number, cz: number, rot: number, color = 0x2a2c3e) => {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    g.rotation.y = rot;
    group.add(g);
    add(new RoundedBoxGeometry(0.72, 0.14, 0.7, 2, 0.05), std(color, 0.6, 0.08), 0, 0.46, 0, g);
    add(new RoundedBoxGeometry(0.72, 0.62, 0.12, 2, 0.05), std(color, 0.6, 0.08), 0, 0.82, -0.3, g);
    for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.035, 0.035, 0.44, 8), std(0x15151c, 0.5, 0.5), sx * 0.28, 0.22, -0.26, g);
    add(new THREE.CylinderGeometry(0.035, 0.035, 0.44, 8), std(0x15151c, 0.5, 0.5), 0, 0.22, 0.26, g);
    solid(cx - 0.4, cx + 0.4, cz - 0.4, cz + 0.4);
  };

  /* per-interior fittings */
  switch (def.set) {
    case "ramen": {
      // counter across the back with kitchen shelf behind it
      counter(0, -d / 2 + 1.35, 7.4, 0.95, 0x2a2733, 0x8a5a3a, 1.08);
      for (let i = 0; i < 6; i++) stool(-2.9 + i * 1.16, -d / 2 + 2.35, i % 2 ? 0xb93a3a : 0x22243a);
      add(new THREE.BoxGeometry(6.8, 0.18, 0.5), std(0x1c1c28, 0.6, 0.3), 0, 2.72, -d / 2 + 0.33);
      for (let i = 0; i < 5; i++) {
        const c = i % 2 ? 0xffb347 : 0xff5a5a;
        add(new THREE.BoxGeometry(0.9, 0.08, 0.08), glow(c, 1.7), -2.4 + i * 1.2, 2.94, -d / 2 + 0.36);
        add(new THREE.BoxGeometry(0.62, 0.34, 0.06), std(0xd9d2c2, 0.7, 0.02), -2.4 + i * 1.2, 2.36, -d / 2 + 0.36);
      }
      for (const px of [-4.4, -3.1, 3.1, 4.4]) {
        add(new THREE.CylinderGeometry(0.24, 0.22, 0.36, 16), std(0xb8bcc8, 0.3, 0.8), px, 1.3, -d / 2 + 1.3);
        add(new THREE.CylinderGeometry(0.06, 0.06, 0.09, 10), glow(0xffffff, 0.8), px, 1.52, -d / 2 + 1.3);
      }
      for (const lx of [-4.6, -1.6, 1.6, 4.6]) lantern(lx, 3.1, -d / 2 + 3.4, 0xff7a3c, 1.9);
      table(-4.2, 1.4, 1.05, 1.05, 0.74, 0x3a2a24);
      stool(-4.2, 2.2, 0xb93a3a);
      stool(-4.2, 0.6, 0xb93a3a);
      table(4.2, 1.4, 1.05, 1.05, 0.74, 0x3a2a24);
      stool(4.2, 2.2, 0xb93a3a);
      stool(4.2, 0.6, 0xb93a3a);
      add(new THREE.BoxGeometry(0.5, 0.7, 0.06), glow(0x67e8f9, 1.1), w / 2 - 0.22, 2.4, -1.2).rotation.y = -Math.PI / 2;
      add(new THREE.BoxGeometry(0.5, 0.7, 0.06), glow(0xff4fd8, 1.1), w / 2 - 0.22, 2.4, 0.4).rotation.y = -Math.PI / 2;
      plant(-w / 2 + 1.0, d / 2 - 1.2, 0.9);
      break;
    }
    case "arcade":
    case "veil-arcade": {
      const base = def.set === "veil-arcade" ? 0xa78bfa : 0xff4fd8;
      const alt = def.set === "veil-arcade" ? 0x52e6ff : 0x2ee6ff;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const z = -3.0 + i * 1.9;
          cabinet(side * (w / 2 - 1.5), z, side > 0 ? -1 : 1, i % 2 ? base : alt, i % 2 ? 0xffd166 : alt, i * 0.7 + (side > 0 ? 1.3 : 0));
        }
      }
      counter(0, -d / 2 + 1.2, 5.6, 0.85, 0x1d2036, 0x30355a, 1.05);
      for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.42, 0.3, 0.3), std(i % 2 ? 0xffd166 : 0x8b5cf6, 0.5, 0.2, i % 2 ? 0xffd166 : 0x8b5cf6, 0.35), -2.0 + i * 0.8, 1.24, -d / 2 + 1.15);
      strip(w - 2.4, h - 0.35, 0.07, base, 1.8);
      for (const sz of [-2.2, 2.2]) add(new THREE.BoxGeometry(0.07, 0.06, d - 3.2), glow(alt, 1.5), sz * 1.6, h - 0.45, 1.2);
      plant(-w / 2 + 1.0, d / 2 - 1.1, 0.85);
      chair(w / 2 - 0.9, d / 2 - 1.5, -0.6, 0x232640);
      break;
    }
    case "tea": {
      // low tables on woven tatami mats with cushions
      const mat = pbrMaterial("wood", 1, 1, { color: 0xd8c08a, roughness: 0.95, metalness: 0 });
      disposables.push(mat);
      const cushion = (cx: number, cz: number, color: number) => {
        add(new THREE.CylinderGeometry(0.34, 0.36, 0.1, 18), std(color, 0.8, 0.02), cx, 0.11, cz);
      };
      for (const [tx, tz] of [[-3.2, -0.6], [3.2, -0.6], [-3.2, 2.2], [3.2, 2.2]]) {
        add(new THREE.BoxGeometry(2.4, 0.035, 2.3), mat, tx, 0.02, tz);
        add(new THREE.BoxGeometry(2.42, 0.04, 0.05), std(0x2a3a2a, 0.8, 0.02), tx, 0.03, tz);
        add(new THREE.BoxGeometry(0.05, 0.04, 2.32), std(0x2a3a2a, 0.8, 0.02), tx, 0.03, tz);
        add(new THREE.BoxGeometry(1.5, 0.1, 0.9), std(0x3a2a24, 0.45, 0.08), tx, 0.42, tz);
        add(new THREE.BoxGeometry(1.3, 0.26, 0.7), std(0x2a1e1b, 0.6, 0.06), tx, 0.25, tz);
        solid(tx - 0.8, tx + 0.8, tz - 0.5, tz + 0.5);
        cushion(tx, tz + 0.85, 0xb84a5a);
        cushion(tx, tz - 0.85, 0xd98a5a);
      }
      counter(0, -d / 2 + 1.2, 5.2, 0.8, 0x3a2a24, 0x7a5a3a, 0.95);
      add(new THREE.SphereGeometry(0.22, 16, 12), std(0x1a1a1e, 0.35, 0.7), 0, 1.22, -d / 2 + 1.15);
      add(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 8), std(0x1a1a1e, 0.5, 0.5), 0, 1.5, -d / 2 + 1.15);
      for (const bx of [-1.7, -1.2, 1.2, 1.7]) add(new THREE.CylinderGeometry(0.07, 0.05, 0.09, 12), std(0xf2efe6, 0.4, 0.05), bx, 1.04, -d / 2 + 1.15);
      for (const lx of [-3.8, -1.3, 1.3, 3.8]) lantern(lx, 2.9, -d / 2 + 3.6, 0xffc47a, 1.9);
      // shoji screens on the side walls
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const z = -2.4 + i * 2.4;
          const p = add(new THREE.PlaneGeometry(2.0, 2.0), std(0xf6ecd8, 0.9, 0.02, 0xffe9c4, 0.5), side * (w / 2 - 0.2), 1.65, z);
          p.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        }
      }
      plant(-w / 2 + 1.0, d / 2 - 1.2, 0.85);
      break;
    }
    case "gallery": {
      // yukata racks with hanging fabric panels on both sides and at the back
      const colours = [0xf472b6, 0x60a5fa, 0xc084fc, 0xfb7185, 0x34d399, 0xfbbf24, 0xf87171, 0x38bdf8, 0xe879f9];
      const rack = (rx: number, rz: number, rot: number, n: number) => {
        const g = new THREE.Group();
        g.position.set(rx, 0, rz);
        g.rotation.y = rot;
        group.add(g);
        add(new THREE.BoxGeometry(n * 0.62 + 0.3, 0.07, 0.08), std(0x2a1e1a, 0.5, 0.3), 0, 1.86, 0, g);
        for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.08, 1.86, 0.08), std(0x2a1e1a, 0.5, 0.3), sx * (n * 0.31 + 0.1), 0.93, 0, g);
        for (let i = 0; i < n; i++) {
          const c = colours[(i + Math.abs(Math.round(rx + rz))) % colours.length];
          add(new THREE.BoxGeometry(0.46, 1.25, 0.07), std(c, 0.75, 0.03, c, 0.12), -n * 0.31 + 0.31 + i * 0.62, 1.16, 0.02, g);
          add(new THREE.BoxGeometry(0.5, 0.12, 0.09), std(0xf6ecd8, 0.7, 0.02), -n * 0.31 + 0.31 + i * 0.62, 1.66, 0.02, g);
        }
        solid(rx - (Math.abs(Math.cos(rot)) > 0.5 ? 0.4 : n * 0.35), rx + (Math.abs(Math.cos(rot)) > 0.5 ? 0.4 : n * 0.35), rz - (Math.abs(Math.cos(rot)) > 0.5 ? n * 0.35 : 0.4), rz + (Math.abs(Math.cos(rot)) > 0.5 ? n * 0.35 : 0.4));
      };
      rack(-w / 2 + 1.2, -1.4, Math.PI / 2, 3);
      rack(-w / 2 + 1.2, 2.0, Math.PI / 2, 3);
      rack(w / 2 - 1.2, -1.4, -Math.PI / 2, 3);
      rack(w / 2 - 1.2, 2.0, -Math.PI / 2, 3);
      rack(-2.2, -d / 2 + 1.0, 0, 4);
      rack(2.2, -d / 2 + 1.0, 0, 4);
      // mirror with glowing frame on the back wall
      add(new THREE.PlaneGeometry(2.0, 2.2), std(0xcfe6f5, 0.08, 0.9, 0x9fd8ff, 0.25), 0, 1.55, -d / 2 + 0.18);
      add(new THREE.BoxGeometry(2.2, 0.07, 0.08), glow(0xffd9a0, 1.6), 0, 2.7, -d / 2 + 0.2);
      counter(w / 2 - 3.2, d / 2 - 1.4, 2.2, 0.8, 0x3a2a24, 0x7a5a3a, 0.95);
      for (const lx of [-4.2, -1.6, 1.6, 4.2]) lantern(lx, 2.95, 0.6, 0xffd9a0, 1.5);
      break;
    }
    case "atelier": {
      const rack = (rx: number, rz: number, rot: number, n: number, base: number) => {
        const g = new THREE.Group();
        g.position.set(rx, 0, rz);
        g.rotation.y = rot;
        group.add(g);
        add(new THREE.BoxGeometry(n * 0.62 + 0.3, 0.07, 0.08), std(0x2a2a36, 0.4, 0.6), 0, 1.86, 0, g);
        for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.08, 1.86, 0.08), std(0x2a2a36, 0.4, 0.6), sx * (n * 0.31 + 0.1), 0.93, 0, g);
        for (let i = 0; i < n; i++) {
          const c = [0x8b5cf6, 0xf472b6, 0x38bdf8, 0xfbbf24, 0x34d399, 0xf87171][(i + base) % 6];
          add(new THREE.BoxGeometry(0.46, 1.25, 0.07), std(c, 0.7, 0.05, c, 0.14), -n * 0.31 + 0.31 + i * 0.62, 1.16, 0.02, g);
          add(new THREE.BoxGeometry(0.5, 0.1, 0.09), std(0xe8e8f2, 0.6, 0.05), -n * 0.31 + 0.31 + i * 0.62, 1.66, 0.02, g);
        }
      };
      rack(-w / 2 + 1.2, -1.4, Math.PI / 2, 3, 0);
      rack(-w / 2 + 1.2, 1.9, Math.PI / 2, 3, 2);
      rack(w / 2 - 1.2, -1.2, -Math.PI / 2, 4, 1);
      solid(-w / 2 + 0.5, -w / 2 + 1.9, -2.8, 0.2);
      solid(-w / 2 + 0.5, -w / 2 + 1.9, 0.5, 3.4);
      solid(w / 2 - 2.2, w / 2 - 0.4, -3.1, 0.8);
      // vanity mirror with bulbs
      add(new RoundedBoxGeometry(2.4, 0.55, 0.55, 2, 0.06), std(0x1f2030, 0.5, 0.3), 0, 0.275, -d / 2 + 1.0);
      add(new THREE.PlaneGeometry(1.7, 1.9), std(0xd8e8f8, 0.06, 0.9, 0xbfe0ff, 0.3), 0, 1.58, -d / 2 + 0.28);
      for (let i = 0; i < 7; i++) add(new THREE.SphereGeometry(0.06, 8, 8), glow(0xffe8c0, 2.2), -0.9 + i * 0.3, 2.62, -d / 2 + 0.3);
      for (let i = 0; i < 2; i++) add(new THREE.SphereGeometry(0.06, 8, 8), glow(0xffe8c0, 2.2), i ? 0.96 : -0.96, 2.4, -d / 2 + 0.3);
      add(new RoundedBoxGeometry(1.9, 0.8, 0.8, 2, 0.1), std(0x5b4ab0, 0.8, 0.04), 3.6, 0.42, 1.6);
      add(new RoundedBoxGeometry(1.9, 0.12, 0.8, 2, 0.06), std(0x5b4ab0, 0.8, 0.04), 3.6, 0.04, 1.45);
      solid(2.65, 4.55, 1.2, 2.0);
      plant(-w / 2 + 1.0, d / 2 - 1.1, 0.9);
      strip(w - 3.2, h - 0.3, 0.07, 0xffd9b0, 1.2);
      break;
    }
    case "lobby": {
      // elevator doors on the back wall
      add(new RoundedBoxGeometry(2.6, 2.5, 0.25, 2, 0.05), std(0x2a3044, 0.3, 0.8), 0, 1.25, -d / 2 + 0.28);
      for (const sx of [-1, 1]) add(new RoundedBoxGeometry(1.16, 2.3, 0.08, 2, 0.03), std(0x9aa4c0, 0.22, 0.9), sx * 0.6, 1.25, -d / 2 + 0.43);
      add(new THREE.BoxGeometry(0.05, 2.3, 0.06), glow(0x7dd3fc, 2.0), 0, 1.25, -d / 2 + 0.47);
      add(new THREE.BoxGeometry(2.8, 0.09, 0.1), glow(0x7dd3fc, 1.8), 0, 2.62, -d / 2 + 0.44);
      add(new THREE.BoxGeometry(0.5, 0.16, 0.05), glow(0xffd166, 1.4), 0, 2.88, -d / 2 + 0.3);
      // bench along the left wall and a low table with plant on the right
      add(new RoundedBoxGeometry(0.7, 0.45, 3.2, 2, 0.08), std(0x3a4258, 0.6, 0.15), -w / 2 + 0.85, 0.32, 0.6);
      add(new RoundedBoxGeometry(0.18, 0.7, 3.2, 2, 0.06), std(0x3a4258, 0.6, 0.15), -w / 2 + 0.5, 0.8, 0.6);
      solid(-w / 2, -w / 2 + 1.3, -1.0, 2.2);
      for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.06, 0.08, 0.14, 10), glow(0xbfe6ff, 1.2), -w / 2 + 0.9, 0.6, -0.7 + i * 0.85);
      plant(w / 2 - 1.1, -1.6, 1.1);
      plant(w / 2 - 1.1, 1.8, 1.0);
      counter(1.6, 1.6, 3.2, 0.8, 0x262c40, 0xd8ddf0, 0.98);
      add(new RoundedBoxGeometry(1.0, 1.7, 0.6, 2, 0.08), std(0x1d2238, 0.45, 0.4, 0x7dd3fc, 0.2), 3.4, 0.85, -d / 2 + 0.6);
      add(new THREE.PlaneGeometry(0.8, 1.2), glow(0x9fe8ff, 1.15), 3.4, 1.05, -d / 2 + 0.92);
      for (const lx of [-2.6, 2.6]) {
        const m = add(new THREE.CylinderGeometry(0.34, 0.4, 0.08, 20), glow(0xffe2b0, 1.7), lx, h - 0.14, 0.4);
        void m;
      }
      break;
    }
    case "hall":
    default: {
      // six glowing columns and a hologram table in the centre
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const z = -3.0 + i * 3.0;
          add(new THREE.CylinderGeometry(0.3, 0.36, h - 0.3, 18), std(0xe8ecff, 0.35, 0.35, 0x9fd8ff, 0.35), sx * (w / 2 - 2.4), (h - 0.3) / 2, z);
          add(new THREE.TorusGeometry(0.4, 0.045, 8, 28), glow(i % 2 ? 0x52e6ff : 0xa78bfa, 1.8), sx * (w / 2 - 2.4), 0.35, z).rotation.x = Math.PI / 2;
          add(new THREE.TorusGeometry(0.4, 0.045, 8, 28), glow(i % 2 ? 0xa78bfa : 0x52e6ff, 1.8), sx * (w / 2 - 2.4), h - 0.6, z).rotation.x = Math.PI / 2;
          solid(sx * (w / 2 - 2.4) - 0.38, sx * (w / 2 - 2.4) + 0.38, z - 0.38, z + 0.38);
        }
      }
      add(new THREE.CylinderGeometry(1.25, 1.45, 0.5, 32), std(0x1c2240, 0.3, 0.75), 0, 0.25, 0);
      add(new THREE.TorusGeometry(1.3, 0.045, 8, 40), glow(0x52e6ff, 1.9), 0, 0.52, 0).rotation.x = Math.PI / 2;
      const holo = new THREE.Group();
      holo.position.set(0, 1.15, 0);
      group.add(holo);
      const holoMat = new THREE.MeshBasicMaterial({ color: 0x52e6ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
      disposables.push(holoMat);
      const ringA = add(new THREE.TorusGeometry(0.62, 0.025, 8, 36), holoMat, 0, 0, 0, holo);
      ringA.rotation.x = Math.PI / 2.4;
      const ringB = add(new THREE.TorusGeometry(0.44, 0.02, 8, 36), holoMat, 0, 0, 0, holo);
      ringB.rotation.x = 1.2;
      ringB.rotation.y = 0.8;
      add(new THREE.SphereGeometry(0.2, 16, 12), holoMat, 0, 0, 0, holo);
      animated.push((t) => {
        ringA.rotation.z = t * 0.5;
        ringB.rotation.z = -t * 0.7;
        holo.position.y = 1.15 + Math.sin(t * 1.3) * 0.07;
      });
      solid(-1.5, 1.5, -1.5, 1.5);
      // cast portrait panels along the back wall
      const castColours = [0x35d6ff, 0xbfe6ff, 0xa78bfa, 0xc084fc, 0x35d6ff, 0x3f7cff, 0x2fe0d0];
      const castNames = ["REN", "KAGUYA", "SUMIRE", "LILITH", "HAYATE", "SOUJI", "NOA"];
      for (let i = 0; i < 7; i++) {
        const px = -4.5 + i * 1.5;
        add(new THREE.BoxGeometry(0.12, 2.1, 1.1), std(0x181c34, 0.4, 0.4), px, 2.6, -d / 2 + 0.2);
        add(new THREE.PlaneGeometry(0.9, 1.8), std(castColours[i], 0.3, 0.1, castColours[i], 0.55), px + 0.07, 2.6, -d / 2 + 0.2).rotation.y = Math.PI / 2;
        void castNames;
        solid(px - 0.12, px + 0.12, -d / 2, -d / 2 + 0.3);
      }
      add(new RoundedBoxGeometry(4.2, 0.9, 0.9, 2, 0.1), std(0xf2f5ff, 0.4, 0.3, 0x9fd8ff, 0.2), 0, 0.5, -d / 2 + 1.4);
      solid(-2.2, 2.2, -d / 2 + 0.9, -d / 2 + 1.9);
      for (const [cx, cz] of [[-3.8, 2.4], [3.8, 2.4]]) chair(cx, cz, cx < 0 ? 0.5 : -0.5, 0x2a3560);
      strip(w - 6.4, h - 0.25, 0.08, 0x52e6ff, 1.4);
      plant(-w / 2 + 1.0, d / 2 - 1.2, 1.0);
      plant(w / 2 - 1.0, d / 2 - 1.2, 1.0);
      break;
    }
  }

  /* interior map points (world coordinates at INTERIOR_ORIGIN) */
  const exitLocal = { x: 0, z: d / 2 - 1.05 };
  const pois: Poi[] = [
    {
      id: "exit",
      title: "Step outside",
      subtitle: `Back to the street`,
      kind: "exit",
      x: INTERIOR_ORIGIN.x + exitLocal.x,
      z: INTERIOR_ORIGIN.z + exitLocal.z,
      color: def.colour,
      radius: 1.8,
    },
  ];
  const bounds = {
    minX: INTERIOR_ORIGIN.x - w / 2 + 0.6,
    maxX: INTERIOR_ORIGIN.x + w / 2 - 0.6,
    minZ: INTERIOR_ORIGIN.z - d / 2 + 0.6,
    maxZ: INTERIOR_ORIGIN.z + d / 2 - 0.6,
  };
  // colliders are local so far: shift them to world space
  const shifted: Collider[] = colliders.map((c) => ({
    minX: c.minX + INTERIOR_ORIGIN.x,
    maxX: c.maxX + INTERIOR_ORIGIN.x,
    minZ: c.minZ + INTERIOR_ORIGIN.z,
    maxZ: c.maxZ + INTERIOR_ORIGIN.z,
  }));

  return {
    def,
    group,
    bounds,
    colliders: shifted,
    pois,
    spawn: { x: INTERIOR_ORIGIN.x, z: INTERIOR_ORIGIN.z + d / 2 - 2.4 },
    setVisible(visible: boolean) {
      group.visible = visible;
    },
    update(t: number, dt: number) {
      for (const fn of animated) fn(t, dt);
    },
    dispose() {
      group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) mesh.geometry?.dispose();
      });
      for (const item of disposables) item.dispose();
    },
  };
}
