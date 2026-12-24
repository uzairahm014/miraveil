import * as THREE from "three";
import type { CityBuildOpts, CityHandle, Collider, Poi, Shard } from "./city-types";

/**
 * Sakura District: a warm spring dusk street built from simple shapes and
 * canvas textures. Cherry trees and lantern strings line the path, a stream
 * with koi crosses under a vermilion bridge, and an omikuji shrine closes the
 * north end. The engine talks to this scene only through CityHandle.
 */

const STREAM_Z = 26.1;

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (ctx) draw(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function skyTexture(): THREE.CanvasTexture {
  return canvasTex(64, 512, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, "#1b1738");
    g.addColorStop(0.3, "#4a2f63");
    g.addColorStop(0.5, "#a8507f");
    g.addColorStop(0.64, "#f08d86");
    g.addColorStop(0.76, "#ffc48f");
    g.addColorStop(1, "#ffd9a8");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 512);
  });
}

function paversTexture(): THREE.CanvasTexture {
  const rand = rng(4242);
  const tex = canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = "#b89a8e";
    ctx.fillRect(0, 0, 256, 256);
    // stone tiles in staggered rows
    for (let row = 0; row < 8; row++) {
      const y = row * 32;
      const offset = row % 2 ? 32 : 0;
      for (let col = -1; col < 5; col++) {
        const x = col * 64 + offset;
        const shade = 176 + Math.floor(rand() * 24);
        ctx.fillStyle = `rgb(${shade}, ${shade - 30}, ${shade - 42})`;
        ctx.fillRect(x + 2, y + 2, 60, 28);
      }
    }
    ctx.strokeStyle = "rgba(74, 48, 56, 0.55)";
    ctx.lineWidth = 2;
    for (let row = 0; row <= 8; row++) {
      ctx.beginPath();
      ctx.moveTo(0, row * 32);
      ctx.lineTo(256, row * 32);
      ctx.stroke();
    }
    // fallen petals on the stone
    for (let i = 0; i < 46; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(255, 183, 213, 0.85)" : "rgba(255, 214, 230, 0.85)";
      ctx.beginPath();
      ctx.ellipse(rand() * 256, rand() * 256, 3 + rand() * 3, 2 + rand() * 2, rand() * 3.1, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function grassTexture(): THREE.CanvasTexture {
  const rand = rng(9191);
  const tex = canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = "#3f5a45";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(84, 120, 82, 0.55)" : "rgba(42, 68, 50, 0.55)";
      ctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 3, 2 + rand() * 3);
    }
    for (let i = 0; i < 64; i++) {
      ctx.fillStyle = rand() > 0.4 ? "rgba(255, 183, 213, 0.8)" : "rgba(255, 222, 236, 0.7)";
      ctx.beginPath();
      ctx.ellipse(rand() * 256, rand() * 256, 2 + rand() * 2.5, 1.5 + rand() * 2, rand() * 3.1, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function woodTexture(): THREE.CanvasTexture {
  const rand = rng(1212);
  const tex = canvasTex(128, 128, (ctx) => {
    ctx.fillStyle = "#9a6045";
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 18; i++) {
      ctx.strokeStyle = rand() > 0.5 ? "rgba(84, 44, 30, 0.45)" : "rgba(190, 130, 96, 0.4)";
      ctx.lineWidth = 1 + rand() * 2;
      const x = (i / 18) * 128 + rand() * 4;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 4, 42, x - 4, 86, x + 2, 128);
      ctx.stroke();
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function shojiTexture(): THREE.CanvasTexture {
  return canvasTex(128, 128, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, "#ffe7bb");
    g.addColorStop(1, "#f6bd7d");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = "#4a2f28";
    ctx.lineWidth = 5;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo((i / 4) * 128, 0);
      ctx.lineTo((i / 4) * 128, 128);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, (i / 4) * 128);
      ctx.lineTo(128, (i / 4) * 128);
      ctx.stroke();
    }
    ctx.strokeStyle = "#3a231f";
    ctx.lineWidth = 10;
    ctx.strokeRect(0, 0, 128, 128);
  });
}

function stripeTexture(): THREE.CanvasTexture {
  return canvasTex(64, 64, (ctx) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? "#fff1f5" : "#f26d8f";
      ctx.fillRect(i * 8, 0, 8, 64);
    }
  });
}

function bannerTexture(colour: string, accent: string): THREE.CanvasTexture {
  return canvasTex(64, 192, (ctx) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, 64, 192);
    ctx.fillStyle = accent;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(32, 34 + i * 42, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(32, 34 + i * 42, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(60, 30, 40, 0.5)";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 60, 188);
  });
}

function waterTexture(): THREE.CanvasTexture {
  const rand = rng(777);
  const tex = canvasTex(256, 64, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, "#3d8fa8");
    g.addColorStop(0.5, "#5fb6c9");
    g.addColorStop(1, "#2f7891");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = "rgba(230, 250, 255, 0.5)";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 26; i++) {
      const y = rand() * 64;
      const x = rand() * 256;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 14, y - 3, x + 30 + rand() * 24, y);
      ctx.stroke();
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function petalTexture(): THREE.CanvasTexture {
  return canvasTex(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, "rgba(255, 236, 244, 1)");
    g.addColorStop(0.55, "rgba(255, 178, 210, 0.95)");
    g.addColorStop(1, "rgba(255, 150, 195, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(32, 32, 14, 24, 0.6, 0, Math.PI * 2);
    ctx.fill();
  });
}

function glowTextureSakura(): THREE.CanvasTexture {
  return canvasTex(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, "rgba(255, 255, 255, 1)");
    g.addColorStop(0.35, "rgba(255, 255, 255, 0.55)");
    g.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
}

function signTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  return canvasTex(256, 96, (ctx) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = "rgba(60, 32, 24, 0.75)";
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 88);
    ctx.fillStyle = fg;
    ctx.font = "bold 54px 'Yu Mincho', 'MS Mincho', 'Noto Serif JP', serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 128, 52);
  });
}

export function buildSakuraCity(scene: THREE.Scene, opts: CityBuildOpts): CityHandle {
  const group = new THREE.Group();
  group.name = "sakura-district";
  scene.add(group);
  const colliders: Collider[] = [];
  const pois: Poi[] = [];
  const shards: Shard[] = [];
  const shardMeshes: THREE.Mesh[] = [];
  const animated: ((t: number, dt: number) => void)[] = [];
  const rand = rng(20261224);
  const lastCam = new THREE.Vector3();

  const addCollider = (minX: number, maxX: number, minZ: number, maxZ: number) => {
    colliders.push({ minX, maxX, minZ, maxZ });
  };
  const addBox = (w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  const std = (color: number, roughness = 0.85, metalness = 0, emissive = 0x000000, emissiveIntensity = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });

  const glowTex = glowTextureSakura();

  /* ---------------- sky, sun and far hills ---------------- */
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false, depthWrite: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(360, 32, 18), skyMat);
  sky.renderOrder = -2;
  group.add(sky);

  const sunTex = canvasTex(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, "rgba(255, 246, 224, 1)");
    g.addColorStop(0.25, "rgba(255, 214, 160, 0.9)");
    g.addColorStop(0.6, "rgba(255, 160, 120, 0.35)");
    g.addColorStop(1, "rgba(255, 140, 110, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, transparent: true, opacity: 0.95, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  sunGlow.position.set(-34, 30, -210);
  sunGlow.scale.setScalar(120);
  group.add(sunGlow);
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(9, 20, 12), new THREE.MeshBasicMaterial({ color: 0xfff0d2, fog: false }));
  sunDisc.position.set(-34, 30, -214);
  group.add(sunDisc);

  const hillMat = std(0x4a3358, 1, 0);
  const hillGeo = new THREE.SphereGeometry(1, 14, 10);
  [
    [-62, -16, -130, 60, 22, 26],
    [10, -18, -150, 78, 24, 30],
    [70, -15, -128, 54, 19, 24],
    [-70, -12, -90, 40, 16, 22],
    [75, -12, -86, 44, 15, 22],
  ].forEach(([x, y, z, sx, sy, sz]) => {
    const hill = new THREE.Mesh(hillGeo, hillMat);
    hill.position.set(x, y, z);
    hill.scale.set(sx, sy, sz);
    group.add(hill);
  });

  /* ---------------- lights ---------------- */
  const hemi = new THREE.HemisphereLight(0xffd9c4, 0x4a3355, 0.98);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffc59c, 1.55);
  sun.position.set(-26, 26, -46);
  sun.target.position.set(0, 0, -6);
  sun.castShadow = opts.shadows;
  if (opts.shadows) {
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -26;
    sun.shadow.camera.right = 26;
    sun.shadow.camera.top = 46;
    sun.shadow.camera.bottom = -46;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 140;
    sun.shadow.bias = -0.0008;
  }
  scene.add(sun, sun.target);

  const warmLights: THREE.PointLight[] = [];
  const addWarm = (color: number, intensity: number, distance: number, x: number, y: number, z: number) => {
    const l = new THREE.PointLight(color, intensity, distance, 1.7);
    l.position.set(x, y, z);
    scene.add(l);
    warmLights.push(l);
    return l;
  };
  addWarm(0xffb070, 22, 26, 0, 4.2, -50);
  addWarm(0xffb257, 16, 18, 0, 3.6, STREAM_Z);
  addWarm(0xff9cc4, 14, 16, 5.4, 3.2, -6);
  addWarm(0xffc27a, 7, 13, -4.8, 2.4, 10);
  addWarm(0xffc27a, 10, 16, 0, 3.4, 62);

  /* ---------------- ground, path and terraces ---------------- */
  const grassMat = new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 0.95, metalness: 0 });
  grassMat.map!.repeat.set(10, 24);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(76, 176), grassMat);
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(0, -0.02, 4);
  grass.receiveShadow = true;
  group.add(grass);

  const paverMat = new THREE.MeshStandardMaterial({ map: paversTexture(), roughness: 0.9, metalness: 0 });
  paverMat.map!.repeat.set(3, 34);
  const path = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 136), paverMat);
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.02, 2);
  path.receiveShadow = true;
  group.add(path);

  const terraceMat = new THREE.MeshStandardMaterial({ map: paversTexture(), color: 0xdab8a8, roughness: 0.92 });
  terraceMat.map = terraceMat.map!.clone();
  terraceMat.map!.repeat.set(1.2, 34);
  terraceMat.map!.needsUpdate = true;
  for (const side of [-1, 1]) {
    const terrace = addBox(4.4, 0.22, 136, terraceMat, side * 8.5, 0.11 - 0.02, 2);
    terrace.receiveShadow = true;
    // curb edge
    addBox(0.22, 0.12, 136, std(0x9c8478, 0.9), side * 6.42, 0.06, 2);
  }

  /* ---------------- stream, koi and bridge ---------------- */
  const waterTex = waterTexture();
  waterTex.repeat.set(10, 1);
  // stream runs across the district under the bridge; the bridge gap (x -3.5..3.5) is walkable
  const waterMat = new THREE.MeshStandardMaterial({
    map: waterTex,
    color: 0xa8e2ee,
    roughness: 0.16,
    metalness: 0.25,
    transparent: true,
    opacity: 0.9,
    emissive: 0x1d5568,
    emissiveIntensity: 0.4,
  });
  addBox(34, 0.08, 3.4, std(0x14303a, 0.9), 0, -0.3, STREAM_Z);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(34, 3.0), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.06, STREAM_Z);
  group.add(water);
  animated.push((t, dt) => {
    waterTex.offset.x += dt * 0.035;
    waterTex.offset.y = Math.sin(t * 0.6) * 0.03;
  });

  // bank stones
  const rockMat = std(0x8b7f86, 0.95);
  const rockGeo = new THREE.DodecahedronGeometry(0.32, 0);
  for (const bankZ of [STREAM_Z - 1.72, STREAM_Z + 1.72]) {
    for (let x = -14; x <= 14; x += 0.82) {
      if (Math.abs(x) < 3.6) continue;
      const rock = new THREE.Mesh(rockGeo, rockMat);
      const s = 0.7 + rand() * 0.75;
      rock.scale.set(s, s * 0.55, s);
      rock.position.set(x + (rand() - 0.5) * 0.3, 0.08, bankZ + (rand() - 0.5) * 0.25);
      rock.rotation.y = rand() * 3;
      rock.castShadow = false;
      group.add(rock);
    }
  }
  addCollider(-10.7, -3.5, STREAM_Z - 1.7, STREAM_Z + 1.7);
  addCollider(3.5, 10.7, STREAM_Z - 1.7, STREAM_Z + 1.7);

  // koi fish gliding at the surface
  const koi = new THREE.Group();
  group.add(koi);
  const koiColours = [0xff8a3d, 0xfff1e0, 0xff5a3c, 0xffb347, 0xffffff, 0xe8552f];
  const koiBodyGeo = new THREE.SphereGeometry(0.16, 8, 6);
  const koiTailGeo = new THREE.ConeGeometry(0.11, 0.22, 6);
  const koiFish: { node: THREE.Group; cx: number; cz: number; rx: number; rz: number; speed: number; phase: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const fish = new THREE.Group();
    const mat = std(koiColours[i % koiColours.length], 0.5, 0.1, 0x3a1408, 0.2);
    const body = new THREE.Mesh(koiBodyGeo, mat);
    body.scale.set(1.9, 0.6, 0.85);
    fish.add(body);
    const tail = new THREE.Mesh(koiTailGeo, mat);
    tail.rotation.z = Math.PI / 2;
    tail.scale.set(1, 0.9, 1);
    tail.position.x = -0.33;
    fish.add(tail);
    koi.add(fish);
    const onRight = i % 2 === 0;
    koiFish.push({
      node: fish,
      cx: onRight ? 6.6 + (rand() - 0.5) * 1.6 : -6.6 + (rand() - 0.5) * 1.6,
      cz: STREAM_Z + (rand() - 0.5) * 0.5,
      rx: 1.6 + rand() * 1.5,
      rz: 0.55 + rand() * 0.35,
      speed: 0.35 + rand() * 0.3,
      phase: rand() * 6.28,
    });
  }
  animated.push((t) => {
    for (const f of koiFish) {
      const a = t * f.speed + f.phase;
      const x = f.cx + Math.cos(a) * f.rx;
      const z = f.cz + Math.sin(a * 1.3 + f.phase) * f.rz;
      const dx = -Math.sin(a) * f.rx * f.speed;
      const dz = Math.cos(a * 1.3 + f.phase) * f.rz * 1.3 * f.speed;
      f.node.position.set(x, 0.1 + Math.sin(a * 2.2) * 0.02, z);
      f.node.rotation.y = Math.atan2(-dz, dx);
      f.node.rotation.z = Math.sin(t * 3 + f.phase) * 0.12;
    }
  });

  // lily pads
  const padMat = std(0x4f8a5b, 0.7, 0, 0x0c2a1a, 0.2);
  [
    [-8.6, 25.2, 0.46],
    [-9.6, 27.0, 0.38],
    [-7.4, 27.1, 0.32],
    [8.9, 25.3, 0.44],
    [9.9, 27.0, 0.36],
    [7.6, 27.2, 0.3],
    [-11.2, 26.3, 0.4],
  ].forEach(([x, z, r]) => {
    const pad = new THREE.Mesh(new THREE.CircleGeometry(r, 18, 0.35, Math.PI * 2 - 0.5), padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.rotation.z = rand() * 6;
    pad.position.set(x, 0.035, z);
    group.add(pad);
  });

  // vermilion bridge
  const bridgeWood = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xd7a58c, roughness: 0.8 });
  bridgeWood.map!.repeat.set(2, 1);
  const redMat = std(0xd9482f, 0.55, 0.05, 0x5a1408, 0.22);
  const goldMat = std(0xe8b04a, 0.4, 0.5, 0x6a4a08, 0.25);
  const deck = addBox(7.0, 0.16, 3.9, bridgeWood, 0, -0.04, STREAM_Z);
  deck.receiveShadow = true;
  for (const sx of [-1, 1]) {
    // deck side beam
    addBox(0.18, 0.3, 4.0, redMat, sx * 3.4, 0.05, STREAM_Z);
    // posts
    for (const pz of [-1.85, -0.62, 0.62, 1.85]) {
      addBox(0.16, 1.0, 0.16, redMat, sx * 3.3, 0.5, STREAM_Z + pz);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), goldMat);
      cap.position.set(sx * 3.3, 1.06, STREAM_Z + pz);
      group.add(cap);
    }
    // top rail
    addBox(0.13, 0.11, 4.0, redMat, sx * 3.3, 0.92, STREAM_Z);
    addBox(0.1, 0.08, 4.0, redMat, sx * 3.3, 0.56, STREAM_Z);
    addCollider(sx > 0 ? 3.15 : -3.55, sx > 0 ? 3.55 : -3.15, STREAM_Z - 2.0, STREAM_Z + 2.0);
  }
  // bridge lantern posts
  for (const sx of [-1, 1]) {
    addBox(0.14, 2.0, 0.14, std(0x3a2622, 0.8), sx * 3.3, 1.0, STREAM_Z - 2.15);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), std(0xffd9a0, 0.6, 0, 0xffb257, 2.2));
    lamp.scale.set(1, 1.25, 1);
    lamp.position.set(sx * 3.3, 2.12, STREAM_Z - 2.15);
    group.add(lamp);
  }

  /* ---------------- cherry trees ---------------- */
  const canopyColours = [0xffb3d1, 0xff9dc4, 0xffc9de, 0xff8cb8];
  const canopyMats = canopyColours.map((hex) => std(hex, 0.85, 0, hex, 0.2));
  const canopyGeo = new THREE.SphereGeometry(1, 9, 7);
  const trunkGeo = new THREE.CylinderGeometry(0.26, 0.4, 3.4, 7);
  const branchGeo = new THREE.CylinderGeometry(0.1, 0.16, 1.9, 6);
  const barkMat = std(0x4a3038, 0.95);

  const addCherryTree = (x: number, z: number, scale = 1) => {
    const baseY = Math.abs(x) > 6.3 ? 0.2 : 0;
    const tree = new THREE.Group();
    tree.position.set(x, baseY, z);
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.position.y = 1.7 * scale;
    trunk.scale.set(scale, scale, scale);
    trunk.castShadow = opts.shadows;
    tree.add(trunk);
    for (let b = 0; b < 3; b++) {
      const branch = new THREE.Mesh(branchGeo, barkMat);
      const ang = (b / 3) * Math.PI * 2 + rand() * 0.6;
      branch.position.set(Math.cos(ang) * 0.55 * scale, 3.0 * scale + b * 0.18 * scale, Math.sin(ang) * 0.55 * scale);
      branch.rotation.z = Math.cos(ang) * 0.75;
      branch.rotation.x = -Math.sin(ang) * 0.75;
      tree.add(branch);
    }
    const blobs = 7;
    for (let b = 0; b < blobs; b++) {
      const blob = new THREE.Mesh(canopyGeo, canopyMats[Math.floor(rand() * canopyMats.length)]);
      const ang = (b / blobs) * Math.PI * 2 + rand() * 0.5;
      const rad = b === 0 ? 0 : (1.15 + rand() * 0.75) * scale;
      blob.position.set(Math.cos(ang) * rad, (4.35 + (b === 0 ? 0.55 : rand() * 0.5)) * scale, Math.sin(ang) * rad);
      const s = (b === 0 ? 1.55 : 1.0 + rand() * 0.45) * scale;
      blob.scale.set(s * 1.15, s * 0.8, s * 1.15);
      blob.castShadow = opts.shadows;
      tree.add(blob);
    }
    group.add(tree);
    addCollider(x - 0.5 * scale, x + 0.5 * scale, z - 0.5 * scale, z + 0.5 * scale);
  };

  const treeSpots: [number, number, number][] = [
    [-8.9, 62, 1.0], [-9.3, 54, 1.12], [-8.6, 42, 0.95], [-9.0, 32, 1.08], [-8.8, 18, 1.0], [-9.3, 4, 1.1], [-8.9, -10, 1.02], [-8.6, -34, 0.95], [-9.0, -50, 1.05],
    [9.1, 62, 1.05], [8.7, 52, 0.95], [9.2, 42, 1.1], [8.8, 34, 1.0], [9.0, 18, 1.08], [9.2, 6, 1.0], [8.9, -14, 1.06], [9.3, -28, 0.98], [8.8, -48, 1.08], [9.0, -54, 0.92],
  ];
  treeSpots.forEach(([x, z, s]) => addCherryTree(x, z, s));

  // blossom groves framing both far ends (outside the walkable area)
  for (let i = 0; i < 16; i++) {
    const z = -64 - rand() * 8;
    const x = -16 + i * 2.1 + (rand() - 0.5) * 1.4;
    const blob = new THREE.Mesh(canopyGeo, canopyMats[Math.floor(rand() * canopyMats.length)]);
    const s = 1.7 + rand() * 1.3;
    blob.position.set(x, 3.2 + rand() * 2.8, z);
    blob.scale.set(s * 1.2, s * 0.85, s * 1.2);
    group.add(blob);
  }
  for (let i = 0; i < 14; i++) {
    const z = 70 + rand() * 6;
    const x = -15 + i * 2.3 + (rand() - 0.5) * 1.4;
    const blob = new THREE.Mesh(canopyGeo, canopyMats[Math.floor(rand() * canopyMats.length)]);
    const s = 1.7 + rand() * 1.2;
    blob.position.set(x, 3.0 + rand() * 2.8, z);
    blob.scale.set(s * 1.2, s * 0.85, s * 1.2);
    group.add(blob);
  }

  /* ---------------- torii gate ---------------- */
  const toriiZ = -36;
  const toriiMat = std(0xd9482f, 0.5, 0.05, 0x5a1408, 0.28);
  const darkMat = std(0x2c1f26, 0.7);
  for (const sx of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 6.4, 12), toriiMat);
    pillar.position.set(sx * 4.4, 3.2, toriiZ);
    pillar.castShadow = opts.shadows;
    group.add(pillar);
    addBox(0.92, 0.3, 0.92, darkMat, sx * 4.4, 0.15, toriiZ);
    addCollider(sx * 4.4 - 0.46, sx * 4.4 + 0.46, toriiZ - 0.46, toriiZ + 0.46);
  }
  addBox(11.4, 0.44, 0.62, toriiMat, 0, 6.28, toriiZ);
  addBox(12.1, 0.2, 0.82, darkMat, 0, 6.62, toriiZ);
  for (const sx of [-1, 1]) {
    const tip = addBox(1.0, 0.2, 0.82, darkMat, sx * 6.3, 6.74, toriiZ);
    tip.rotation.z = sx * 0.22;
  }
  addBox(10.0, 0.3, 0.4, toriiMat, 0, 5.25, toriiZ);
  addBox(0.56, 0.95, 0.16, std(0x2a2028, 0.6), 0, 5.72, toriiZ + 0.24);
  addBox(0.4, 0.78, 0.05, std(0xe8b04a, 0.4, 0.5, 0x6a4a08, 0.3), 0, 5.72, toriiZ + 0.33);

  /* ---------------- omikuji shrine (north end) ---------------- */
  const stoneMat = std(0x8d7f86, 0.95);
  const shrineWood = std(0x7a4a3a, 0.8);
  const darkWood = std(0x452c26, 0.85);
  const roofMat = std(0x3a2c3f, 0.7, 0.1);
  const platform = addBox(9.6, 0.5, 7.2, stoneMat, 0, 0.25, -55.6);
  platform.receiveShadow = true;
  addCollider(-4.8, 4.8, -59.2, -52.0);
  for (let s = 0; s < 3; s++) {
    addBox(5.0 - s * 0.5, 0.12, 0.55, stoneMat, 0, 0.06 + s * 0.12, -51.65 + s * 0.0);
  }
  addBox(6.2, 3.4, 4.2, shrineWood, 0, 2.2, -56.2);
  const shojiMat = new THREE.MeshStandardMaterial({ map: shojiTexture(), roughness: 0.6, emissive: 0xffb257, emissiveIntensity: 0.32, emissiveMap: shojiTexture() });
  const shoji = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 2.7), shojiMat);
  shoji.position.set(0, 2.05, -54.05);
  group.add(shoji);
  // shrine roof
  for (const sx of [-1, 1]) {
    const panel = addBox(4.4, 0.24, 5.6, roofMat, sx * 2.0, 4.62, -56.2);
    panel.rotation.z = -sx * 0.52;
  }
  addBox(8.8, 0.36, 0.6, darkMat, 0, 5.62, -56.2);
  for (const sx of [-1, 1]) {
    const tip = addBox(0.7, 0.34, 0.6, darkMat, sx * 4.6, 5.78, -56.2);
    tip.rotation.z = sx * 0.25;
  }
  // shimenawa rope and paper streamers
  addBox(5.2, 0.14, 0.14, std(0xe6d4b0, 0.9), 0, 3.62, -53.95);
  for (const px of [-1.7, -0.6, 0.6, 1.7]) {
    const strip = addBox(0.16, 0.42, 0.04, std(0xfffbf2, 0.9), px, 3.34, -53.93);
    strip.rotation.z = px * 0.22;
  }
  // offering box and hanging lanterns
  addBox(1.5, 0.72, 0.62, darkWood, 0, 0.86, -52.4);
  for (const sx of [-1, 1]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), std(0xffd9a0, 0.6, 0, 0xffb257, 2.3));
    lamp.scale.set(1, 1.3, 1);
    lamp.position.set(sx * 2.7, 3.85, -53.5);
    group.add(lamp);
    addBox(0.05, 0.4, 0.05, darkMat, sx * 2.7, 4.2, -53.5);
  }
  // low red fence each side of the shrine yard
  for (const sx of [-1, 1]) {
    for (let z = -58; z <= -53; z += 1.25) addBox(0.14, 1.0, 0.14, toriiMat, sx * 5.5, 0.5, z);
    addBox(0.1, 0.1, 5.6, toriiMat, sx * 5.5, 0.92, -55.5);
    addBox(0.1, 0.1, 5.6, toriiMat, sx * 5.5, 0.5, -55.5);
  }
  // omikuji rack near the fortune spot
  const rack = new THREE.Group();
  rack.position.set(3.3, 0.22, -49.2);
  const rackWood = std(0x6a4030, 0.85);
  addBox(0.1, 1.7, 0.1, rackWood, -0.8, 0.85, 0, rack);
  addBox(0.1, 1.7, 0.1, rackWood, 0.8, 0.85, 0, rack);
  addBox(1.9, 0.1, 0.1, rackWood, 0, 1.65, 0, rack);
  addBox(1.9, 0.1, 0.1, rackWood, 0, 1.25, 0, rack);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 7; col++) {
      const strip = addBox(0.14, 0.34, 0.03, std(0xfffbf2, 0.9), -0.66 + col * 0.22, 1.04 - row * 0.38, 0.07, rack);
      strip.rotation.z = (rand() - 0.5) * 0.2;
    }
  }
  group.add(rack);
  addCollider(2.4, 4.2, -49.4, -49.0);

  /* ---------------- tea house (right side) ---------------- */
  const tea = new THREE.Group();
  tea.position.set(8.15, 0.22, -6.6);
  group.add(tea);
  addBox(4.4, 2.8, 3.9, std(0xe8d5c2, 0.85), 0, 1.4, 0, tea);
  for (const cx of [-2.22, 2.22]) {
    for (const cz of [-1.97, 1.97]) addBox(0.26, 2.86, 0.26, darkWood, cx, 1.43, cz, tea);
  }
  addBox(4.5, 0.22, 4.0, darkWood, 0, 2.88, 0, tea);
  const teaShoji = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 2.1), shojiMat);
  teaShoji.rotation.y = -Math.PI / 2;
  teaShoji.position.set(-2.22, 1.55, 0);
  tea.add(teaShoji);
  // noren curtain strips over the door
  const norenMat = std(0x2c3e78, 0.8);
  for (let i = 0; i < 3; i++) addBox(0.04, 0.78, 0.42, norenMat, -2.27, 2.42, -0.48 + i * 0.48, tea);
  const norenDot = new THREE.Mesh(new THREE.CircleGeometry(0.13, 14), std(0xfff6ec, 0.7));
  norenDot.rotation.y = -Math.PI / 2;
  norenDot.position.set(-2.3, 2.42, 0);
  tea.add(norenDot);
  // roof panels
  for (const sx of [-1, 1]) {
    const panel = addBox(3.2, 0.2, 5.0, roofMat, sx * 1.38, 3.62, 0, tea);
    panel.rotation.z = -sx * 0.48;
  }
  addBox(0.42, 0.28, 5.1, darkMat, 0, 4.42, 0, tea);
  for (const sx of [-1, 1]) addBox(0.5, 0.16, 0.5, goldMat, sx * 2.72, 4.02, 0, tea);
  // hanging lanterns at the entrance
  for (const lz of [-1.35, 1.35]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), std(0xffd9a0, 0.6, 0, 0xffb257, 2.2));
    lamp.position.set(-2.45, 2.85, lz);
    lamp.scale.set(1, 1.25, 1);
    tea.add(lamp);
  }
  // bench on the terrace
  addBox(0.5, 0.1, 1.6, darkWood, -2.0, 0.34, 2.35, tea);
  addBox(0.12, 0.34, 0.12, darkWood, -2.0, 0.17, 1.7, tea);
  addBox(0.12, 0.34, 0.12, darkWood, -2.0, 0.17, 3.0, tea);
  addCollider(5.85, 10.6, -8.65, -4.55);

  /* ---------------- dango stall (left side) ---------------- */
  const stall = new THREE.Group();
  stall.position.set(-6.9, 0.22, 10);
  group.add(stall);
  addBox(1.5, 1.0, 2.5, new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xd7a48a, roughness: 0.85 }), 0, 0.5, 0, stall);
  addBox(1.7, 0.08, 2.7, darkWood, 0, 1.03, 0, stall);
  // wheels on the path side
  const wheelMat = std(0x3a2622, 0.8);
  for (const wz of [-1.05, 1.05]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 16), wheelMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(0.72, 0.4, wz);
    stall.add(wheel);
    addBox(0.06, 0.7, 0.06, std(0xc9a27a, 0.8), 0.79, 0.4, wz, stall);
  }
  // awning posts and striped roof
  const awningMat = new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.8, side: THREE.DoubleSide });
  awningMat.map!.repeat.set(2.5, 1);
  for (const px of [-0.72, 0.72]) {
    for (const pz of [-1.2, 1.2]) addBox(0.08, 2.3, 0.08, darkWood, px, 2.2, pz, stall);
  }
  const awning = addBox(1.95, 0.08, 3.0, awningMat, 0.08, 3.42, 0, stall);
  awning.rotation.z = -0.14;
  const valance = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.36), awningMat);
  valance.rotation.y = Math.PI / 2;
  valance.position.set(0.97, 3.05, 0);
  stall.add(valance);
  // dango skewers on the counter
  const stickMat = std(0xc9a27a, 0.8);
  const ballColours = [0xffb3d1, 0xfff5e6, 0xb7d98b];
  for (let sIdx = 0; sIdx < 5; sIdx++) {
    const skewer = new THREE.Group();
    skewer.position.set(0.25, 1.12, -0.92 + sIdx * 0.46);
    const stick = addBox(0.03, 0.03, 0.02, stickMat, 0, 0, 0, skewer);
    stick.scale.set(1, 1, 16);
    stick.rotation.x = Math.PI / 2;
    for (let bIdx = 0; bIdx < 3; bIdx++) {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), std(ballColours[bIdx], 0.6));
      ball.position.set(0, 0.07, (bIdx - 1) * 0.16);
      skewer.add(ball);
    }
    skewer.rotation.x = 0.55;
    stall.add(skewer);
  }
  // lanterns and sign
  for (const lz of [-1.05, 1.05]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), std(0xffd9a0, 0.6, 0, 0xffb257, 1.4));
    lamp.position.set(0.98, 2.72, lz);
    lamp.scale.set(1, 1.25, 1);
    stall.add(lamp);
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.56), new THREE.MeshStandardMaterial({ map: signTexture("花見団子", "#fff3e2", "#7a2f22"), roughness: 0.8, side: THREE.DoubleSide }));
  sign.rotation.y = Math.PI / 2;
  sign.position.set(0.98, 2.42, 0);
  stall.add(sign);
  addCollider(-7.8, -6.05, 8.55, 11.45);

  /* ---------------- yukata gallery pavilion (left side) ---------------- */
  const gallery = new THREE.Group();
  gallery.position.set(-7.9, 0.2, -24);
  group.add(gallery);
  addBox(4.4, 0.16, 4.6, new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xe0b89e, roughness: 0.85 }), 0, 0.08, 0, gallery);
  for (const px of [-2.0, 2.0]) {
    for (const pz of [-2.1, 2.1]) {
      addBox(0.22, 3.0, 0.22, darkWood, px, 1.6, pz, gallery);
      addCollider(-7.9 + px - 0.17, -7.9 + px + 0.17, -24 + pz - 0.17, -24 + pz + 0.17);
    }
  }
  addBox(5.4, 0.24, 5.6, roofMat, 0, 3.2, 0, gallery);
  addBox(3.4, 0.22, 3.6, roofMat, 0, 3.66, 0, gallery);
  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.5, 8), goldMat);
  finial.position.set(0, 4.02, 0);
  gallery.add(finial);
  // hanging banners facing the path
  const bannerCols: [string, string][] = [
    ["#f78fb3", "#fff1f5"],
    ["#b79cf2", "#f4efff"],
    ["#ffe0b8", "#e0736a"],
  ];
  bannerCols.forEach(([bg, fg], i) => {
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 2.1), new THREE.MeshStandardMaterial({ map: bannerTexture(bg, fg), roughness: 0.85, side: THREE.DoubleSide }));
    banner.rotation.y = Math.PI / 2;
    banner.position.set(1.95, 1.95, -1.25 + i * 1.25);
    gallery.add(banner);
  });
  for (const lz of [-2.1, 2.1]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), std(0xffd9a0, 0.6, 0, 0xffb257, 2.2));
    lamp.position.set(2.05, 2.85, lz * 0.8);
    lamp.scale.set(1, 1.25, 1);
    gallery.add(lamp);
  }

  /* ---------------- rickshaw stand (right side) ---------------- */
  const rickshaw = new THREE.Group();
  rickshaw.position.set(7.3, 0.22, -40);
  group.add(rickshaw);
  addBox(2.2, 0.06, 3.2, new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xcaa58e, roughness: 0.85 }), 0, 0.03, -0.2, rickshaw);
  const rickWood = std(0x3a2622, 0.75);
  for (const wx of [-0.52, 0.52]) {
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.07, 10, 24), rickWood);
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(wx, 0.62, 0.2);
    rickshaw.add(wheel);
    for (let sp = 0; sp < 4; sp++) {
      const spoke = addBox(0.05, 1.02, 0.05, std(0x6a4a3a, 0.8), wx, 0.62, 0.2, rickshaw);
      spoke.rotation.x = (sp / 4) * Math.PI;
    }
  }
  addBox(0.95, 0.14, 0.9, darkWood, 0, 0.86, 0.25, rickshaw);
  const blanket = addBox(0.97, 0.08, 0.72, std(0xc22b3a, 0.8), 0, 0.95, 0.3, rickshaw);
  blanket.rotation.x = 0.05;
  addBox(0.95, 0.75, 0.12, darkWood, 0, 1.28, -0.18, rickshaw);
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.92, 16, 1, true, 0, Math.PI), std(0x2c2635, 0.85));
  hood.rotation.z = Math.PI / 2;
  hood.rotation.y = Math.PI / 2;
  hood.position.set(0, 1.45, 0.02);
  rickshaw.add(hood);
  for (const sx of [-1, 1]) {
    const shaft = addBox(0.08, 0.08, 2.9, rickWood, sx * 0.4, 0.82, -2.25, rickshaw);
    shaft.rotation.x = -0.1;
  }
  addBox(0.95, 0.08, 0.08, rickWood, 0, 0.7, -3.68, rickshaw);
  // lantern post beside the stand
  addBox(0.14, 3.0, 0.14, rickWood, -1.15, 1.5, 0.6, rickshaw);
  const postLamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), std(0xffd9a0, 0.6, 0, 0xffb257, 2.3));
  postLamp.position.set(-1.15, 3.05, 0.6);
  postLamp.scale.set(1, 1.3, 1);
  rickshaw.add(postLamp);
  const rickSign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.45), new THREE.MeshStandardMaterial({ map: signTexture("人力車", "#fff3e2", "#5a2a20"), roughness: 0.8, side: THREE.DoubleSide }));
  // Front of the plane faces the path (west), so the kanji reads the right way round.
  rickSign.rotation.y = -Math.PI / 2;
  rickSign.position.set(-1.2, 2.2, 0.6);
  rickshaw.add(rickSign);
  addCollider(6.5, 8.3, -42.6, -38.6);
  addCollider(6.0, 6.25, -40.5, -38.8);

  /* ---------------- stone lanterns along the path ---------------- */
  const lanternStone = std(0x8d7f86, 0.95);
  const lanternGlow = std(0xffe2b8, 0.6, 0, 0xffb257, 1.8);
  for (const z of [58, 46, 34, 18, 4, -12, -30, -50]) {
    for (const sx of [-1, 1]) {
      const x = sx * 6.15;
      addBox(0.6, 0.22, 0.6, lanternStone, x, 0.11, z);
      addBox(0.22, 0.82, 0.22, lanternStone, x, 0.63, z);
      addBox(0.44, 0.38, 0.44, lanternGlow, x, 1.24, z);
      addBox(0.66, 0.14, 0.66, lanternStone, x, 1.5, z);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), lanternStone);
      knob.position.set(x, 1.62, z);
      group.add(knob);
      addCollider(x - 0.34, x + 0.34, z - 0.34, z + 0.34);
    }
  }

  /* ---------------- lantern strings across the lane ---------------- */
  const poleMat = std(0x3a2622, 0.85);
  const stringMat = new THREE.LineBasicMaterial({ color: 0x2a1c22 });
  const festivalMat = std(0xffd9a0, 0.55, 0, 0xffb257, 2.3);
  const stringZ = [54, 42, 14, 2, -10, -22, -34];
  for (const z of stringZ) {
    for (const sx of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.7, 8), poleMat);
      pole.position.set(sx * 6.25, 2.35, z);
      group.add(pole);
      addCollider(sx * 6.25 - 0.18, sx * 6.25 + 0.18, z - 0.18, z + 0.18);
    }
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      pts.push(new THREE.Vector3(-6.25 + 12.5 * t, 4.55 - Math.sin(Math.PI * t) * 0.62, z));
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), stringMat);
    group.add(line);
    for (let i = 1; i < 9; i++) {
      const t = i / 9;
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), festivalMat);
      lamp.scale.set(1, 1.3, 1);
      lamp.position.set(-6.25 + 12.5 * t, 4.42 - Math.sin(Math.PI * t) * 0.62, z);
      group.add(lamp);
    }
  }

  /* ---------------- south entrance gate ---------------- */
  const gateZ = 64;
  for (const sx of [-1, 1]) {
    addBox(0.5, 5.2, 0.5, darkWood, sx * 5.0, 2.6, gateZ);
    addBox(0.8, 0.3, 0.8, stoneMat, sx * 5.0, 0.15, gateZ);
    addCollider(sx * 5.0 - 0.32, sx * 5.0 + 0.32, gateZ - 0.32, gateZ + 0.32);
    const gateLamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), std(0xffd9a0, 0.6, 0, 0xffb257, 2.2));
    gateLamp.position.set(sx * 5.0, 3.9, gateZ + 0.42);
    gateLamp.scale.set(1, 1.3, 1);
    group.add(gateLamp);
  }
  addBox(11.6, 0.42, 0.6, darkWood, 0, 5.1, gateZ);
  addBox(12.4, 0.2, 0.86, roofMat, 0, 5.42, gateZ);
  const gateSign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.66), new THREE.MeshStandardMaterial({ map: signTexture("桜地区", "#2a1b2e", "#ffd9a8"), roughness: 0.7, side: THREE.DoubleSide }));
  gateSign.position.set(0, 4.55, gateZ - 0.32);
  gateSign.rotation.y = Math.PI;
  group.add(gateSign);

  /* ---------------- shards (sakura petals) ---------------- */
  const shardMat = new THREE.MeshStandardMaterial({ color: 0xffd1e3, emissive: 0xff5f9e, emissiveIntensity: 1.9, roughness: 0.25, metalness: 0.2 });
  const shardGeo = new THREE.OctahedronGeometry(0.36, 0);
  const markerMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xff8fb8, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });
  const shardSpots: [number, number, number][] = [
    [-5.2, 44, 1.25],
    [5.6, 16, 1.25],
    [0, STREAM_Z, 1.45],
    [-5.8, -14, 1.25],
    [5.3, -32.8, 1.25],
    [0, -50.4, 1.35],
  ];
  shardSpots.forEach(([x, z, y], i) => {
    const s: Shard = { id: i, x, y, z };
    shards.push(s);
    const mesh = new THREE.Mesh(shardGeo, shardMat);
    mesh.scale.set(0.95, 1.5, 0.95);
    mesh.position.set(x, y, z);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff9cc4, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.setScalar(2.4);
    mesh.add(halo);
    const marker = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), markerMat);
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(x, 0.05, z);
    group.add(marker);
    group.add(mesh);
    shardMeshes.push(mesh);
    const phase = i * 1.31;
    animated.push((t) => {
      mesh.rotation.y = t * 1.4 + phase;
      mesh.rotation.x = Math.sin(t * 0.9 + phase) * 0.3;
      mesh.position.y = y + Math.sin(t * 2 + phase) * 0.14;
      marker.rotation.z = t * 0.5;
    });
  });

  /* ---------------- places of interest ---------------- */
  pois.push(
    { id: "dango", title: "Hanami Dango Stall", subtitle: "花見団子 · sweet skewers", kind: "dango", x: -4.7, z: 10, color: "#fda4af", radius: 2.8 },
    { id: "tea", title: "Sakura Tea House", subtitle: "お茶屋 · matcha & wagashi", kind: "tea", x: 4.9, z: -6, color: "#86efac", radius: 2.8 },
    { id: "bridge", title: "Vermilion Bridge", subtitle: "太鼓橋 · koi stream", kind: "bridge", x: 0, z: STREAM_Z, color: "#fb7185", radius: 2.5 },
    { id: "gallery", title: "Yukata Gallery", subtitle: "着物 · change avatar", kind: "gallery", x: -5.2, z: -24, color: "#c4b5fd", radius: 2.8 },
    { id: "rickshaw", title: "Rickshaw Stand", subtitle: "人力車 · fast travel", kind: "rickshaw", x: 4.9, z: -40, color: "#fbbf24", radius: 2.8 },
    { id: "fortune", title: "Omikuji Shrine", subtitle: "おみくじ · draw a fortune", kind: "fortune", x: 0, z: -46.9, color: "#f9a8d4", radius: 3.2 },
    { id: "tea-enter", title: "Sakura Tea House", subtitle: "Step inside the tea room", kind: "enter", interior: "sakura-tea", x: 4.9, z: -9.6, color: "#86efac", radius: 1.8 },
    { id: "gallery-enter", title: "Yukata Gallery", subtitle: "Step inside the fabric shop", kind: "enter", interior: "sakura-gallery", x: -5.2, z: -27.8, color: "#c4b5fd", radius: 1.8 },
  );

  /* ---------------- fireflies ---------------- */
  const flyCount = 70;
  const flyGeo = new THREE.BufferGeometry();
  const flyPos = new Float32Array(flyCount * 3);
  for (let i = 0; i < flyCount; i++) {
    const nearStream = i < 34;
    flyPos[i * 3] = (rand() - 0.5) * (nearStream ? 22 : 18);
    flyPos[i * 3 + 1] = 0.5 + rand() * 2.1;
    flyPos[i * 3 + 2] = nearStream ? STREAM_Z - 3 + rand() * 6.5 : -53 + rand() * 13;
  }
  flyGeo.setAttribute("position", new THREE.BufferAttribute(flyPos, 3));
  const flyMat = new THREE.PointsMaterial({ color: 0xffe6a8, size: 0.24, map: glowTex, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
  const flies = new THREE.Points(flyGeo, flyMat);
  group.add(flies);
  animated.push((t) => {
    flies.position.y = Math.sin(t * 0.6) * 0.25;
    flies.position.x = Math.sin(t * 0.23) * 0.6;
    flyMat.opacity = 0.62 + Math.sin(t * 2.4) * 0.2;
  });

  /* ---------------- falling petals ---------------- */
  const PETAL_MAX = 2400;
  const petalGeo = new THREE.BufferGeometry();
  const petalPos = new Float32Array(PETAL_MAX * 3);
  const petalData: { x: number; y: number; z: number; vy: number; phase: number; drift: number }[] = [];
  for (let i = 0; i < PETAL_MAX; i++) {
    petalData.push({
      x: (rand() - 0.5) * 44,
      y: rand() * 16 + 0.5,
      z: (rand() - 0.5) * 70,
      vy: 0.55 + rand() * 0.75,
      phase: rand() * 6.28,
      drift: 0.35 + rand() * 0.5,
    });
  }
  const writePetal = (i: number) => {
    const p = petalData[i];
    petalPos[i * 3] = p.x;
    petalPos[i * 3 + 1] = p.y;
    petalPos[i * 3 + 2] = p.z;
  };
  for (let i = 0; i < PETAL_MAX; i++) writePetal(i);
  petalGeo.setAttribute("position", new THREE.BufferAttribute(petalPos, 3));
  const petalMat = new THREE.PointsMaterial({ color: 0xffc2da, size: 0.3, map: petalTexture(), transparent: true, opacity: 0.92, depthWrite: false, sizeAttenuation: true, alphaTest: 0.02 });
  const petals = new THREE.Points(petalGeo, petalMat);
  petals.frustumCulled = false;
  group.add(petals);
  let petalCount = 1300;
  petalGeo.setDrawRange(0, petalCount);
  animated.push((t, dt) => {
    const cam = lastCam;
    for (let i = 0; i < petalCount; i++) {
      const p = petalData[i];
      p.y -= p.vy * dt;
      p.x += (Math.sin(t * 1.1 + p.phase) * p.drift + 0.22) * dt;
      p.z += Math.cos(t * 0.7 + p.phase) * 0.28 * dt;
      if (p.y < 0.08) {
        p.y = 11 + Math.random() * 6;
        p.x = cam.x + (Math.random() - 0.5) * 36;
        p.z = cam.z + (Math.random() - 0.5) * 46;
      }
      writePetal(i);
    }
    if (Math.abs(petals.position.z - cam.z) > 18) {
      const shift = cam.z - petals.position.z;
      petals.position.z = cam.z;
      for (let i = 0; i < petalCount; i++) petalData[i].z += shift;
    }
    petals.position.x = 0;
    (petalGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  });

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
      // Quality presets give rain counts; petals are lighter, so scale them down.
      petalCount = Math.max(0, Math.min(PETAL_MAX, Math.floor(count * 0.48)));
      petalGeo.setDrawRange(0, petalCount);
      petals.visible = petalCount > 0;
    },
    update(t, dt, cameraPos) {
      lastCam.copy(cameraPos);
      sky.position.set(cameraPos.x, 0, cameraPos.z);
      for (const fn of animated) fn(t, dt);
    },
    dispose() {
      scene.remove(group);
      group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh || (obj as THREE.Points).isPoints || (obj as THREE.Sprite).isSprite || (obj as THREE.Line).isLine) {
          mesh.geometry?.dispose();
          const mat = mesh.material as THREE.Material | THREE.Material[];
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat?.dispose();
        }
      });
      glowTex.dispose();
      skyMat.map?.dispose();
      skyMat.dispose();
      grassMat.map?.dispose();
      paverMat.map?.dispose();
      terraceMat.map?.dispose();
      waterTex.dispose();
      petalGeo.dispose();
      petalMat.map?.dispose();
      petalMat.dispose();
      scene.remove(hemi, sun, sun.target, ...warmLights);
    },
  };
  return handle;
}
