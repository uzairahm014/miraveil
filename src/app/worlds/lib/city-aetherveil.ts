/**
 * Aetherveil — District 04 of Miraveil Worlds.
 *
 * A rooftop sky terrace above a dusk megacity: pagodas and torii by a glowing
 * river, an elevated maglev line, a street of buses and cars below, the
 * ASV-9 supercar parked on the terrace, dropships crossing the sky, floating
 * islands and the Aether Ring above the horizon. The seven Aetherveil cast
 * members stand on the terrace and the same figures can be worn as avatars.
 */

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  billboardTexture,
  canvas2d,
  facadeTexture,
  glowTexture,
  makeAnimatedScreen,
  neonSignTexture,
  pavementTexture,
  softBlobTexture,
  trainTexture,
  vendingTexture,
  type FacadeStyle,
} from "./textures";
import { castBySlug } from "./cast-data";
import { buildCastFigure, type CastFigure } from "./cast";
import type { CityBuildOpts, CityHandle, Collider, Poi, Shard } from "./city-types";

const GROUND = -30;
const COUNTERS = { railX: 9.55 };

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function petalTexture(): THREE.CanvasTexture {
  const { c, ctx } = canvas2d(64, 64);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, "#fff2f8");
  g.addColorStop(0.45, "#ffb9da");
  g.addColorStop(1, "rgba(255,150,205,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(32, 32, 26, 17, 0.5, 0, Math.PI * 2);
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function nameplateTexture(name: string, role: string, accent: string): THREE.CanvasTexture {
  const W = 640;
  const H = 160;
  const { c, ctx } = canvas2d(W, H);
  ctx.clearRect(0, 0, W, H);
  const pad = 14;
  const r = 34;
  ctx.beginPath();
  ctx.moveTo(pad + r, pad);
  ctx.lineTo(W - pad - r, pad);
  ctx.quadraticCurveTo(W - pad, pad, W - pad, pad + r);
  ctx.lineTo(W - pad, H - pad - r);
  ctx.quadraticCurveTo(W - pad, H - pad, W - pad - r, H - pad);
  ctx.lineTo(pad + r, H - pad);
  ctx.quadraticCurveTo(pad, H - pad, pad, H - pad - r);
  ctx.lineTo(pad, pad + r);
  ctx.quadraticCurveTo(pad, pad, pad + r, pad);
  ctx.closePath();
  ctx.fillStyle = "rgba(6,8,22,0.82)";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = accent;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#f6f7ff";
  ctx.font = "700 54px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(name, W / 2, 72);
  ctx.fillStyle = accent;
  ctx.font = "600 32px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(role.toUpperCase(), W / 2, 122);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildAetherveilCity(scene: THREE.Scene, opts: CityBuildOpts): CityHandle {
  const group = new THREE.Group();
  group.name = "aetherveil-city";
  scene.add(group);

  const colliders: Collider[] = [];
  const rand = rng(20261224);
  const glowTex = glowTexture("#ffffff");
  const blobTex = softBlobTexture();
  const animated: ((t: number, dt: number, cam: THREE.Vector3) => void)[] = [];
  const extraLights: THREE.Light[] = [];
  const texDispose: THREE.Texture[] = [glowTex, blobTex];
  const facadeCache = new Map<string, THREE.Texture>();
  const signCache = new Map<string, THREE.Texture>();
  const billboardCache = new Map<number, THREE.Texture>();

  /* ---------------- small helpers ---------------- */
  const std = (color: number, rough = 0.6, metal = 0.15, emissive = 0x000000, ei = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, emissive, emissiveIntensity: ei });
  const lens = (color: number, k = 2) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });
  const add = <T extends THREE.BufferGeometry>(
    parent: THREE.Object3D,
    geo: T,
    mat: THREE.Material | THREE.Material[],
    x = 0,
    y = 0,
    z = 0,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const glowSprite = (parent: THREE.Object3D, color: number, x: number, y: number, z: number, sx: number, sy = sx, opacity = 0.75) => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    sprite.position.set(x, y, z);
    sprite.scale.set(sx, sy, 1);
    parent.add(sprite);
    return sprite;
  };
  const additive = (color: number, opacity: number, map?: THREE.Texture) =>
    new THREE.MeshBasicMaterial({
      color,
      map,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  const glowPlane = (color: number, w: number, h: number, opacity: number) => {
    const m = add(group, new THREE.PlaneGeometry(w, h), additive(color, opacity, glowTex), 0, 0, 0);
    m.rotation.x = -Math.PI / 2;
    return m;
  };
  const facadeFor = (style: FacadeStyle, seed: number) => {
    const key = `${style}|${seed}`;
    let t = facadeCache.get(key);
    if (!t) {
      t = facadeTexture(style, seed);
      facadeCache.set(key, t);
    }
    return t;
  };
  const billboardFor = (variant: number) => {
    const key = variant % 4;
    let t = billboardCache.get(key);
    if (!t) {
      t = billboardTexture(key);
      billboardCache.set(key, t);
    }
    return t;
  };
  const addSign = (x: number, y: number, z: number, text: string, colour: "pink" | "cyan" | "violet" | "amber" | "red" | "green", opts: { rotY?: number; vertical?: boolean; sub?: string; scale?: number } = {}) => {
    const key = `${text}|${colour}|${opts.vertical ? 1 : 0}|${opts.sub || ""}`;
    let t = signCache.get(key);
    if (!t) {
      t = neonSignTexture(text, colour, { vertical: Boolean(opts.vertical), sub: opts.sub });
      signCache.set(key, t);
    }
    const s = opts.scale ?? 1;
    const w = opts.vertical ? 2.0 * s : 7.0 * s;
    const h = opts.vertical ? 8.0 * s : 2.0 * s;
    const m = add(
      group,
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.12, 1.12, 1.12), side: THREE.DoubleSide, transparent: true }),
      x,
      y,
      z,
    );
    m.rotation.y = opts.rotY ?? 0;
    return m;
  };

  /* ---------------- lighting ---------------- */
  const hemi = new THREE.HemisphereLight(0xa9bcff, 0x2a1638, 0.95);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffd6b8, 1.5);
  key.position.set(-22, 44, 22);
  key.target.position.set(0, 0, 0);
  if (opts.shadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 5;
    key.shadow.camera.far = 150;
    key.shadow.camera.left = -28;
    key.shadow.camera.right = 28;
    key.shadow.camera.top = 70;
    key.shadow.camera.bottom = -70;
    key.shadow.bias = -0.0006;
  }
  scene.add(key, key.target);
  const rimWarm = new THREE.PointLight(0xffc27a, 34, 34, 2);
  rimWarm.position.set(-4, 7, 30);
  const rimCyan = new THREE.PointLight(0x52e6ff, 32, 32, 2);
  rimCyan.position.set(6, 8, 4);
  const rimViolet = new THREE.PointLight(0xa78bfa, 30, 34, 2);
  rimViolet.position.set(-6, 7, -22);
  const rimGold = new THREE.PointLight(0xffd28a, 28, 30, 2);
  rimGold.position.set(2, 6, -54);
  scene.add(rimWarm, rimCyan, rimViolet, rimGold);
  extraLights.push(rimWarm, rimCyan, rimViolet, rimGold);

  /* ---------------- sky ---------------- */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec3 vPos; uniform float uTime;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec3 d = normalize(vPos);
        float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 top = vec3(0.012, 0.018, 0.075);
        vec3 mid = vec3(0.13, 0.095, 0.36);
        vec3 low = vec3(0.88, 0.47, 0.46);
        vec3 col = mix(mix(low, mid, smoothstep(0.43, 0.55, h)), top, smoothstep(0.55, 0.88, h));
        float sun = max(dot(d, normalize(vec3(0.1, 0.05, -1.0))), 0.0);
        col += vec3(1.0, 0.52, 0.25) * pow(sun, 5.0) * 0.55;
        col += vec3(1.0, 0.74, 0.48) * pow(sun, 36.0) * 0.8;
        float aur = sin(d.x * 9.0 + d.y * 14.0 + uTime * 0.12) * 0.5 + 0.5;
        aur *= smoothstep(0.57, 0.72, h) * smoothstep(0.95, 0.78, h);
        col += vec3(0.22, 0.45, 0.78) * aur * 0.3;
        float cloud = sin(d.x * 7.0 + uTime * 0.02 + sin(d.z * 4.0) * 1.3) * cos(d.z * 5.0 - uTime * 0.015);
        cloud = smoothstep(0.35, 0.95, cloud) * smoothstep(0.48, 0.62, h) * smoothstep(0.9, 0.66, h);
        col += vec3(0.6, 0.44, 0.68) * cloud * 0.24;
        vec2 sp = floor(d.xz * 300.0 / max(d.y, 0.15));
        float star = step(0.9976, hash(sp + floor(d.y * 180.0)));
        col += vec3(0.85, 0.92, 1.0) * star * smoothstep(0.62, 0.82, h) * 0.85;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = add(group, new THREE.SphereGeometry(430, 32, 20), skyMat);
  sky.frustumCulled = false;

  /* ---------------- sun, mountains, ground, river ---------------- */
  glowSprite(group, 0xffb27a, 34, 7, -310, 120, 70, 0.55);
  glowSprite(group, 0xffd9b0, 34, 8, -305, 46, 44, 0.95);
  glowSprite(group, 0xfff3df, 34, 8, -300, 16, 16, 1);
  const mountainMat = std(0x1b2148, 0.95, 0.05, 0x4a5a9a, 0.12);
  const snowMat = std(0xc7d4f5, 0.8, 0.0, 0x9fb6ff, 0.18);
  for (const [mx, mh, mz, mr] of [
    [34, 62, -300, 62],
    [-58, 42, -286, 54],
    [118, 46, -292, 58],
    [-138, 36, -278, 46],
    [188, 38, -300, 50],
    [-210, 30, -296, 42],
  ] as [number, number, number, number][]) {
    add(group, new THREE.ConeGeometry(mr, mh, 9), mountainMat, mx, GROUND + mh / 2 - 2, mz);
    if (mx === 34) add(group, new THREE.ConeGeometry(mr * 0.34, mh * 0.32, 9), snowMat, mx, GROUND + mh - 2 - mh * 0.16, mz);
  }
  const ground = add(group, new THREE.PlaneGeometry(560, 460), std(0x070b1a, 0.95, 0.05), 0, GROUND - 0.16, -110);
  ground.rotation.x = -Math.PI / 2;

  const riverMat = std(0x0a1a3a, 0.14, 0.72, 0x1e3a8a, 0.42);
  add(group, new THREE.BoxGeometry(24, 0.06, 260), riverMat, 49, GROUND - 0.06, -85);
  // warm sun reflection ribbon on the water
  const { c: rc, ctx: rctx } = canvas2d(64, 256);
  const rg = rctx.createLinearGradient(0, 0, 0, 256);
  rg.addColorStop(0, "rgba(255,220,180,0)");
  rg.addColorStop(0.45, "rgba(255,200,140,0.85)");
  rg.addColorStop(0.7, "rgba(255,160,110,0.45)");
  rg.addColorStop(1, "rgba(255,140,100,0)");
  rctx.fillStyle = rg;
  rctx.fillRect(14, 0, 36, 256);
  const reflectTex = new THREE.CanvasTexture(rc);
  reflectTex.colorSpace = THREE.SRGBColorSpace;
  texDispose.push(reflectTex);
  const reflection = add(group, new THREE.PlaneGeometry(8, 170), additive(0xffc28c, 0.62, reflectTex), 45, GROUND + 0.02, -120);
  reflection.rotation.x = -Math.PI / 2;
  // shimmering strips on the river
  for (let i = 0; i < 16; i++) {
    const strip = add(
      group,
      new THREE.PlaneGeometry(2.2 + rand() * 4.5, 0.16),
      additive(i % 2 ? 0x52e6ff : 0xffc27a, 0.35 + rand() * 0.3),
      45 + (rand() - 0.5) * 16,
      GROUND + 0.03,
      -180 + rand() * 210,
    );
    strip.rotation.x = -Math.PI / 2;
  }

  // bridges across the river
  for (const bz of [-46, -102]) {
    const deckMat = std(0x1a2038, 0.55, 0.45, 0x4a6aff, 0.12);
    add(group, new RoundedBoxGeometry(36, 0.55, 5.6, 2, 0.2), deckMat, 49, GROUND + 5.0, bz);
    add(group, new THREE.BoxGeometry(36, 0.08, 0.16), lens(0x52e6ff, 1.3), 49, GROUND + 5.55, bz + 2.7);
    add(group, new THREE.BoxGeometry(36, 0.08, 0.16), lens(0xffc27a, 1.2), 49, GROUND + 5.55, bz - 2.7);
    for (const px of [33, 49, 65]) {
      add(group, new THREE.CylinderGeometry(0.55, 0.75, 5.4, 10), std(0x1b2240, 0.6, 0.4), px, GROUND + 2.5, bz);
    }
    for (const lx of [37, 43, 55, 61]) glowSprite(group, 0xffd9a0, lx, GROUND + 7.4, bz, 2.6, 2.6, 0.7);
  }

  /* ---------------- Aether Ring + floating islands ---------------- */
  const ringGroup = new THREE.Group();
  ringGroup.position.set(48, 41, -200);
  ringGroup.rotation.set(0.2, 0.26, 0.14);
  group.add(ringGroup);
  const ringMetal = std(0x2a3558, 0.4, 0.82, 0x3b82f6, 0.4);
  add(ringGroup, new THREE.TorusGeometry(28, 1.5, 10, 64), ringMetal);
  add(ringGroup, new THREE.TorusGeometry(25.6, 0.34, 6, 64), lens(0x52e6ff, 1.9));
  add(ringGroup, new THREE.TorusGeometry(31, 0.3, 6, 64), lens(0xa78bfa, 1.6));
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const h = 2.4 + rand() * 6.5;
    const tower = add(ringGroup, new THREE.BoxGeometry(1.5, h, 1.5), std(0x1b2440, 0.5, 0.5, 0x6aa8ff, 0.55), Math.cos(a) * 28, Math.sin(a) * 28, 0);
    tower.rotation.z = a + Math.PI / 2;
    add(tower, new THREE.BoxGeometry(1.56, h * 0.14, 1.56), lens(0x9fe8ff, 1.4), 0, h * 0.36, 0);
  }
  const ringSpire = add(ringGroup, new THREE.ConeGeometry(2.6, 26, 8), std(0x1d2a52, 0.4, 0.72, 0x3b82f6, 0.35), 0, 10, 0);
  ringSpire.rotation.y = 0.4;
  const ringCrystal = add(
    ringGroup,
    new THREE.OctahedronGeometry(3.6, 0),
    std(0x9fe8ff, 0.15, 0.25, 0x7fd8ff, 2.3),
    0,
    -4.5,
    0,
  );
  glowSprite(ringGroup, 0x8fd8ff, 0, -4.5, 0, 38, 38, 0.85);
  add(ringGroup, new THREE.CylinderGeometry(1.0, 3.6, 160, 16, 1, true), additive(0x7fd8ff, 0.2), 0, -86, 0);
  const debris = new THREE.Group();
  ringGroup.add(debris);
  for (let i = 0; i < 18; i++) {
    const a = rand() * Math.PI * 2;
    const r = 33 + rand() * 10;
    const d = add(
      debris,
      new THREE.OctahedronGeometry(0.45 + rand() * 1.2, 0),
      std(0x2a3558, 0.5, 0.6, 0x52e6ff, 0.4),
      Math.cos(a) * r,
      Math.sin(a) * r,
      (rand() - 0.5) * 9,
    );
    d.rotation.set(rand() * 3, rand() * 3, rand() * 3);
  }
  animated.push((t, dt) => {
    ringGroup.rotation.z += dt * 0.022;
    debris.rotation.z -= dt * 0.055;
    ringCrystal.rotation.y += dt * 0.5;
    ringCrystal.position.y = -4.5 + Math.sin(t * 0.9) * 0.6;
  });

  const islands: { g: THREE.Group; base: number; phase: number }[] = [];
  for (const [ix, iy, iz, s] of [
    [-62, 24, -122, 1.15],
    [22, 33, -156, 0.9],
    [-24, 19, -182, 1.45],
    [104, 27, -154, 1.0],
    [76, 17, -118, 0.7],
  ] as [number, number, number, number][]) {
    const g = new THREE.Group();
    g.position.set(ix, iy, iz);
    group.add(g);
    const rock = add(g, new THREE.ConeGeometry(9 * s, 14 * s, 7), std(0x262647, 0.92, 0.12, 0x4a5a9a, 0.08), 0, -7 * s, 0);
    rock.rotation.x = Math.PI;
    add(g, new THREE.CylinderGeometry(8.6 * s, 8.2 * s, 1.2 * s, 14), std(0x27405e, 0.85, 0.15, 0x35d6d0, 0.08), 0, 0.3 * s, 0);
    for (let k = 0; k < 3; k++) {
      const tx = (rand() - 0.5) * 10 * s;
      const tz = (rand() - 0.5) * 8 * s;
      const th = 3.2 * s + rand() * 2 * s;
      add(g, new THREE.CylinderGeometry(0.18 * s, 0.26 * s, 1.2 * s, 6), std(0x3a2a30, 0.8, 0.1), tx, 1.1 * s, tz);
      add(g, new THREE.ConeGeometry(1.5 * s, th, 7), std(0x1f6b5a, 0.8, 0.05, 0x2fe0d0, 0.12), tx, 1.4 * s + th / 2, tz);
    }
    add(g, new THREE.OctahedronGeometry(1.2 * s, 0), lens(0x9fe8ff, 1.6), 0, 4.0 * s, 0);
    glowSprite(g, 0x8fd8ff, 0, 4.0 * s, 0, 6 * s, 6 * s, 0.45);
    islands.push({ g, base: iy, phase: rand() * 6 });
  }
  animated.push((t) => {
    for (const isl of islands) isl.g.position.y = isl.base + Math.sin(t * 0.25 + isl.phase) * 0.8;
  });

  /* ---------------- terrace skyscraper + floor ---------------- */
  const baseTex = facadeFor("tower", 77).clone();
  baseTex.needsUpdate = true;
  baseTex.repeat.set(2.4, 1.9);
  const baseTower = add(
    group,
    new RoundedBoxGeometry(21.8, 29.6, 186, 2, 0.5),
    new THREE.MeshStandardMaterial({
      map: baseTex,
      emissiveMap: baseTex,
      emissive: new THREE.Color(0x8ea0ff),
      emissiveIntensity: 0.5,
      roughness: 0.88,
      metalness: 0.15,
      color: 0x323a66,
    }),
    0,
    -15.2,
    2,
  );
  baseTower.name = "terrace-skyscraper";

  const pave = pavementTexture();
  pave.map.wrapS = pave.map.wrapT = THREE.RepeatWrapping;
  pave.roughnessMap.wrapS = pave.roughnessMap.wrapT = THREE.RepeatWrapping;
  pave.map.repeat.set(6, 40);
  pave.roughnessMap.repeat.set(6, 40);
  texDispose.push(pave.map, pave.roughnessMap);
  const floor = add(
    group,
    new RoundedBoxGeometry(20.6, 0.4, 184, 2, 0.08),
    new THREE.MeshStandardMaterial({ map: pave.map, roughnessMap: pave.roughnessMap, color: 0xa8b0d8, roughness: 0.3, metalness: 0.5 }),
    0,
    -0.2,
    2,
  );
  floor.receiveShadow = true;
  // inlaid light lines along the terrace
  for (const side of [-1, 1]) {
    for (let z = -84; z <= 90; z += 4) {
      add(group, new THREE.BoxGeometry(0.07, 0.015, 2.2), lens(side > 0 ? 0x52e6ff : 0xa78bfa, 1.15), side * 8.5, 0.008, z);
    }
  }
  for (let z = -82; z <= 88; z += 4) add(group, new THREE.BoxGeometry(0.08, 0.012, 1.2), lens(0xffc27a, 0.62), 0, 0.008, z);

  // glass railings
  const railMetal = std(0x3a4166, 0.35, 0.85, 0x3b82f6, 0.1);
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x8fd8ff,
    roughness: 0.06,
    metalness: 0.5,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (const side of [-1, 1]) {
    add(group, new RoundedBoxGeometry(0.14, 0.1, 182, 2, 0.04), railMetal, side * COUNTERS.railX, 1.12, 2);
    add(group, new THREE.BoxGeometry(0.05, 0.045, 180), lens(0x52e6ff, 1.0), side * COUNTERS.railX, 1.055, 2);
    const glass = add(group, new THREE.PlaneGeometry(182, 1.0), glassMat, side * COUNTERS.railX, 0.58, 2);
    glass.rotation.y = side * (Math.PI / 2);
    for (let z = -88; z <= 92; z += 8) add(group, new THREE.CylinderGeometry(0.05, 0.065, 1.15, 8), railMetal, side * COUNTERS.railX, 0.57, z);
  }
  for (const z of [-88.5, 92.5]) {
    add(group, new RoundedBoxGeometry(19.2, 0.1, 0.14, 2, 0.04), railMetal, 0, 1.12, z);
    add(group, new THREE.PlaneGeometry(19.0, 1.0), glassMat, 0, 0.58, z);
    add(group, new THREE.BoxGeometry(19.0, 0.045, 0.05), lens(0x52e6ff, 1.0), 0, 1.055, z);
  }

  /* ---------------- city towers ---------------- */
  const facadeStyles: FacadeStyle[] = ["tower", "office", "hotel", "industrial"];
  const towerTints = [0x8ea0ff, 0x9fb4ff, 0xff9fd0, 0x8fe8ff, 0xb9a2ff];
  const addTower = (x: number, z: number, w: number, d: number, h: number, seed: number, tint?: number) => {
    const tex = facadeFor(facadeStyles[seed % 4], seed).clone();
    tex.needsUpdate = true;
    tex.repeat.set(Math.max(1, Math.round(w / 7)), Math.max(1, Math.round(h / 12)));
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(tint ?? towerTints[seed % towerTints.length]),
      emissiveIntensity: 0.62,
      roughness: 0.82,
      metalness: 0.2,
      color: 0x343c66,
    });
    const mesh = add(group, new THREE.BoxGeometry(w, h, d), mat, x, GROUND + h / 2, z);
    if (h > 54) {
      add(mesh, new THREE.CylinderGeometry(0.12, 0.22, h * 0.14, 6), lens(seed % 2 ? 0xff6fd8 : 0x52e6ff, 1.5), 0, h / 2 + h * 0.08, 0);
      add(mesh, new THREE.BoxGeometry(w * 0.34, 0.6, d * 0.34), std(0x1a2038, 0.5, 0.5), 0, h / 2 + 0.32, 0);
    }
    return mesh;
  };
  let towerSeed = 1;
  // west of the terrace and north-west over the city
  for (const [tx, tz, tw, td, th] of [
    [-24, 52, 12, 12, 22],
    [-38, 34, 14, 14, 34],
    [-27, 14, 11, 12, 20],
    [-52, 6, 16, 16, 42],
    [-34, -20, 13, 13, 30],
    [-58, -30, 17, 17, 56],
    [-26, -44, 12, 12, 26],
    [-74, -58, 18, 18, 66],
    [-42, -74, 14, 14, 44],
    [-62, -104, 16, 16, 72],
    [-34, -104, 12, 12, 50],
    [-92, -128, 18, 18, 84],
    [-52, -140, 14, 14, 62],
    [-112, -72, 18, 18, 58],
    [-104, 14, 18, 18, 48],
    [-80, 44, 16, 16, 38],
    [-66, 74, 15, 15, 40],
    [-96, 86, 18, 18, 52],
  ] as [number, number, number, number, number][]) {
    addTower(tx, tz, tw, td, th, towerSeed++, undefined);
  }
  // east bank and far east
  for (const [tx, tz, tw, td, th] of [
    [72, 46, 16, 16, 30],
    [88, 30, 18, 18, 52],
    [74, 16, 13, 13, 22],
    [92, -4, 18, 18, 44],
    [72, -22, 14, 14, 28],
    [86, -42, 18, 18, 58],
    [70, -62, 14, 14, 32],
    [94, -80, 20, 20, 72],
    [72, -98, 14, 14, 38],
    [116, -36, 20, 20, 64],
    [124, -92, 22, 22, 88],
    [132, 12, 22, 22, 70],
    [108, 48, 18, 18, 46],
    [112, -146, 20, 20, 78],
    [84, -166, 16, 16, 54],
  ] as [number, number, number, number, number][]) {
    addTower(tx, tz, tw, td, th, towerSeed++, undefined);
  }
  // south skyline behind the gate
  for (const [tx, tz, tw, td, th] of [
    [-46, 96, 16, 16, 46],
    [-16, 106, 14, 14, 38],
    [18, 104, 16, 16, 52],
    [48, 98, 16, 16, 42],
    [78, 96, 18, 18, 50],
    [-78, 104, 18, 18, 42],
  ] as [number, number, number, number, number][]) {
    addTower(tx, tz, tw, td, th, towerSeed++, undefined);
  }
  // far skyline across the north, leaving the river + sun corridor open
  for (let i = 0; i < 26; i++) {
    const x = -180 + i * 14 + (rand() - 0.5) * 6;
    if (x > 18 && x < 68) continue;
    const z = -178 - rand() * 70;
    const h = 40 + rand() * 70;
    addTower(x, z, 10 + rand() * 8, 10 + rand() * 8, h, towerSeed++, undefined);
  }
  // the tall needle tower west of the river (星見台)
  const needle = add(group, new THREE.CylinderGeometry(1.4, 3.2, 128, 10), std(0x2a3358, 0.45, 0.7, 0x6aa8ff, 0.35), -16, GROUND + 64, -154);
  add(needle, new THREE.CylinderGeometry(0.4, 1.0, 26, 8), lens(0x9fe8ff, 1.3), 0, 74, 0);
  glowSprite(needle, 0x8fd8ff, 0, 88, 0, 12, 12, 0.8);
  for (let i = 0; i < 3; i++) {
    const halo = add(needle, new THREE.TorusGeometry(4.2 - i * 0.5, 0.2, 6, 22), lens(0x9fe8ff, 1.6), 0, 34 + i * 12, 0);
    halo.rotation.x = Math.PI / 2;
  }
  // neon signs and billboards on the city walls (each sits just outside its tower face)
  addSign(-49.2, 15, -30, "星見台", "cyan", { vertical: true, rotY: Math.PI / 2, scale: 1.4 });
  addSign(-64.8, 24, -58, "夜市", "amber", { vertical: true, rotY: Math.PI / 2, scale: 1.3 });
  addSign(76.8, 18, -42, "電脳", "violet", { vertical: true, rotY: -Math.PI / 2, scale: 1.4 });
  addSign(78.8, 14, 30, "未来", "cyan", { vertical: true, rotY: -Math.PI / 2, scale: 1.2 });
  addSign(82.8, 10, -4, "百", "pink", { vertical: true, rotY: -Math.PI / 2, scale: 1.2 });
  const bbDefs: [number, number, number, number, number][] = [
    [-43.8, 6, 6, Math.PI / 2, 0],
    [-64.8, 22, -58, Math.PI / 2, 1],
    [76.8, 20, -42, -Math.PI / 2, 2],
    [78.8, 15, 30, -Math.PI / 2, 3],
  ];
  for (const [bx, by, bz, rot, v] of bbDefs) {
    const t = billboardFor(v);
    const bb = add(
      group,
      new THREE.PlaneGeometry(11, 5.5),
      new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(0.95, 0.95, 0.95) }),
      bx,
      by,
      bz,
    );
    bb.rotation.y = rot;
  }

  /* ---------------- pagodas, torii ---------------- */
  const pagodaWall = std(0x2c1a22, 0.82, 0.1, 0xff8a4a, 0.4);
  const pagodaRoof = std(0x161826, 0.55, 0.35, 0x3b4a8a, 0.12);
  const pagodaEave = std(0xd94a2a, 0.5, 0.3, 0xff5a2e, 0.55);
  const pagodaGold = std(0xc9a24a, 0.35, 0.8, 0xffd98a, 0.3);
  const buildPagoda = (x: number, z: number, s: number, tiers = 4) => {
    const g = new THREE.Group();
    g.position.set(x, GROUND, z);
    let y = 0;
    let w = 7.5 * s;
    for (let i = 0; i < tiers; i++) {
      const h = (i === 0 ? 3.2 : 2.3) * s;
      add(g, new THREE.BoxGeometry(w, h, w), pagodaWall, 0, y + h / 2, 0);
      for (let k = -1; k <= 1; k++) {
        add(g, new THREE.BoxGeometry(0.7 * s, h * 0.42, 0.12), lens(0xffb066, 1.8), k * w * 0.27, y + h * 0.52, w / 2 + 0.07);
      }
      const roof = add(g, new THREE.ConeGeometry(w * 0.95, 1.9 * s, 4), pagodaRoof, 0, y + h + 0.78 * s, 0);
      roof.rotation.y = Math.PI / 4;
      add(g, new THREE.BoxGeometry(w * 1.2, 0.16 * s, w * 1.2), pagodaEave, 0, y + h + 0.03 * s, 0);
      // warm eave lights at the corners
      for (const cxs of [-1, 1]) for (const czs of [-1, 1]) {
        glowSprite(g, 0xffb066, cxs * w * 0.5, y + h + 0.1 * s, czs * w * 0.5, 1.6 * s, 1.6 * s, 0.55);
      }
      y += h + 0.5 * s;
      w *= 0.78;
    }
    add(g, new THREE.CylinderGeometry(0.13 * s, 0.22 * s, 4.2 * s, 8), pagodaGold, 0, y + 2.0 * s, 0);
    for (let i = 0; i < 3; i++) {
      const ring = add(g, new THREE.TorusGeometry((0.55 - i * 0.12) * s, 0.09 * s, 6, 14), pagodaGold, 0, y + (0.9 + i * 0.75) * s, 0);
      ring.rotation.x = Math.PI / 2;
    }
    group.add(g);
    return g;
  };
  buildPagoda(30, -126, 1.7, 5);
  buildPagoda(70, -70, 1.3, 4);
  buildPagoda(-36, -88, 1.15, 4);
  buildPagoda(64, 56, 0.95, 3);
  buildPagoda(-34, 12, 0.85, 3);
  buildPagoda(38, 78, 0.9, 3);
  buildPagoda(78, -128, 1.2, 4);

  const vermilion = std(0xf25a2e, 0.55, 0.2, 0xff4a1e, 0.48);
  const toriiCap = std(0x1b1d2c, 0.5, 0.5);
  const buildTorii = (x: number, y: number, z: number, s: number, rotY = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    for (const side of [-1, 1]) {
      add(g, new THREE.CylinderGeometry(0.28 * s, 0.34 * s, 6.2 * s, 12), vermilion, side * 2.4 * s, 3.1 * s, 0);
      add(g, new THREE.CylinderGeometry(0.4 * s, 0.46 * s, 0.5 * s, 12), toriiCap, side * 2.4 * s, 0.25 * s, 0);
      add(g, new THREE.BoxGeometry(0.3 * s, 0.22 * s, 0.3 * s), lens(0xffd28a, 1.3), side * 2.4 * s, 5.2 * s, 0.32 * s);
    }
    add(g, new THREE.BoxGeometry(6.6 * s, 0.42 * s, 0.55 * s), vermilion, 0, 5.9 * s, 0);
    add(g, new THREE.BoxGeometry(7.1 * s, 0.22 * s, 0.78 * s), toriiCap, 0, 6.22 * s, 0);
    add(g, new THREE.BoxGeometry(5.4 * s, 0.34 * s, 0.45 * s), vermilion, 0, 4.8 * s, 0);
    add(g, new THREE.BoxGeometry(0.5 * s, 1.2 * s, 0.3 * s), vermilion, 0, 5.35 * s, 0);
    group.add(g);
    return g;
  };
  buildTorii(46, GROUND + 0.2, -40, 1.7);
  buildTorii(53, GROUND + 0.2, -86, 1.9);
  buildTorii(27, GROUND, -16, 1.2);
  buildTorii(0, 0, -68.6, 1.25);
  buildTorii(0, 0, 72.6, 1.25);
  add(group, new RoundedBoxGeometry(10.5, 0.4, 4.6, 2, 0.1), std(0x1a2038, 0.5, 0.5, 0x4a6aff, 0.1), 0, -0.2, -68.6);
  add(group, new RoundedBoxGeometry(10.5, 0.4, 4.6, 2, 0.1), std(0x1a2038, 0.5, 0.5, 0x4a6aff, 0.1), 0, -0.2, 72.6);
  // terrace gate signs
  const northGateSign = addSign(0, 7.5, -69.4, "AETHERVEIL", "cyan", { sub: "天空の向こう側", scale: 1.0 });
  northGateSign.renderOrder = 2;
  addSign(0, 7.5, 73.4, "AETHERVEIL", "violet", { sub: "BEYOND THE VEIL", scale: 1.0, rotY: Math.PI });

  /* ---------------- maglev line + train ---------------- */
  const railDeck = std(0x1c2338, 0.5, 0.55, 0x4a6aff, 0.12);
  add(group, new RoundedBoxGeometry(3.4, 0.5, 250, 2, 0.12), railDeck, 15.8, -3.4, -35);
  add(group, new THREE.BoxGeometry(0.16, 0.2, 250), std(0x0e1220, 0.4, 0.6), 14.9, -3.05, -35);
  add(group, new THREE.BoxGeometry(0.16, 0.2, 250), std(0x0e1220, 0.4, 0.6), 16.7, -3.05, -35);
  add(group, new THREE.BoxGeometry(3.5, 0.08, 250), lens(0x52e6ff, 1.2), 15.8, -3.68, -35);
  for (let z = -150; z <= 80; z += 23) {
    add(group, new THREE.CylinderGeometry(0.55, 0.75, 26.6, 10), std(0x232b48, 0.6, 0.4, 0x3b82f6, 0.08), 15.8, -16.9, z);
    add(group, new THREE.BoxGeometry(4.4, 0.5, 0.9), std(0x232b48, 0.6, 0.4), 15.8, -3.85, z);
  }
  const trainTex = trainTexture();
  texDispose.push(trainTex);
  const trainMatSide = new THREE.MeshStandardMaterial({
    map: trainTex,
    emissiveMap: trainTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.95,
    roughness: 0.4,
    metalness: 0.5,
  });
  const trainFrame = std(0x1a2138, 0.4, 0.65, 0x3b82f6, 0.15);
  const train = new THREE.Group();
  const carLen = 9.4;
  for (let i = 0; i < 4; i++) {
    const car = new THREE.Group();
    add(car, new RoundedBoxGeometry(2.7, 2.9, carLen, 2, 35 / 100), trainFrame);
    for (const side of [-1, 1]) {
      const windows = add(car, new THREE.PlaneGeometry(carLen * 0.86, 1.3), trainMatSide, side * 1.365, 0.22, 0);
      windows.rotation.y = side * (Math.PI / 2);
    }
    add(car, new THREE.BoxGeometry(1.1, 0.1, carLen * 0.86), lens(0x52e6ff, 1.7), 0, 1.5, 0);
    add(car, new THREE.BoxGeometry(2.74, 0.16, carLen * 0.9), lens(0xa78bfa, 1.3), 0, -0.9, 0);
    car.position.set(0, 0, i * (carLen + 0.4) - (carLen + 0.4) * 1.5);
    train.add(car);
  }
  const trainHead = glowSprite(train, 0xfff2c4, 0, 0.2, carLen * 2 + 0.9, 6, 6, 0.95);
  train.position.set(15.8, -1.62, 0);
  group.add(train);
  let trainZ = -150;
  let trainWait = 0;
  animated.push((t, dt) => {
    if (trainWait > 0) {
      trainWait -= dt;
    } else {
      trainZ += 15 * dt;
      if (trainZ > 95) {
        trainZ = -160;
        trainWait = 6 + Math.random() * 4;
      }
    }
    train.position.set(15.8, -1.62 + Math.sin(t * 2.4) * 0.03, trainZ);
    trainHead.position.set(0, 0.2, carLen * 2 + 0.9);
  });
  addSign(13.9, 2.6, 54, "天空線", "cyan", { vertical: true, rotY: -Math.PI / 2, scale: 0.55 });
  for (const pz of [54, 57.2]) add(group, new THREE.CylinderGeometry(0.06, 0.06, 7.6, 6), railMetal, 13.95, -0.4, pz + 0.6);

  /* ---------------- lower street: buses + cars ---------------- */
  add(group, new THREE.BoxGeometry(9.6, 0.1, 240), std(0x0d1020, 0.55, 0.3, 0x1e2a5a, 0.12), 27, GROUND - 0.02, -42);
  for (const sx of [21.9, 32.1]) add(group, new THREE.BoxGeometry(1.7, 0.24, 240), std(0x181c30, 0.7, 0.2), sx, GROUND + 0.1, -42);
  for (let z = -158; z <= 74; z += 7) add(group, new THREE.BoxGeometry(0.14, 0.02, 2.6), lens(0xffd28a, 0.8), 27, GROUND + 0.04, z);
  for (let z = -150; z <= 70; z += 22) {
    for (const sx of [21.5, 32.5]) {
      add(group, new THREE.CylinderGeometry(0.07, 0.09, 5.4, 6), std(0x141a2c, 0.6, 0.4), sx, GROUND + 2.9, z);
      glowSprite(group, 0xffd9a0, sx, GROUND + 5.7, z, 3.2, 3.2, 0.75);
    }
  }
  // traffic builder
  type Traffic = { g: THREE.Group; lane: number; dir: 1 | -1; speed: number; z: number; wait: number };
  const traffic: Traffic[] = [];
  const buildCar = (color: number, dim = false) => {
    const g = new THREE.Group();
    const paint = std(color, 0.3, 0.8);
    add(g, new RoundedBoxGeometry(1.7, 0.55, 4.0, 3, 0.2), paint, 0, 0.2, 0);
    add(g, new RoundedBoxGeometry(1.45, 0.46, 1.9, 3, 0.18), std(0x0a1220, 0.1, 0.85, 0x4a7dff, 0.35), 0, 0.62, -0.2);
    for (const wx of [-0.82, 0.82]) for (const wz of [-1.25, 1.25]) {
      const wheel = add(g, new THREE.CylinderGeometry(0.3, 0.3, 0.2, 12), std(0x090a10, 0.8, 0.1), wx, -0.13, wz);
      wheel.rotation.z = Math.PI / 2;
    }
    add(g, new THREE.BoxGeometry(1.2, 0.08, 0.06), lens(0xfff3d6, dim ? 1 : 1.8), 0, 0.12, 2.02);
    add(g, new THREE.BoxGeometry(1.25, 0.09, 0.06), lens(0xff3a3a, dim ? 1 : 1.8), 0, 0.24, -2.02);
    if (!dim) glowSprite(g, 0xfff0cc, 0, 0.12, 2.3, 2.2, 1.2, 0.5);
    return g;
  };
  const carColors = [0x1a2238, 0x5b3aa8, 0x22304f, 0x7a2238, 0x2a4a6a, 0x3a2f5e];
  for (let i = 0; i < 6; i++) {
    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    const g = buildCar(carColors[i]);
    const lane = dir === 1 ? 24.7 : 29.2;
    vroom(g, lane, GROUND - 29.7);
    group.add(g);
    traffic.push({ g, lane, dir, speed: 9 + rand() * 5, z: -150 + i * 38 + rand() * 10, wait: 0 });
  }
  function vroom(g: THREE.Group, lane: number, y: number) {
    g.position.set(lane, y, 0);
  }
  // bus
  const bus = new THREE.Group();
  const busBody = std(0xe2e8f5, 0.4, 0.35, 0x6aa8ff, 0.12);
  add(bus, new RoundedBoxGeometry(2.55, 2.9, 9.8, 3, 0.35), busBody, 0, 1.55, 0);
  add(bus, new THREE.BoxGeometry(2.58, 0.9, 8.5), lens(0xffd9a0, 0.85), 0, 2.05, 0);
  for (let k = -2; k <= 2; k++) add(bus, new THREE.BoxGeometry(2.62, 0.98, 0.16), std(0x1a2038, 0.5, 0.4), 0, 2.05, k * 1.75);
  add(bus, new THREE.BoxGeometry(2.6, 0.22, 9.86), lens(0x35d6d0, 1.2), 0, 0.75, 0);
  add(bus, new THREE.BoxGeometry(2.3, 0.5, 0.08), std(0x0a1220, 0.1, 0.8), 0, 2.1, 4.92);
  add(bus, new THREE.BoxGeometry(1.9, 0.42, 0.08), lens(0x52e6ff, 1.5), 0, 2.85, 4.95);
  add(bus, new THREE.BoxGeometry(1.9, 0.16, 0.08), lens(0xfff3d6, 1.9), 0, 0.9, 4.94);
  add(bus, new THREE.BoxGeometry(2.0, 0.18, 0.08), lens(0xff3a3a, 1.8), 0, 0.95, -4.94);
  for (const wx of [-1.3, 1.3]) for (const wz of [-3.1, 3.1]) {
    const wheel = add(bus, new THREE.CylinderGeometry(0.48, 0.48, 0.3, 14), std(0x090a10, 0.8, 0.1), wx, 0.3, wz);
    wheel.rotation.z = Math.PI / 2;
  }
  glowSprite(bus, 0xfff0cc, 0, 0.9, 5.4, 5, 2.4, 0.55);
  bus.position.set(29.2, GROUND - 28.5, 0);
  group.add(bus);
  traffic.push({ g: bus, lane: 29.2, dir: -1, speed: 6.4, z: -165, wait: 0 });
  animated.push((_t, dt) => {
    for (const item of traffic) {
      if (item.wait > 0) {
        item.wait -= dt;
        continue;
      }
      item.z += item.dir * item.speed * dt;
      if (item.dir === 1 && item.z > 86) {
        item.z = -168;
        item.wait = Math.random() * 6;
      } else if (item.dir === -1 && item.z < -168) {
        item.z = 86;
        item.wait = Math.random() * 7;
      }
      item.g.position.z = item.z;
    }
  });

  /* ---------------- dropships ---------------- */
  const buildDropship = () => {
    const g = new THREE.Group();
    const hull = std(0x1a2138, 0.35, 0.75, 0x3b82f6, 0.14);
    const dark = std(0x0d1120, 0.45, 0.6);
    add(g, new RoundedBoxGeometry(2.5, 0.75, 4.8, 3, 0.3), hull, 0, 0, 0);
    add(g, new RoundedBoxGeometry(1.9, 0.55, 1.7, 3, 0.25), hull, 0, -0.05, 2.4);
    add(g, new RoundedBoxGeometry(1.45, 0.42, 1.15, 3, 0.2), std(0x0a1220, 0.08, 0.9, 0x52e6ff, 0.4), 0, 0.38, 1.5);
    for (const side of [-1, 1]) {
      const wing = add(g, new RoundedBoxGeometry(3.8, 0.14, 1.5, 2, 0.08), dark, side * 2.2, 0.02, -0.5);
      wing.rotation.z = side * -0.14;
      add(g, new THREE.BoxGeometry(2.6, 0.05, 0.12), lens(0x52e6ff, 1.6), side * 2.2, 0.16, 0.08);
      const pod = add(g, new THREE.CylinderGeometry(0.42, 0.48, 1.7, 12), hull, side * 1.15, 0.05, -1.9);
      pod.rotation.x = Math.PI / 2;
      add(pod, new THREE.TorusGeometry(0.4, 0.07, 6, 14), lens(0x52e6ff, 1.9), 0, -0.86, 0).rotation.x = Math.PI / 2;
      glowSprite(g, 0x52e6ff, side * 1.15, 0.05, -2.95, 3.4, 3.4, 0.85);
    }
    const fin = add(g, new RoundedBoxGeometry(0.16, 1.1, 1.0, 2, 0.06), dark, 0, 0.75, -1.9);
    fin.rotation.x = -0.25;
    add(g, new THREE.BoxGeometry(0.06, 0.7, 0.7), lens(0xff6fd8, 1.3), 0.09, 0.8, -1.9).rotation.x = -0.25;
    add(g, new THREE.BoxGeometry(1.9, 0.08, 0.12), lens(0x52e6ff, 1.5), 0, -0.38, 1.2);
    glowSprite(g, 0x9fe8ff, 0, -0.5, 0.6, 5.5, 2.5, 0.35);
    return g;
  };
  type Ship = { g: THREE.Group; phase: number; speed: number; cx: number; cz: number; rx: number; rz: number; baseY: number };
  const ships: Ship[] = [];
  const ship1 = buildDropship();
  ship1.scale.setScalar(2.0);
  group.add(ship1);
  ships.push({ g: ship1, phase: 0.4, speed: 0.06, cx: 22, cz: -75, rx: 62, rz: 42, baseY: 27 });
  const ship2 = buildDropship();
  ship2.scale.setScalar(1.3);
  group.add(ship2);
  ships.push({ g: ship2, phase: 3.1, speed: 0.042, cx: 12, cz: -110, rx: 92, rz: 56, baseY: 40 });
  const ship3 = buildDropship();
  ship3.scale.setScalar(1.0);
  group.add(ship3);
  ships.push({ g: ship3, phase: 1.9, speed: 0.05, cx: 44, cz: -128, rx: 54, rz: 34, baseY: 33 });
  animated.push((t) => {
    for (const s of ships) {
      const a = t * s.speed + s.phase;
      const x = s.cx + Math.cos(a) * s.rx;
      const z = s.cz + Math.sin(a) * s.rz;
      const y = s.baseY + Math.sin(a * 2.2) * 2.4;
      const nx = s.cx + Math.cos(a + 0.06) * s.rx;
      const nz = s.cz + Math.sin(a + 0.06) * s.rz;
      s.g.position.set(x, y, z);
      s.g.rotation.y = Math.atan2(nx - x, nz - z);
      s.g.rotation.z = -Math.sin(a) * 0.24;
      s.g.rotation.x = Math.cos(a) * 0.08;
    }
  });

  /* ---------------- ASV-9 supercar ---------------- */
  const buildSupercar = () => {
    const car = new THREE.Group();
    const paint = std(0x111a2c, 0.24, 0.9, 0x1a3a7a, 0.16);
    const carbon = std(0x0b0d14, 0.4, 0.62);
    const glass = std(0x081020, 0.06, 0.92, 0x3f7cff, 0.28);
    add(car, new RoundedBoxGeometry(2.05, 0.42, 4.9, 4, 0.16), paint, 0, 0.52, 0);
    add(car, new RoundedBoxGeometry(1.98, 0.22, 4.76, 3, 0.08), carbon, 0, 0.3, 0);
    const nose = add(car, new RoundedBoxGeometry(1.88, 0.24, 1.5, 3, 0.1), paint, 0, 0.56, 1.82);
    nose.rotation.x = 0.12;
    add(car, new RoundedBoxGeometry(1.96, 0.24, 1.15, 3, 0.1), paint, 0, 0.8, -1.68);
    add(car, new RoundedBoxGeometry(1.48, 0.46, 1.95, 4, 0.2), glass, 0, 0.86, -0.14);
    add(car, new RoundedBoxGeometry(1.36, 0.4, 0.95, 3, 0.16), glass, 0, 0.83, 0.82).rotation.x = -0.33;
    add(car, new RoundedBoxGeometry(1.15, 0.08, 1.3, 2, 0.04), paint, 0, 1.1, -0.42);
    // side intakes and splitter
    for (const side of [-1, 1]) {
      const intake = add(car, new RoundedBoxGeometry(0.12, 0.26, 1.05, 2, 0.04), carbon, side * 0.99, 0.62, -0.92);
      intake.rotation.y = side * 0.12;
      add(car, new THREE.BoxGeometry(0.05, 0.04, 1.5), lens(0x52e6ff, 2.2), side * 1.03, 0.62, 0.42);
      add(car, new THREE.BoxGeometry(0.04, 0.035, 0.75), lens(0xff4a3a, 1.9), side * 1.03, 0.66, -1.62);
      // wheels
      for (const wz of [-1.52, 1.5]) {
        const tire = add(car, new THREE.CylinderGeometry(0.37, 0.37, 0.28, 20), std(0x08090e, 0.85, 0.15), side * 0.95, 0.38, wz);
        tire.rotation.z = Math.PI / 2;
        const rim = add(car, new THREE.CylinderGeometry(0.25, 0.25, 0.3, 16), std(0x8a94b8, 0.25, 0.9, 0x52e6ff, 0.25), side * 0.955, 0.38, wz);
        rim.rotation.z = Math.PI / 2;
        const ringGlow = add(car, new THREE.TorusGeometry(0.255, 0.028, 6, 18), lens(0x52e6ff, 1.9), side * 1.025, 0.38, wz);
        ringGlow.rotation.y = Math.PI / 2;
      }
    }
    // light bars
    add(car, new THREE.BoxGeometry(1.5, 0.05, 0.05), lens(0x52e6ff, 2.4), 0, 0.64, 2.57);
    add(car, new THREE.BoxGeometry(0.5, 0.045, 0.05), lens(0xdff8ff, 2.4), 0, 0.52, 2.6);
    add(car, new THREE.BoxGeometry(1.58, 0.06, 0.05), lens(0xff3a3a, 2.2), 0, 0.84, -2.47);
    add(car, new THREE.BoxGeometry(0.08, 0.5, 0.06), lens(0xff3a3a, 1.8), 0, 0.92, -2.44);
    // spoiler
    for (const side of [-1, 1]) add(car, new THREE.BoxGeometry(0.08, 0.34, 0.16), carbon, side * 0.72, 1.0, -2.12);
    add(car, new RoundedBoxGeometry(1.9, 0.08, 0.44, 2, 0.04), carbon, 0, 1.19, -2.2);
    // underglow
    const under = add(car, new THREE.PlaneGeometry(4.4, 7.4), additive(0x52e6ff, 0.38, glowTex), 0, 0.03, 0);
    under.rotation.x = -Math.PI / 2;
    glowSprite(car, 0x52e6ff, 0, 0.66, 2.75, 3.4, 1.5, 0.75);
    glowSprite(car, 0xff4a3a, 0, 0.86, -2.6, 2.6, 1.2, 0.6);
    return car;
  };
  const supercar = buildSupercar();
  supercar.position.set(-4.9, 0, 36.0);
  supercar.rotation.y = -0.36;
  group.add(supercar);
  colliders.push({ minX: -7.3, maxX: -2.5, minZ: 33.2, maxZ: 38.8 });
  glowPlane(0x52e6ff, 5.4, 8.2, 0.3).position.set(-4.9, 0.015, 36.0);
  const carPulse = glowSprite(supercar, 0x52e6ff, 0, 0.66, 2.83, 4.2, 1.9, 0.7);
  animated.push((t) => {
    carPulse.material.opacity = 0.55 + Math.sin(t * 2.2) * 0.16;
  });

  /* ---------------- sakura trees and lanterns on the terrace ---------------- */
  const trunkMat = std(0x3a2a30, 0.82, 0.08);
  const planterMat = std(0x1a2036, 0.55, 0.45, 0x3b4a8a, 0.08);
  const canopyMats = [std(0xff9fce, 0.9, 0.0, 0xff7fc0, 0.3), std(0xffb7db, 0.9, 0.0, 0xff9fd0, 0.28), std(0xf7c7e6, 0.9, 0.0, 0xff9fd0, 0.22)];
  const buildSakura = (x: number, z: number, s: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    add(g, new RoundedBoxGeometry(1.9 * s, 0.52, 1.9 * s, 3, 0.1), planterMat, 0, 0.26, 0);
    add(g, new RoundedBoxGeometry(1.66 * s, 0.1, 1.66 * s, 2, 0.04), std(0x1a1420, 0.95, 0.0), 0, 0.5, 0);
    const trunk = add(g, new THREE.CylinderGeometry(0.13 * s, 0.24 * s, 2.8 * s, 8), trunkMat, 0, 1.8 * s, 0);
    trunk.rotation.z = 0.07;
    for (const [bx, bz, tilt] of [[-0.9, 0.2, -0.7], [0.85, -0.25, 0.7], [0.1, 0.8, 0.3]] as [number, number, number][]) {
      const branch = add(g, new THREE.CylinderGeometry(0.06 * s, 0.11 * s, 1.8 * s, 6), trunkMat, bx * 0.55 * s, 3.1 * s, bz * 0.55 * s);
      branch.rotation.z = tilt;
      branch.rotation.x = bz * 0.6;
    }
    const canopy = new THREE.Group();
    canopy.position.set(0, 3.9 * s, 0);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const rr = i === 0 ? 0 : 0.95 * s + (i % 3) * 0.28 * s;
      const blob = add(
        canopy,
        new THREE.SphereGeometry((0.92 + (i % 2) * 0.32) * s, 12, 10),
        canopyMats[i % canopyMats.length],
        Math.cos(a) * rr,
        (i === 0 ? 0.4 : (i % 3) * 0.38 - 0.15) * s,
        Math.sin(a) * rr * 0.85,
      );
      blob.scale.y = 0.82;
    }
    g.add(canopy);
    const halo = glowSprite(g, 0xff9fce, 0, 4.0 * s, 0, 7.5 * s, 6.5 * s, 0.32);
    group.add(g);
    colliders.push({ minX: x - 1.05 * s, maxX: x + 1.05 * s, minZ: z - 1.05 * s, maxZ: z + 1.05 * s });
    animated.push((t) => {
      canopy.rotation.z = Math.sin(t * 0.8 + x) * 0.018;
      halo.material.opacity = 0.28 + Math.sin(t * 1.2 + z) * 0.06;
    });
    return g;
  };
  buildSakura(-6.9, 52, 1.0);
  buildSakura(6.7, 45, 0.95);
  buildSakura(-7.0, 8, 1.05);
  buildSakura(6.9, -22, 1.0);
  buildSakura(-6.9, -47, 1.0);
  // south annex (the extended terrace)
  buildSakura(-6.8, 78.5, 1.0);
  buildSakura(6.8, 82.5, 1.0);
  buildSakura(-6.8, 88.0, 0.92);
  buildSakura(6.8, 75.0, 0.88);

  // paper lantern posts along the rails
  const lanternPaper = std(0xffc27a, 0.6, 0.0, 0xffb055, 1.9);
  const lanternPosts: { g: THREE.Group; ph: number }[] = [];
  for (let i = 0; i < 15; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = -56 + i * 10.4;
    const g = new THREE.Group();
    g.position.set(side * 8.95, 0, z);
    add(g, new THREE.CylinderGeometry(0.055, 0.08, 3.0, 8), std(0x20263e, 0.5, 0.6), 0, 1.5, 0);
    add(g, new THREE.BoxGeometry(0.9, 0.07, 0.07), std(0x20263e, 0.5, 0.6), -side * 0.42, 2.95, 0);
    const lantern = new THREE.Group();
    lantern.position.set(-side * 0.82, 2.58, 0);
    add(lantern, new THREE.CylinderGeometry(0.19, 0.19, 0.44, 12), lanternPaper, 0, 0, 0);
    add(lantern, new THREE.CylinderGeometry(0.12, 0.15, 0.06, 10), std(0x1a1420, 0.6, 0.3), 0, 0.24, 0);
    add(lantern, new THREE.CylinderGeometry(0.15, 0.12, 0.06, 10), std(0x1a1420, 0.6, 0.3), 0, -0.24, 0);
    glowSprite(lantern, 0xffbe72, 0, 0, 0, 2.3, 2.3, 0.6);
    g.add(lantern);
    group.add(g);
    lanternPosts.push({ g: lantern, ph: i * 1.1 });
  }
  animated.push((t) => {
    for (const lp of lanternPosts) lp.g.rotation.z = Math.sin(t * 1.1 + lp.ph) * 0.08;
  });

  /* ---------------- POI landmarks ---------------- */
  const pois: Poi[] = [
    { id: "cast-hall", title: "Cast Hall", subtitle: "Meet the Aetherveil cast and change your avatar", kind: "gallery", x: -6.2, z: 22, color: "#52e6ff", radius: 2.1 },
    { id: "ramen", title: "Night Market Ramen", subtitle: "Hot bowls at the south stall", kind: "ramen", x: 5.8, z: 16.6, color: "#ffc27a", radius: 1.9 },
    { id: "vending", title: "Aether Vending", subtitle: "Cold drinks, 24 hours", kind: "vending", x: 5.8, z: -4.6, color: "#4ade80", radius: 1.8 },
    { id: "arcade", title: "Veil Arcade", subtitle: "High / Low cards and Neon Reflex", kind: "arcade", x: -5.2, z: -16, color: "#a78bfa", radius: 2.0 },
    { id: "shrine", title: "Aetherveil Shrine", subtitle: "Draw an omikuji fortune", kind: "fortune", x: 5.3, z: -36.2, color: "#ff6fd8", radius: 2.0 },
    { id: "station", title: "Aetherveil Maglev", subtitle: "Fast travel along the sky line", kind: "station", x: 5.4, z: 57.0, color: "#35d6d0", radius: 2.0 },
    { id: "overlook", title: "Sky Ring Overlook", subtitle: "Photo spot above the city", kind: "viewpoint", x: 0, z: -55.5, color: "#ffd98a", radius: 2.2 },
    { id: "cast-enter", title: "Cast Hall", subtitle: "Step inside the hall of the seven", kind: "enter", interior: "aether-hall", x: -6.2, z: 25.4, color: "#52e6ff", radius: 1.7 },
    { id: "arcade-enter", title: "Veil Arcade", subtitle: "Step inside the arcade lounge", kind: "enter", interior: "aether-arcade", x: -5.2, z: -19.6, color: "#a78bfa", radius: 1.7 },
  ];
  const poiRings: { ring: THREE.Mesh; pillar: THREE.Mesh; base: number; ph: number }[] = [];
  for (const poi of pois) {
    const col = new THREE.Color(poi.color).getHex();
    const ring = add(group, new THREE.TorusGeometry(1.05, 0.04, 8, 36), lens(col, 1.9), poi.x, 0.05, poi.z);
    ring.rotation.x = Math.PI / 2;
    const pillar = add(group, new THREE.CylinderGeometry(0.1, 0.16, 2.6, 12, 1, true), additive(col, 0.34), poi.x, 1.35, poi.z);
    glowSprite(group, col, poi.x, 0.25, poi.z, 3.2, 3.2, 0.4);
    poiRings.push({ ring, pillar, base: 0.34, ph: poi.x + poi.z });
  }
  animated.push((t) => {
    for (const p of poiRings) {
      const m = p.pillar.material as THREE.MeshBasicMaterial;
      m.opacity = p.base + Math.sin(t * 2.0 + p.ph) * 0.12;
      p.ring.scale.setScalar(1 + Math.sin(t * 1.6 + p.ph) * 0.05);
    }
  });

  // 1. Cast Hall pavilion
  {
    const px = -6.4;
    const pz = 22;
    const pav = std(0x1b2138, 0.5, 0.55, 0x3b82f6, 0.12);
    for (const ax of [-1.5, 1.5]) for (const az of [-1.5, 1.5]) {
      add(group, new THREE.CylinderGeometry(0.11, 0.14, 3.3, 10), pav, px + ax, 1.65, pz + az);
      add(group, new THREE.BoxGeometry(0.22, 0.08, 0.22), lens(0x52e6ff, 1.4), px + ax, 3.3, pz + az);
    }
    const roof = add(group, new THREE.ConeGeometry(2.7, 1.25, 4), std(0x1a2140, 0.5, 0.5, 0x52e6ff, 0.14), px, 3.9, pz);
    roof.rotation.y = Math.PI / 4;
    const roofEdge = add(group, new THREE.TorusGeometry(1.92, 0.045, 6, 4), lens(0x52e6ff, 1.8), px, 3.32, pz);
    roofEdge.rotation.x = Math.PI / 2;
    roofEdge.rotation.z = Math.PI / 4;
    add(group, new THREE.CylinderGeometry(0.16, 0.3, 2.3, 14, 1, true), additive(0x52e6ff, 0.36), px, 1.35, pz);
    add(group, new THREE.OctahedronGeometry(0.32, 0), lens(0x9fe8ff, 1.8), px, 2.65, pz);
    glowSprite(group, 0x52e6ff, px, 1.8, pz, 3.6, 4.2, 0.45);
    addSign(px, 4.75, pz + 1.1, "CAST HALL", "cyan", { sub: "星詠館", rotY: 0.1, scale: 0.64 });
    colliders.push({ minX: px - 0.55, maxX: px + 0.55, minZ: pz - 0.55, maxZ: pz + 0.55 });
  }
  // 2. Night Market Ramen stall (front faces south, toward the spawn)
  {
    const sx = 7.0;
    const sz = 13.6;
    const wood = std(0x3a2a2e, 0.75, 0.12, 0xff9a4a, 0.1);
    add(group, new RoundedBoxGeometry(2.9, 1.15, 1.7, 3, 0.1), wood, sx, 0.58, sz);
    add(group, new RoundedBoxGeometry(3.1, 0.14, 2.0, 2, 0.05), std(0x1a1420, 0.6, 0.3), sx, 1.22, sz);
    for (const ax of [-1.35, 1.35]) add(group, new THREE.CylinderGeometry(0.07, 0.07, 2.7, 8), wood, sx + ax, 1.5, sz + 0.7);
    const awning = add(group, new THREE.BoxGeometry(3.4, 0.14, 2.6), std(0x8a2a3a, 0.7, 0.1, 0xff6a4a, 0.2), sx, 2.92, sz + 0.1);
    awning.rotation.x = -0.08;
    addSign(sx - 1.62, 2.2, sz + 0.3, "ラーメン", "amber", { vertical: true, rotY: 0, scale: 0.55 });
    for (const ax of [-0.75, 0.4]) {
      add(group, new THREE.CylinderGeometry(0.24, 0.24, 0.5, 12), lanternPaper, sx + ax, 2.35, sz + 0.62);
      glowSprite(group, 0xffbe72, sx + ax, 2.35, sz + 0.68, 2.2, 2.2, 0.55);
    }
    for (const ax of [-0.7, 0.7]) {
      add(group, new THREE.CylinderGeometry(0.26, 0.3, 0.64, 10), std(0x7a2a3a, 0.6, 0.15, 0xd94a2a, 0.3), sx + ax * 0.85, 0.32, sz + 1.28);
      add(group, new THREE.CylinderGeometry(0.3, 0.3, 0.08, 10), wood, sx + ax * 0.85, 0.66, sz + 1.28);
    }
    colliders.push({ minX: sx - 1.55, maxX: sx + 1.55, minZ: sz - 0.95, maxZ: sz + 1.6 });
  }
  // 3. Aether vending machines
  {
    const vendTex = vendingTexture();
    texDispose.push(vendTex);
    const g = new THREE.Group();
    g.position.set(7.4, 0, -4.8);
    g.rotation.y = -Math.PI / 2;
    for (const vx of [-0.72, 0.68]) {
      const body = std(0x18203a, 0.45, 0.5, 0x35d6ff, 0.18);
      const front = new THREE.MeshStandardMaterial({ map: vendTex, emissiveMap: vendTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.85, roughness: 0.4, metalness: 0.3 });
      add(g, new THREE.BoxGeometry(1.25, 1.95, 0.85), [body, body, body, body, front, body], vx, 0.98, 0);
    }
    add(g, new THREE.BoxGeometry(2.6, 0.16, 1.0), std(0x11203a, 0.4, 0.5, 0x52e6ff, 0.35), -0.02, 2.05, 0);
    glowSprite(g, 0x8fe8ff, -0.02, 1.2, 0.7, 3.4, 3.0, 0.4);
    group.add(g);
    addSign(7.4, 2.85, -4.8, "DRINKS", "green", { sub: "24H", rotY: -Math.PI / 2, scale: 0.55 });
    colliders.push({ minX: 6.55, maxX: 8.6, minZ: -6.05, maxZ: -3.55 });
  }
  // 4. Veil Arcade storefront
  {
    const shopTex = tealShopTexture();
    texDispose.push(shopTex);
    const frontMat = new THREE.MeshStandardMaterial({ map: shopTex, emissiveMap: shopTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.85, roughness: 0.5, metalness: 0.2 });
    const shell = std(0x161b30, 0.55, 0.4, 0x3b4a9a, 0.12);
    const arcade = add(group, new RoundedBoxGeometry(3.3, 3.3, 5.6, 2, 0.14), shell, -7.7, 1.65, -16);
    arcade.name = "veil-arcade-storefront";
    const shopFront = add(group, new THREE.PlaneGeometry(5.3, 3.1), frontMat, -6.03, 1.65, -16);
    shopFront.rotation.y = Math.PI / 2;
    const screen = makeAnimatedScreen();
    texDispose.push(screen.texture);
    const screenMesh = add(group, new THREE.PlaneGeometry(3.4, 1.7), new THREE.MeshBasicMaterial({ map: screen.texture, color: new THREE.Color(1.08, 1.08, 1.08) }), -6.02, 2.5, -16.9);
    screenMesh.rotation.y = Math.PI / 2;
    add(group, new THREE.BoxGeometry(0.12, 1.9, 3.7), std(0x0d1120, 0.5, 0.5), -6.08, 2.5, -16.9);
    animated.push((t) => screen.draw(t));
    addSign(-5.85, 4.15, -15.2, "VEIL ARCADE", "violet", { sub: "ゲーム", rotY: Math.PI / 2, scale: 0.7 });
    glowSprite(group, 0xa78bfa, -5.6, 1.8, -16, 5.0, 5.0, 0.4);
    colliders.push({ minX: -9.5, maxX: -5.9, minZ: -18.95, maxZ: -13.05 });
  }
  // 5. Aetherveil shrine
  {
    buildTorii(6.6, 0, -36.5, 0.6, Math.PI / 2);
    const shrine = add(group, new RoundedBoxGeometry(1.5, 1.7, 2.2, 3, 0.12), std(0x2a1a22, 0.75, 0.12, 0xff8a4a, 0.22), 8.2, 0.85, -36.5);
    const shrineRoof = add(group, new THREE.ConeGeometry(1.8, 1.0, 4), std(0x161826, 0.5, 0.35), 8.2, 2.15, -36.5);
    shrineRoof.rotation.y = Math.PI / 4;
    add(group, new THREE.BoxGeometry(0.1, 0.95, 0.75), lens(0xffb066, 1.5), 7.43, 0.95, -36.5);
    glowSprite(group, 0xffb066, 7.2, 1.2, -36.5, 2.8, 2.8, 0.5);
    addSign(7.2, 3.6, -36.5, "OMIKUJI", "pink", { sub: "おみくじ", rotY: -Math.PI / 2, scale: 0.6 });
    colliders.push({ minX: 7.25, maxX: 8.95, minZ: -37.7, maxZ: -35.3 });
    // torii pillars as small colliders
    colliders.push({ minX: 6.25, maxX: 6.95, minZ: -38.3, maxZ: -37.7 });
    colliders.push({ minX: 6.25, maxX: 6.95, minZ: -35.3, maxZ: -34.7 });
  }
  // 6. Maglev station kiosk
  {
    const sz = 56.4;
    const kiosk = std(0x1a2238, 0.5, 0.5, 0x35d6d0, 0.12);
    for (const az of [-1.5, 1.5]) add(group, new THREE.CylinderGeometry(0.09, 0.11, 2.9, 8), kiosk, 7.4, 1.45, sz + az);
    add(group, new RoundedBoxGeometry(2.2, 0.15, 4.0, 2, 0.06), kiosk, 7.4, 2.95, sz);
    add(group, new THREE.BoxGeometry(0.08, 2.2, 3.4), lens(0x35d6d0, 0.85), 7.4, 1.5, sz);
    add(group, new THREE.BoxGeometry(0.75, 0.5, 2.9), std(0x101a30, 0.5, 0.4), 7.82, 1.45, sz);
    add(group, new THREE.BoxGeometry(0.06, 0.3, 2.5), lens(0x9ff2ee, 1.3), 7.44, 1.45, sz);
    glowSprite(group, 0x35d6d0, 6.9, 1.6, sz, 3.6, 4.0, 0.42);
    addSign(6.9, 3.7, sz, "MAGLEV", "cyan", { sub: "天空線", rotY: -Math.PI / 2, scale: 0.62 });
    colliders.push({ minX: 8.05, maxX: 9.3, minZ: sz - 1.7, maxZ: sz + 1.7 });
  }
  // 7. Sky Ring Overlook: glass deck, telescope, sign
  {
    const glassDeck = add(group, new RoundedBoxGeometry(6.4, 0.04, 4.2, 2, 0.02), new THREE.MeshStandardMaterial({ color: 0x1a2a4a, roughness: 0.08, metalness: 0.6, transparent: true, opacity: 0.55, emissive: 0x3b82f6, emissiveIntensity: 0.22 }), 0, 0.03, -58.2);
    glassDeck.name = "overlook-glass-deck";
    for (const ax of [-1.6, 0, 1.6]) for (const az of [-59.6, -56.8]) add(group, new THREE.BoxGeometry(0.1, 0.05, 0.1), lens(0x52e6ff, 1.5), ax, 0.06, az);
    const tele = new THREE.Group();
    tele.position.set(1.9, 0, -57.0);
    for (const a of [0, 2.1, 4.2]) {
      const leg = add(tele, new THREE.CylinderGeometry(0.03, 0.04, 1.25, 6), railMetal, Math.cos(a) * 0.3, 0.6, Math.sin(a) * 0.3);
      leg.rotation.z = Math.cos(a) * 0.3;
      leg.rotation.x = -Math.sin(a) * 0.3;
    }
    const barrel = add(tele, new THREE.CylinderGeometry(0.16, 0.2, 1.25, 14), std(0x1c2440, 0.35, 0.7, 0x3b82f6, 0.2), 0, 1.42, -0.15);
    barrel.rotation.x = 1.05;
    add(barrel, new THREE.CylinderGeometry(0.13, 0.13, 0.05, 14), lens(0x9fe8ff, 2.0), 0, 0.65, 0);
    glowSprite(tele, 0x8fd8ff, 0, 1.75, -0.6, 1.8, 1.8, 0.6);
    group.add(tele);
    colliders.push({ minX: 1.45, maxX: 2.35, minZ: -57.45, maxZ: -56.55 });
    for (const ax of [-3.3, 3.3]) add(group, new THREE.CylinderGeometry(0.07, 0.09, 3.1, 8), railMetal, ax, 1.55, -59.4);
    add(group, new RoundedBoxGeometry(7.0, 0.12, 0.16, 2, 0.05), railMetal, 0, 3.12, -59.4);
    addSign(0, 2.7, -59.35, "SKY RING OVERLOOK", "amber", { sub: "天空の展望台", rotY: 0, scale: 0.72 });
  }

  /* ---------------- Aetherveil cast NPCs ---------------- */
  const npcSpots: [string, number, number, number][] = [
    ["hayate", -2.2, 32.4, 0.5],
    ["ren", -1.2, 27.2, 0.12],
    ["kaguya", 1.5, 24.0, -0.22],
    ["sumire", -2.6, 19.4, 0.5],
    ["lilith", -4.5, 24.4, 0.55],
    ["souji", 3.0, 31.2, -0.35],
    ["noa", 4.1, 40.2, -0.5],
  ];
  for (let i = 0; i < npcSpots.length; i++) {
    const [slug, x, z, rotY] = npcSpots[i];
    const member = castBySlug(slug);
    const fig = buildCastFigure(slug, { npc: true, phase: i * 1.15 });
    fig.scene.position.set(x, 0, z);
    fig.scene.rotation.y = rotY;
    group.add(fig.scene);
    const plate = nameplateTexture(member.name, member.role, `#${member.accent.toString(16).padStart(6, "0")}`);
    texDispose.push(plate);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: plate, transparent: true, depthWrite: false }));
    sprite.position.set(x, 2.22, z);
    sprite.scale.set(2.15, 0.54, 1);
    group.add(sprite);
    // faint aura under each cast member so they read from a distance
    glowPlane(member.accent, 1.8, 1.8, 0.22).position.set(x, 0.02, z);
    animated.push((_t, dt) => fig.update(dt));
  }

  /* ---------------- floating aether shards ---------------- */
  const shardPos: [number, number, number][] = [
    [-8.2, 1.5, 61],
    [8.25, 1.5, 48],
    [-8.1, 1.5, 2],
    [8.25, 1.6, -25],
    [-8.1, 1.6, -51],
    [0, 2.1, -61.5],
  ];
  const shards: Shard[] = [];
  const shardMeshes: THREE.Mesh[] = [];
  shardPos.forEach(([x, y, z], id) => {
    shards.push({ id, x, y, z });
    const m = add(
      group,
      new THREE.OctahedronGeometry(0.3, 0),
      std(0xbff4ff, 0.2, 0.3, 0x52e6ff, 2.4),
      x,
      y,
      z,
    );
    group.add(m);
    glowSprite(m, 0x7fe8ff, 0, 0, 0, 2.4, 2.4, 0.7);
    const halo = add(m, new THREE.TorusGeometry(0.55, 0.025, 6, 22), lens(0xa78bfa, 1.8));
    halo.rotation.x = Math.PI / 2;
    shardMeshes.push(m);
  });
  animated.push((t) => {
    for (let i = 0; i < shardMeshes.length; i++) {
      const m = shardMeshes[i];
      if (!m.visible) continue;
      m.rotation.y = t * 1.5 + i;
      m.position.y = shardPos[i][1] + Math.sin(t * 1.8 + i * 1.1) * 0.14;
    }
  });

  /* ---------------- falling sakura petals ---------------- */
  const petalTex = petalTexture();
  texDispose.push(petalTex);
  const MAX_PETALS = 5200;
  const petalGeo = new THREE.BufferGeometry();
  const petalPos = new Float32Array(MAX_PETALS * 3);
  const petalData: { x: number; y: number; z: number; vy: number; ph: number; vz: number }[] = [];
  for (let i = 0; i < MAX_PETALS; i++) {
    const d = { x: (rand() - 0.5) * 46, y: 0.4 + rand() * 20, z: (rand() - 0.5) * 58, vy: 0.55 + rand() * 1.05, ph: rand() * 6.28, vz: 0.2 + rand() * 0.4 };
    petalData.push(d);
    petalPos[i * 3] = d.x;
    petalPos[i * 3 + 1] = d.y;
    petalPos[i * 3 + 2] = d.z;
  }
  petalGeo.setAttribute("position", new THREE.BufferAttribute(petalPos, 3));
  const petalMat = new THREE.PointsMaterial({
    map: petalTex,
    size: 0.3,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    color: 0xffd0e6,
    sizeAttenuation: true,
  });
  const petals = new THREE.Points(petalGeo, petalMat);
  petals.frustumCulled = false;
  group.add(petals);
  let petalCount = 3200;
  petalGeo.setDrawRange(0, petalCount);
  animated.push((t, dt, cam) => {
    petals.position.set(cam.x, 0, cam.z);
    for (let i = 0; i < petalCount; i++) {
      const d = petalData[i];
      d.y -= d.vy * dt;
      d.x += Math.sin(t * 0.7 + d.ph) * 0.5 * dt + 0.16 * dt;
      d.z += Math.cos(t * 0.5 + d.ph) * d.vz * dt;
      if (d.y < 0.05) {
        d.y = 12 + Math.random() * 10;
        d.x = (Math.random() - 0.5) * 46;
        d.z = (Math.random() - 0.5) * 58;
      }
      const k = i * 3;
      petalPos[k] = d.x;
      petalPos[k + 1] = d.y;
      petalPos[k + 2] = d.z;
    }
    petalGeo.attributes.position.needsUpdate = true;
  });
  if (opts.shadows) {
    // nothing extra: petals, towers and signs stay light
  }

  /* ---------------- handle ---------------- */
  const handle: CityHandle = {
    colliders,
    pois,
    shards,
    shardMeshes,
    setShardCollected(id, collected) {
      const m = shardMeshes[id];
      if (m) m.visible = !collected;
    },
    setWeatherCount(count) {
      petalCount = Math.max(0, Math.min(MAX_PETALS, Math.floor(count)));
      petalGeo.setDrawRange(0, petalCount);
      petals.visible = petalCount > 0;
    },
    update(t, dt, cameraPos) {
      skyMat.uniforms.uTime.value = t;
      sky.position.set(cameraPos.x, 0, cameraPos.z);
      for (const fn of animated) fn(t, dt, cameraPos);
    },
    dispose() {
      scene.remove(group);
      group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh || (obj as THREE.Points).isPoints || (obj as THREE.LineSegments).isLineSegments) {
          mesh.geometry?.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            const m = mat as THREE.MeshStandardMaterial;
            m.map?.dispose();
            m.alphaMap?.dispose();
            m.dispose();
          }
        }
      });
      facadeCache.forEach((t) => t.dispose());
      signCache.forEach((t) => t.dispose());
      billboardCache.forEach((t) => t.dispose());
      texDispose.forEach((t) => t.dispose());
      skyMat.dispose();
      scene.remove(hemi, key, key.target);
      for (const l of extraLights) scene.remove(l);
    },
  };
  return handle;
}

/** A second arcade front texture in teal, built like the shared shopfront texture. */
function tealShopTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const { c, ctx } = canvas2d(W, H);
  ctx.fillStyle = "#07060f";
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#1a1238");
  g.addColorStop(1, "#0b2740");
  ctx.fillStyle = g;
  ctx.fillRect(18, 18, W - 36, H - 36);
  ctx.strokeStyle = "#a78bfa";
  ctx.lineWidth = 6;
  ctx.shadowColor = "#a78bfa";
  ctx.shadowBlur = 20;
  ctx.strokeRect(22, 22, W - 44, H - 44);
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#111a34";
  ctx.fillRect(48, 300, W - 96, 170);
  ctx.fillStyle = "#52e6ff";
  ctx.font = "900 74px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.shadowColor = "#52e6ff";
  ctx.shadowBlur = 24;
  ctx.fillText("ARCADE", W / 2, 120);
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffd0f0";
  ctx.font = "700 40px 'Segoe UI', Arial, sans-serif";
  ctx.fillText("VEIL ARCADE · ゲーム", W / 2, 190);
  const cols = ["#ff6fd8", "#52e6ff", "#ffd28a", "#a78bfa", "#4ade80"];
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = cols[i];
    ctx.shadowColor = cols[i];
    ctx.shadowBlur = 16;
    ctx.fillRect(70 + i * 76, 250, 50, 40);
  }
  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(255,255,255,0.07)";
  for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 1.5);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
