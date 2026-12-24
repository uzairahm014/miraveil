import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { drawPhotoTiled, photoImage, pbrMaterial, pbrParams, type PbrName } from "@/lib/pbr-textures";
import type { Quality, ZoneId } from "./types";

export type Collider = { minX: number; maxX: number; minZ: number; maxZ: number; tag?: string };

export type Interactable = {
  id: string;
  kind: "door" | "locker" | "cat" | "vending" | "sofa" | "counter";
  zone: ZoneId;
  x: number;
  z: number;
  label: string;
  targetZone?: ZoneId;
  returnTo?: { x: number; z: number; yaw: number };
};

export type World = {
  root: THREE.Group;
  colliders: Record<ZoneId, Collider[]>;
  interactables: Interactable[];
  sky: THREE.Mesh;
  stars: THREE.Points;
  moon: THREE.Mesh;
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  streetLights: THREE.PointLight[];
  neonMaterials: THREE.MeshBasicMaterial[];
  windowMaterials: THREE.MeshStandardMaterial[];
  reflector: THREE.Mesh | null;
  nightFactor: number;
  setTime: (minutes: number, raining: boolean) => void;
  setQuality: (quality: Quality) => void;
  update: (time: number) => void;
  dispose: () => void;
};

const seed = (() => {
  let s = 9417;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
})();

const disposables: { texture?: THREE.Texture; geometry?: THREE.BufferGeometry; material?: THREE.Material }[] = [];
const track = <T extends THREE.Texture>(texture: T): T => {
  disposables.push({ texture });
  return texture;
};

function windowTexture(variant: number): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const palettes = [
    ["#ffe0a8", "#ffcf7a", "#cfe6ff"],
    ["#b7dcff", "#f2e2c4", "#ffd0e6"],
    ["#ffd0b0", "#ffe9c2", "#b9e2ff"],
  ];
  const palette = palettes[variant % palettes.length];
  const wallName: PbrName = variant % 3 === 0 ? "plaster" : variant % 3 === 1 ? "brick" : "concrete";
  let seq = 1;
  const rand = () => {
    seq = (seq * 1664525 + 1013904223) >>> 0;
    return seq / 4294967296;
  };
  const paint = (photo: HTMLImageElement | null) => {
    seq = ((variant + 1) * 2654435761) >>> 0;
    ctx.clearRect(0, 0, W, H);
    if (photo) {
      // Real CC0 wall photo behind the windows, graded for the night street.
      drawPhotoTiled(ctx, photo, W, H, 128, 128);
      const grade = ctx.createLinearGradient(0, 0, 0, H);
      grade.addColorStop(0, "rgba(9, 11, 24, 0.32)");
      grade.addColorStop(1, "rgba(5, 6, 14, 0.48)");
      ctx.fillStyle = grade;
      ctx.fillRect(0, 0, W, H);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#1b1f30");
      g.addColorStop(1, "#0b0d17");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    const cols = 3;
    const rows = 5;
    const marginX = 18;
    const marginY = 12;
    const slab = 7;
    const cellW = (W - marginX * 2) / cols;
    const cellH = (H - marginY * 2) / rows;
    for (let row = 0; row < rows; row += 1) {
      const y0 = marginY + row * cellH;
      // floor slab between storeys
      ctx.fillStyle = "rgba(8, 9, 16, 0.5)";
      ctx.fillRect(0, y0 + cellH - slab * 0.5, W, slab);
      ctx.fillStyle = "rgba(190, 200, 255, 0.08)";
      ctx.fillRect(0, y0 + cellH - slab * 0.5, W, 1.5);
      for (let col = 0; col < cols; col += 1) {
        const x0 = marginX + col * cellW + cellW * 0.14;
        const winW = cellW * 0.72;
        const winH = cellH * 0.58;
        const wy = y0 + cellH * 0.16;
        // recessed frame and sill
        ctx.fillStyle = "rgba(6, 7, 13, 0.92)";
        ctx.fillRect(x0 - 3, wy - 3, winW + 6, winH + 6);
        ctx.fillStyle = "rgba(200, 206, 230, 0.26)";
        ctx.fillRect(x0 - 5, wy + winH + 3, winW + 10, 3);
        const lit = rand() < 0.52;
        if (lit) {
          const pick = palette[Math.floor(rand() * palette.length)];
          const g = ctx.createLinearGradient(x0, wy, x0, wy + winH);
          g.addColorStop(0, pick);
          g.addColorStop(1, "rgba(30, 26, 40, 0.85)");
          ctx.fillStyle = g;
          ctx.globalAlpha = 0.86 + rand() * 0.14;
          ctx.fillRect(x0, wy, winW, winH);
          ctx.globalAlpha = 1;
          // blinds and a furniture silhouette give each lit room depth
          if (rand() > 0.45) {
            ctx.fillStyle = "rgba(12, 10, 20, 0.34)";
            const blind = winH * (0.18 + rand() * 0.3);
            ctx.fillRect(x0, wy, winW, blind);
            ctx.fillStyle = "rgba(255,255,255,0.07)";
            for (let b = 0; b < blind; b += 5) ctx.fillRect(x0, wy + b, winW, 1);
          }
          if (rand() > 0.6) {
            ctx.fillStyle = "rgba(10, 9, 18, 0.5)";
            const fw = winW * (0.2 + rand() * 0.2);
            ctx.fillRect(x0 + rand() * (winW - fw), wy + winH * 0.55, fw, winH * 0.45);
          }
        } else {
          const g = ctx.createLinearGradient(x0, wy, x0 + winW, wy + winH);
          g.addColorStop(0, "rgba(44, 58, 96, 0.92)");
          g.addColorStop(0.5, "rgba(12, 16, 32, 0.94)");
          g.addColorStop(1, "rgba(52, 36, 84, 0.88)");
          ctx.fillStyle = g;
          ctx.fillRect(x0, wy, winW, winH);
          ctx.strokeStyle = "rgba(150, 170, 230, 0.2)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x0 + 3, wy + winH - 4);
          ctx.lineTo(x0 + winW - 3, wy + 4);
          ctx.stroke();
        }
        // mullions: one vertical, one horizontal
        ctx.fillStyle = "rgba(8, 9, 16, 0.85)";
        ctx.fillRect(x0 + winW / 2 - 1.5, wy, 3, winH);
        ctx.fillRect(x0, wy + winH * 0.42 - 1.5, winW, 3);
        // a small balcony rail on some windows
        if (rand() > 0.72) {
          ctx.strokeStyle = "rgba(10, 12, 20, 0.8)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x0 - 6, wy + winH * 0.72, winW + 12, winH * 0.34);
        }
      }
    }
    // roof parapet and bottom shadow
    ctx.fillStyle = "rgba(4, 5, 10, 0.85)";
    ctx.fillRect(0, 0, W, 8);
    ctx.fillRect(0, H - 10, W, 10);
    ctx.fillStyle = "rgba(170, 180, 255, 0.12)";
    ctx.fillRect(0, 8, W, 2);
  };
  paint(null);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  photoImage(wallName, (img) => {
    paint(img);
    texture.needsUpdate = true;
  });
  return track(texture);
}

function signTexture(text: string, colour: string, options: { vertical?: boolean; small?: boolean } = {}): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  const vertical = options.vertical;
  canvas.width = vertical ? 256 : 1024;
  canvas.height = vertical ? 1024 : 256;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.shadowColor = colour;
  ctx.shadowBlur = 34;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 6;
  ctx.fillStyle = "rgba(5,6,12,0.9)";
  const pad = 26;
  ctx.fillRect(pad, pad, canvas.width - pad * 2, canvas.height - pad * 2);
  ctx.strokeRect(pad + 6, pad + 6, canvas.width - pad * 2 - 12, canvas.height - pad * 2 - 12);
  ctx.fillStyle = "#f8f8ff";
  ctx.shadowBlur = 26;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (vertical) {
    const letters = text.split("");
    ctx.font = "bold 120px Segoe UI, sans-serif";
    const step = (canvas.height - 120) / letters.length;
    letters.forEach((letter, index) => {
      ctx.fillStyle = index % 3 === 2 ? colour : "#ffffff";
      ctx.fillText(letter, canvas.width / 2, 100 + step * index + step / 2);
    });
  } else {
    ctx.font = `bold ${options.small ? 92 : 116}px Segoe UI, sans-serif`;
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 4);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return track(texture);
}

function chalkTexture(lines: string[], ink = "#cfe8ff"): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#141a1c";
  ctx.fillRect(0, 0, 512, 320);
  ctx.strokeStyle = "rgba(255,255,255,0.09)";
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, 480, 288);
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.font = "bold 54px Segoe UI, sans-serif";
  lines.forEach((line, index) => {
    ctx.font = `${index === 0 ? "bold 58px" : "28px"} Segoe UI, sans-serif`;
    ctx.fillText(line, 256, 100 + index * 62);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return track(texture);
}

export function buildWorld(): World {
  const root = new THREE.Group();
  root.name = "nightfall-world";
  const colliders: Record<ZoneId, Collider[]> = { street: [], cafe: [], lobby: [], konbini: [] };
  const interactables: Interactable[] = [];
  const neonMaterials: THREE.MeshBasicMaterial[] = [];
  const windowMaterials: THREE.MeshStandardMaterial[] = [];
  const streetLights: THREE.PointLight[] = [];

  const windowTextures = [windowTexture(0), windowTexture(1), windowTexture(2)];

  function addBox(
    zone: ZoneId,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    material: THREE.Material | THREE.Material[],
    options: { y?: number; collider?: boolean; cast?: boolean; receive?: boolean; rotationY?: number; tag?: string } = {},
  ) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, options.y ?? h / 2, z);
    if (options.rotationY) mesh.rotation.y = options.rotationY;
    mesh.castShadow = options.cast ?? false;
    mesh.receiveShadow = options.receive ?? false;
    root.add(mesh);
    if (options.collider) {
      colliders[zone].push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, tag: options.tag });
    }
    return mesh;
  }

  function addCollider(zone: ZoneId, minX: number, maxX: number, minZ: number, maxZ: number) {
    colliders[zone].push({ minX, maxX, minZ, maxZ });
  }

  function addPlane(
    zone: ZoneId,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    material: THREE.Material,
    rotationY = 0,
  ) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotationY;
    root.add(mesh);
    void zone;
    return mesh;
  }

  function neonSign(
    zone: ZoneId,
    text: string,
    colour: string,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    rotationY = 0,
    vertical = false,
  ) {
    const texture = signTexture(text, colour, { vertical });
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      toneMapped: false,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    neonMaterials.push(material);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotationY;
    root.add(mesh);
    void zone;
    return mesh;
  }

  function building(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    variant: number,
    options: { sign?: string; signColour?: string; ground?: "shop" | "office" | "none"; face?: 1 | -1 } = {},
  ) {
    const texture = windowTextures[variant % windowTextures.length].clone();
    texture.needsUpdate = true;
    texture.repeat.set(Math.max(1, Math.round(w / 4.2)), Math.max(2, Math.round(h / 6)));
    track(texture);
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      emissiveMap: texture,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.62,
      color: new THREE.Color(variant % 2 === 0 ? 0xd4d9ea : 0xc4cade),
      roughness: 0.72,
      metalness: 0.18,
    });
    windowMaterials.push(material);
    const mesh = addBox("street", x, z, w, d, h, material, { collider: true, cast: true, receive: true, tag: "building" });
    mesh.name = `building-${x}-${z}`;

    addBox("street", x, z, w + 0.8, d + 0.8, 0.35, new THREE.MeshStandardMaterial({ color: 0x0a0d14, roughness: 0.9 }), {
      y: h + 0.15,
    });
    addBox("street", x + w * 0.18, z - d * 0.15, 2.4, 2.4, 1.4, new THREE.MeshStandardMaterial({ color: 0x1b202b, metalness: 0.5, roughness: 0.5 }), {
      y: h + 1.05,
    });
    addBox("street", x - w * 0.26, z + d * 0.2, 1.5, 1.5, 0.8, new THREE.MeshStandardMaterial({ color: 0x121722, metalness: 0.4, roughness: 0.6 }), {
      y: h + 0.75,
    });

    const face = options.face ?? (x < 0 ? 1 : -1);
    const facadeX = x + (w / 2) * face;
    const streetSide = x < 0 ? 1 : -1;

    if (options.ground === "shop") {
      const shopWidth = w * 0.72;
      addBox("street", x, z + d * 0.28, shopWidth, 0.25, 3.1, new THREE.MeshStandardMaterial({ color: 0x0b0d14, roughness: 0.3, metalness: 0.7 }), {
        y: 1.55,
        rotationY: Math.PI / 2,
      });
      const glass = new THREE.MeshBasicMaterial({
        color: 0x2a4050,
        transparent: true,
        opacity: 0.32,
        toneMapped: false,
      });
      addPlane("street", facadeX + streetSide * 0.08, 1.7, z, shopWidth, 2.3, glass, streetSide > 0 ? Math.PI / 2 : -Math.PI / 2);
      const glow = new THREE.MeshBasicMaterial({ color: 0xffc98a, transparent: true, opacity: 0.2, toneMapped: false });
      addPlane("street", facadeX + streetSide * 0.06, 1.7, z, shopWidth * 0.9, 1.8, glow, streetSide > 0 ? Math.PI / 2 : -Math.PI / 2);
    }

    if (options.sign) {
      neonSign(
        "street",
        options.sign,
        options.signColour ?? "#8b5cf6",
        facadeX + streetSide * 0.15,
        Math.min(h - 2.5, 7.5),
        z + (d * 0.22),
        4.4,
        1.1,
        streetSide > 0 ? Math.PI / 2 : -Math.PI / 2,
      );
    }

    return mesh;
  }

  // ---------- sky, stars, moon ----------
  const skyMaterial = new THREE.ShaderMaterial({
    uniforms: {
      topColor: { value: new THREE.Color(0x04060f) },
      bottomColor: { value: new THREE.Color(0x171a2c) },
      offset: { value: 12 },
      exponent: { value: 0.75 },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      uniform float offset;
      uniform float exponent;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y;
        gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });

  const sky = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 18), skyMaterial);
  sky.name = "sky";
  root.add(sky);

  const starGeometry = new THREE.BufferGeometry();
  const starPositions = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) {
    const theta = seed() * Math.PI * 2;
    const phi = Math.acos(seed() * 0.85 + 0.05);
    const radius = 240;
    starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * radius;
    starPositions[i * 3 + 1] = Math.cos(phi) * radius;
    starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * radius;
  }
  starGeometry.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
  const starMaterial = new THREE.PointsMaterial({
    color: 0xdbe6ff,
    size: 0.9,
    transparent: true,
    opacity: 0.9,
    sizeAttenuation: true,
    fog: false,
    depthWrite: false,
  });
  const stars = new THREE.Points(starGeometry, starMaterial);
  root.add(stars);

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(7, 24, 18),
    new THREE.MeshBasicMaterial({ color: 0xf3f1e4, fog: false, toneMapped: false }),
  );
  moon.position.set(-90, 95, -120);
  root.add(moon);

  // ---------- lights ----------
  const hemi = new THREE.HemisphereLight(0x8899ff, 0x0d0f18, 0.62);
  root.add(hemi);

  const sun = new THREE.DirectionalLight(0x9fb8ff, 0.3);
  sun.position.set(-20, 40, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -42;
  sun.shadow.camera.right = 42;
  sun.shadow.camera.top = 42;
  sun.shadow.camera.bottom = -42;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 140;
  sun.shadow.bias = -0.0007;
  root.add(sun);
  root.add(sun.target);

  // ---------- streets ----------
  const asphalt = pbrMaterial("asphalt", 4, 28, { color: 0x8d93a6, roughness: 1, metalness: 0.05 });
  asphalt.emissiveMap = asphalt.map;
  asphalt.emissive = new THREE.Color(0x232a3d);
  asphalt.emissiveIntensity = 0.8;
  asphalt.needsUpdate = true;
  addBox("street", 0, 0, 14, 96, 0.05, asphalt, { y: -0.07, receive: true });
  const farGround = pbrMaterial("concrete", 30, 36, { color: 0x7e849a, roughness: 1 });
  farGround.emissiveMap = farGround.map;
  farGround.emissive = new THREE.Color(0x1c2233);
  farGround.emissiveIntensity = 0.8;
  farGround.needsUpdate = true;
  addBox("street", 0, 0, 100, 120, 0.02, farGround, {
    y: -0.04,
    receive: true,
  });

  const sidewalkMat = pbrMaterial("concrete", 2, 44, { color: 0xe6eaf6, roughness: 0.9, metalness: 0.08 });
  sidewalkMat.emissiveMap = sidewalkMat.map;
  sidewalkMat.emissive = new THREE.Color(0x2a3044);
  sidewalkMat.emissiveIntensity = 0.7;
  sidewalkMat.needsUpdate = true;
  addBox("street", -9, 0, 4.2, 96, 0.16, sidewalkMat, { y: 0.08, receive: true });
  addBox("street", 9, 0, 4.2, 96, 0.16, sidewalkMat, { y: 0.08, receive: true });
  addBox("street", -9, 0, 4.2, 0.3, 0.35, new THREE.MeshStandardMaterial({ color: 0x2a2d38, roughness: 0.6 }), { y: 0.17, rotationY: 0 });
  addBox("street", 9, 0, 4.2, 0.3, 0.35, new THREE.MeshStandardMaterial({ color: 0x2a2d38, roughness: 0.6 }), { y: 0.17 });

  const reflector = new Reflector(new THREE.PlaneGeometry(13.8, 94), {
    clipBias: 0.002,
    textureWidth: 640,
    textureHeight: 640,
    color: 0x0c1018,
  });
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = 0.012;
  reflector.name = "wet-road-reflection";
  root.add(reflector);

  // Real photo asphalt over the wet reflector: the mirror shows through, so the road
  // reads as rain-slick tarmac with neon reflections instead of a flat mirror.
  // A slight self-lit term from the same photo map keeps the tarmac readable at night.
  const wetAsphalt = pbrMaterial("asphalt", 3, 24, { transparent: true, opacity: 0.56, depthWrite: false, color: 0xdfe3ef });
  wetAsphalt.emissiveMap = wetAsphalt.map;
  wetAsphalt.emissive = new THREE.Color(0xa8b2e0);
  wetAsphalt.emissiveIntensity = 1.25;
  wetAsphalt.needsUpdate = true;
  const wetRoad = new THREE.Mesh(new THREE.PlaneGeometry(13.8, 94), wetAsphalt);
  wetRoad.rotation.x = -Math.PI / 2;
  wetRoad.position.y = 0.02;
  wetRoad.renderOrder = 1;
  wetRoad.receiveShadow = true;
  root.add(wetRoad);

  const laneMat = new THREE.MeshBasicMaterial({ color: 0xc8b078, transparent: true, opacity: 0.34, toneMapped: false });
  for (let z = -42; z <= 42; z += 8) {
    addPlane("street", 0, 0.035, z, 0.16, 3.4, laneMat, 0).rotation.x = -Math.PI / 2;
  }

  const crossMat = new THREE.MeshBasicMaterial({ color: 0xdde6ff, transparent: true, opacity: 0.4, toneMapped: false });
  for (const cz of [-40, 25]) {
    for (let i = -4; i <= 4; i++) {
      const stripe = addPlane("street", i * 1.5, 0.038, cz, 0.7, 3.2, crossMat);
      stripe.rotation.x = -Math.PI / 2;
    }
  }

  // ---------- parked vehicles ----------
  // Rounded, textured street vehicles along the curbs: taxi, cars, a delivery van and a bus.
  const tyreGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 20);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x8d93a3, roughness: 0.3, metalness: 0.9 });
  function addVehicle(x: number, z: number, yaw: number, kind: "taxi" | "car" | "van" | "bus", paintColor: number) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = yaw;
    const bodyMat = new THREE.MeshStandardMaterial({ color: paintColor, roughness: 0.28, metalness: 0.55 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0a1424, roughness: 0.06, metalness: 0.9 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x14161e, roughness: 0.55, metalness: 0.45 });
    const tyreMat = new THREE.MeshStandardMaterial({ color: 0x0a0b10, roughness: 0.95 });
    const add = (mesh: THREE.Mesh, px: number, py: number, pz: number, rz = 0) => {
      mesh.position.set(px, py, pz);
      if (rz) mesh.rotation.z = rz;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };
    const round = (w: number, h: number, d: number, r: number, mat: THREE.Material, px: number, py: number, pz: number) =>
      add(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), mat), px, py, pz);
    const wheels = (halfW: number, halfL: number, r = 0.33) => {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const wheel = add(new THREE.Mesh(tyreGeo, tyreMat), sx * halfW, r, sz * halfL, Math.PI / 2);
          wheel.scale.setScalar(r / 0.33);
          add(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.26, 14), rimMat), sx * halfW, r, sz * halfL, Math.PI / 2);
        }
      }
    };
    const lamps = (frontZ: number, backZ: number, y: number, halfW: number) => {
      for (const sx of [-1, 1]) {
        add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.06), new THREE.MeshBasicMaterial({ color: 0xe8f6ff, toneMapped: false })), sx * halfW, y, frontZ);
        add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.06), new THREE.MeshBasicMaterial({ color: 0xff2f4a, toneMapped: false })), sx * halfW, y, backZ);
      }
    };
    let w = 1.8;
    let len = 4.4;
    if (kind === "van") {
      w = 2.0;
      len = 5.2;
      round(w, 1.62, len, 0.24, bodyMat, 0, 1.06, 0);
      round(w - 0.06, 0.42, 1.1, 0.12, trimMat, 0, 0.42, len / 2 - 0.1);
      round(w - 0.14, 0.56, 0.1, 0.04, glassMat, 0, 1.48, len / 2 - 0.16);
      for (const sx of [-1, 1]) round(0.06, 0.5, 1.0, 0.03, glassMat, sx * (w / 2 - 0.01), 1.48, len / 2 - 1.35);
      round(w - 0.2, 0.2, 0.16, 0.05, trimMat, 0, 0.5, -len / 2 + 0.05);
      wheels(w / 2 - 0.04, len / 2 - 1.05, 0.36);
      lamps(len / 2 + 0.01, -len / 2 - 0.01, 0.82, w / 2 - 0.34);
    } else if (kind === "bus") {
      w = 2.4;
      len = 7.6;
      round(w, 2.2, len, 0.26, bodyMat, 0, 1.36, 0);
      // window band on both sides, front glass, roof units and a cyan route strip
      for (const sx of [-1, 1]) {
        round(0.05, 0.78, len - 1.2, 0.02, glassMat, sx * (w / 2 - 0.005), 1.86, -0.1);
        add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, len - 1.0), new THREE.MeshBasicMaterial({ color: 0x22d3ee, toneMapped: false })), sx * (w / 2 + 0.01), 1.18, 0);
      }
      round(w - 0.3, 0.95, 0.08, 0.03, glassMat, 0, 1.86, len / 2 - 0.03);
      round(w - 0.5, 0.34, 2.6, 0.1, trimMat, 0, 2.58, -0.6);
      round(w + 0.04, 0.24, 0.2, 0.06, trimMat, 0, 0.62, len / 2 + 0.04);
      round(w + 0.04, 0.24, 0.2, 0.06, trimMat, 0, 0.62, -len / 2 - 0.04);
      wheels(w / 2 - 0.02, len / 2 - 1.5, 0.46);
      lamps(len / 2 + 0.02, -len / 2 - 0.02, 0.78, w / 2 - 0.4);
    } else {
      // car / taxi
      round(w, 0.56, len, 0.2, bodyMat, 0, 0.62, 0);
      round(w - 0.16, 0.52, len * 0.5, 0.2, glassMat, 0, 1.14, -0.2);
      round(w - 0.24, 0.1, len * 0.36, 0.08, bodyMat, 0, 1.42, -0.24);
      round(w + 0.02, 0.2, 0.2, 0.06, trimMat, 0, 0.44, len / 2 + 0.03);
      round(w + 0.02, 0.2, 0.2, 0.06, trimMat, 0, 0.44, -len / 2 - 0.03);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.06), new THREE.MeshBasicMaterial({ color: 0xff3b5c, toneMapped: false })), 0, 1.02, -len / 2 - 0.01);
      wheels(w / 2 - 0.02, len / 2 - 0.95);
      lamps(len / 2 + 0.01, -len / 2 - 0.01, 0.72, w / 2 - 0.32);
      if (kind === "taxi") {
        // roof sign and checker stripe make the taxi easy to tell from the other cars
        add(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.17, 0.3), new THREE.MeshBasicMaterial({ color: 0xffd166, toneMapped: false })), 0, 1.56, -0.18);
        for (let i = 0; i < 6; i++) {
          add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.13, 0.2), new THREE.MeshBasicMaterial({ color: i % 2 ? 0x101218 : 0xffd166, toneMapped: false })), (i - 2.5) * 0.2, 0.72, len / 2 + 0.015);
        }
      }
    }
    root.add(group);
    const cos = Math.abs(Math.cos(yaw));
    const sin = Math.abs(Math.sin(yaw));
    const halfX = (w / 2) * cos + (len / 2) * sin;
    const halfZ = (w / 2) * sin + (len / 2) * cos;
    addCollider("street", x - halfX - 0.05, x + halfX + 0.05, z - halfZ - 0.05, z + halfZ + 0.05);
  }
  addVehicle(-5.05, 28.5, 0, "taxi", 0xf2c14e);
  addVehicle(-5.05, -4, 0, "car", 0xb8323f);
  addVehicle(-5.0, -34.5, 0, "bus", 0xe6e9f2);
  addVehicle(5.05, 30, Math.PI, "van", 0x2f6f8f);
  addVehicle(5.05, -24, Math.PI, "car", 0xdfe3ec);
  addVehicle(5.05, 4, Math.PI, "car", 0x2b2f45);

  // ---------- buildings ----------
  building(-18.5, -35, 15, 14, 27, 0, { ground: "office", sign: "AURORA OFFICES", signColour: "#22d3ee" });
  building(-18.5, -18, 15, 14, 19, 1, { ground: "shop", sign: "LUMEN HOMES", signColour: "#8b5cf6" });
  building(-18.5, -1.5, 15, 13, 23, 2, { ground: "office", sign: "VELVET FM 88.3", signColour: "#e879f9" });
  building(-18.5, 13, 15, 12, 12, 0, { ground: "shop", sign: "MIRA CAFÉ", signColour: "#ff9ecb" });
  building(18.5, -35, 15, 15, 31, 1, { ground: "shop", sign: "NOCTURNE NOODLES", signColour: "#fb7185" });
  building(18.5, -18, 15, 13, 21, 2, { ground: "office", sign: "PACHI 7", signColour: "#fbbf24" });
  building(18.5, -1, 15, 12, 20, 0, { ground: "shop", sign: "AKARI MART 24H", signColour: "#a3e635" });
  building(18.5, 16, 15, 13, 16, 1, { ground: "shop", sign: "KITSUNE ARCADE", signColour: "#22d3ee" });

  // station backdrop
  addBox("street", 0, -53, 52, 10, 18, new THREE.MeshStandardMaterial({ color: 0x10141d, roughness: 0.65, metalness: 0.3 }), {
    collider: true,
    cast: true,
    receive: true,
  });
  addBox("street", 0, -47.6, 40, 7, 0.5, new THREE.MeshStandardMaterial({ color: 0x1a1f2a, roughness: 0.6 }), {
    y: 5.6,
    receive: true,
  });
  for (const x of [-18, -8, 8, 18]) {
    addBox("street", x, -44.8, 0.4, 0.4, 5.4, new THREE.MeshStandardMaterial({ color: 0x252a35, metalness: 0.7, roughness: 0.4 }), { y: 2.7 });
  }
  neonSign("street", "STATION 09", "#22d3ee", 0, 6.7, -47.4, 8, 1.5, 0);
  addBox("street", 0, -46.4, 30, 0.3, 0.25, new THREE.MeshBasicMaterial({ color: 0x22d3ee, toneMapped: false }), { y: 5.2 });
  addPlane("street", 0, 2.9, -46.6, 10, 4.2, new THREE.MeshBasicMaterial({ color: 0x0b2430, transparent: true, opacity: 0.5, toneMapped: false }), 0);
  addBox("street", 0, -48.3, 3, 3, 0.1, new THREE.MeshBasicMaterial({ color: 0x0d1119 }), { y: 0.12 });

  // lockers
  for (let i = 0; i < 8; i++) {
    addBox("street", -6 + i * 1.1, -44.3, 0.95, 0.55, 1.9, new THREE.MeshStandardMaterial({ color: 0x2c3a4b, metalness: 0.6, roughness: 0.4 }), {
      y: 1.0,
      cast: true,
    });
    addBox("street", -6 + i * 1.1, -44.02, 0.72, 0.02, 0.04, new THREE.MeshBasicMaterial({ color: 0x9fe8ff, toneMapped: false }), {
      y: 1.55,
    });
  }
  interactables.push({
    id: "locker",
    kind: "locker",
    zone: "street",
    x: 1.6,
    z: -43.9,
    label: "Inspect locker 09",
  });

  // traffic signals
  for (const [x, z, rotation] of [
    [7.4, 24.5, 0],
    [-7.4, -40.5, Math.PI],
  ] as const) {
    addBox("street", x, z, 0.18, 0.18, 5.4, new THREE.MeshStandardMaterial({ color: 0x1d222c, metalness: 0.7, roughness: 0.4 }), { y: 2.7 });
    addBox("street", x, z, 0.6, 0.4, 1.5, new THREE.MeshStandardMaterial({ color: 0x12151c, metalness: 0.5 }), { y: 4.7 });
    for (let i = 0; i < 3; i++) {
      const color = i === 0 ? 0xff4d6d : i === 1 ? 0xfbbf24 : 0x34d399;
      addBox("street", x + Math.sin(rotation) * 0.22, z + Math.cos(rotation) * 0.22, 0.26, 0.26, 0.26, new THREE.MeshBasicMaterial({ color, toneMapped: false }), {
        y: 4.25 + i * 0.42,
      });
    }
  }

  // street lamps
  for (const [x, z] of [
    [-8.4, 18],
    [8.4, 2],
    [-8.4, -20],
    [8.4, -34],
  ] as const) {
    addBox("street", x, z, 0.16, 0.16, 5.2, new THREE.MeshStandardMaterial({ color: 0x202531, metalness: 0.75, roughness: 0.35 }), { y: 2.6 });
    addBox("street", x + (x < 0 ? 1 : -1) * 0.55, z, 1.2, 0.16, 0.16, new THREE.MeshStandardMaterial({ color: 0x202531, metalness: 0.75 }), { y: 5.15 });
    addBox("street", x + (x < 0 ? 1.05 : -1.05), z, 0.55, 0.3, 0.12, new THREE.MeshBasicMaterial({ color: 0xcfefff, toneMapped: false }), { y: 5.02 });
    if (x === -8.4 && z === 18) {
      const lamp = new THREE.PointLight(0xbfe8ff, 10, 16, 2);
      lamp.position.set(x + 1.05, 4.9, z);
      root.add(lamp);
      streetLights.push(lamp);
    }
    if (x === 8.4 && z === -34) {
      const lamp = new THREE.PointLight(0xffc98a, 8, 15, 2);
      lamp.position.set(x - 1.05, 4.9, z);
      root.add(lamp);
      streetLights.push(lamp);
    }
  }

  // neon wash lights
  const signGlowA = new THREE.PointLight(0xff79b6, 9, 15, 2);
  signGlowA.position.set(-10, 5, 13);
  root.add(signGlowA);
  streetLights.push(signGlowA);
  const signGlowB = new THREE.PointLight(0x8b5cf6, 8, 15, 2);
  signGlowB.position.set(0, 4.5, 11);
  root.add(signGlowB);
  streetLights.push(signGlowB);

  // hanging cables and banners
  for (let z = -30; z <= 30; z += 15) {
    const geo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-11, 7.5, z),
        new THREE.Vector3(0, 6.1, z + 1.8),
        new THREE.Vector3(11, 7.4, z),
      ]),
      18,
      0.018,
      4,
      false,
    );
    root.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x11141b })));
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const x = -11 + 22 * t;
      const y = 7.4 - Math.sin(t * Math.PI) * 1.2;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 6, 5),
        new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffd7a1 : 0xa5e9ff, toneMapped: false }),
      );
      bulb.position.set(x, y - 0.12, z + Math.sin(t * Math.PI) * 1.7);
      root.add(bulb);
    }
  }

  // vertical neon
  neonSign("street", "NIGHT", "#8b5cf6", 10.6, 9, 19.2, 2.2, 7.6, -Math.PI / 2, true);
  neonSign("street", "CAFÉ", "#f9a8d4", -10.6, 4.6, 16.8, 2.2, 3.2, Math.PI / 2, true);

  // ---------- plaza, vending, fountain ----------
  addBox("street", 0, 13, 16, 10, 0.28, new THREE.MeshStandardMaterial({ color: 0x1a1d27, roughness: 0.45, metalness: 0.4 }), {
    y: 0.14,
    receive: true,
  });
  addBox("street", 0, 9.6, 5.2, 5.2, 0.5, new THREE.MeshStandardMaterial({ color: 0x20242f, metalness: 0.5, roughness: 0.35 }), {
    y: 0.25,
    collider: true,
  });
  const fountainWater = new THREE.Mesh(
    new THREE.CylinderGeometry(2.3, 2.3, 0.08, 30),
    new THREE.MeshBasicMaterial({ color: 0x5ad6ff, transparent: true, opacity: 0.55, toneMapped: false }),
  );
  fountainWater.position.set(0, 0.56, 9.6);
  root.add(fountainWater);
  addBox("street", 0, 9.6, 0.24, 0.24, 1.4, new THREE.MeshBasicMaterial({ color: 0xbff3ff, toneMapped: false }), { y: 0.7 });

  addBox("street", 8.8, 9, 1.1, 0.8, 2.1, new THREE.MeshStandardMaterial({ color: 0x1b2230, metalness: 0.6, roughness: 0.35 }), {
    y: 1.05,
    collider: true,
  });
  addPlane("street", 8.24, 1.25, 9, 0.85, 1.3, new THREE.MeshBasicMaterial({ color: 0x6de7ff, toneMapped: false, transparent: true, opacity: 0.75 }), -Math.PI / 2);
  neonSign("street", "DRINKS", "#22d3ee", 8.22, 2.2, 9, 0.9, 0.25, -Math.PI / 2);
  interactables.push({ id: "vending", kind: "vending", zone: "street", x: 8.2, z: 9, label: "Buy a vending drink · 4 credits" });

  // benches
  for (const [x, z, rot] of [
    [-4, 12, 0],
    [4, 12, 0],
    [-18, 31, 0],
    [17, 31, 0],
    [0, 33, Math.PI],
  ] as const) {
    addBox("street", x, z, 2.7, 0.72, 0.12, new THREE.MeshStandardMaterial({ color: 0x3a2f2a, roughness: 0.7 }), { y: 0.55, rotationY: rot, cast: true });
    addBox("street", x, z, 2.7, 0.18, 0.55, new THREE.MeshStandardMaterial({ color: 0x2a2520, roughness: 0.8 }), {
      y: 0.92,
      rotationY: rot,
      cast: true,
    });
    for (const side of [-1, 1]) {
      addBox("street", x + Math.cos(rot) * side * 1.0, z - Math.sin(rot) * side * 1.0, 0.12, 0.5, 0.55, new THREE.MeshStandardMaterial({ color: 0x191b22, metalness: 0.6 }), {
        y: 0.28,
        rotationY: rot,
      });
    }
  }

  // ramen cart
  addBox("street", 13, 4, 2.4, 1.3, 1.1, new THREE.MeshStandardMaterial({ color: 0x4b2a20, roughness: 0.6 }), { y: 0.65, collider: true, cast: true });
  addBox("street", 13, 4, 2.8, 1.7, 0.12, new THREE.MeshStandardMaterial({ color: 0x7c3b2a, roughness: 0.8 }), { y: 2.5 });
  for (const x of [12, 14]) {
    addBox("street", x, 4, 0.08, 0.08, 2.4, new THREE.MeshStandardMaterial({ color: 0x2b1d18 }), { y: 1.2 });
  }
  neonSign("street", "RAMEN", "#fb7185", 13, 2.2, 4, 1.8, 0.45, 0);
  for (const [x, z] of [
    [12.2, 5.4],
    [13.8, 5.4],
  ] as const) {
    addBox("street", x, z, 0.5, 0.5, 0.65, new THREE.MeshStandardMaterial({ color: 0x2d2020 }), { y: 0.32 });
  }

  // bicycles
  for (const [x, z, rot] of [
    [-7.4, 20, 0],
    [7.2, -8, 0.3],
  ] as const) {
    for (const dz of [-0.42, 0.42]) {
      const wheel = new THREE.Mesh(
        new THREE.TorusGeometry(0.34, 0.035, 6, 20),
        new THREE.MeshStandardMaterial({ color: 0x11151c, metalness: 0.6 }),
      );
      wheel.position.set(x, 0.42, z + dz);
      wheel.rotation.y = rot;
      root.add(wheel);
    }
    addBox("street", x, z, 0.06, 0.9, 0.06, new THREE.MeshStandardMaterial({ color: 0x8b5cf6, metalness: 0.7 }), { y: 0.68, rotationY: rot });
  }

  // trees and planters
  function tree(x: number, z: number, scale = 1) {
    addBox("street", x, z, 0.34 * scale, 0.34 * scale, 2.6 * scale, new THREE.MeshStandardMaterial({ color: 0x2a211c, roughness: 0.9 }), { y: 1.3 * scale, cast: true });
    for (let i = 0; i < 3; i++) {
      const foliage = new THREE.Mesh(
        new THREE.IcosahedronGeometry((1.35 - i * 0.22) * scale, 1),
        new THREE.MeshStandardMaterial({ color: i % 2 ? 0x1d3a32 : 0x24463a, roughness: 0.9, flatShading: true }),
      );
      foliage.position.set(x + (i - 1) * 0.35 * scale, (2.8 + i * 0.55) * scale, z + (i % 2 ? 0.25 : -0.25) * scale);
      foliage.castShadow = true;
      root.add(foliage);
    }
  }
  tree(-7.8, 30.5);
  tree(-13.5, 36);
  tree(8.2, 33);
  tree(14.5, 40);
  tree(-5, 41);
  tree(20, 33);

  for (const [x, z] of [
    [-7.8, 21.5],
    [7.8, 15],
    [-7.8, -12],
    [7.8, -25],
  ] as const) {
    addBox("street", x, z, 1.2, 1.2, 0.5, new THREE.MeshStandardMaterial({ color: 0x23262f, roughness: 0.8 }), { y: 0.25, collider: true });
    const shrub = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), new THREE.MeshStandardMaterial({ color: 0x204437, flatShading: true }));
    shrub.position.set(x, 0.85, z);
    root.add(shrub);
  }

  // park ground + mural
  addBox("street", 0, 37, 46, 18, 0.16, new THREE.MeshStandardMaterial({ color: 0x0f1a18, roughness: 0.9 }), { y: 0.1, receive: true });
  addPlane(
    "street",
    -22.9,
    2.6,
    37,
    12,
    4.6,
    new THREE.MeshBasicMaterial({ map: chalkTexture(["KISETSU", "the city keeps", "its windows lit"], "#9fe8c8"), toneMapped: false }),
    Math.PI / 2,
  );

  // alley cat corner
  addBox("street", -10.6, 6.3, 1.2, 0.8, 0.35, new THREE.MeshStandardMaterial({ color: 0x3b2c24, roughness: 0.9 }), { y: 0.17 });
  addBox("street", -10.9, 7.4, 0.55, 0.55, 0.55, new THREE.MeshStandardMaterial({ color: 0x2a2d35 }), { y: 0.28 });
  addBox("street", -10.6, 5.3, 0.75, 0.6, 0.22, new THREE.MeshStandardMaterial({ color: 0x5e3a4a, roughness: 0.95 }), { y: 0.11 });
  interactables.push({ id: "cat", kind: "cat", zone: "street", x: -10.2, z: 6.1, label: "Say hello to Nori" });

  // ---------- doors ----------
  interactables.push({
    id: "door-cafe",
    kind: "door",
    zone: "street",
    x: -10.35,
    z: 13,
    label: "Enter Mira Café",
    targetZone: "cafe",
  });
  interactables.push({
    id: "door-lobby",
    kind: "door",
    zone: "street",
    x: -10.35,
    z: -18,
    label: "Enter Lumen Apartments",
    targetZone: "lobby",
  });
  interactables.push({
    id: "door-konbini",
    kind: "door",
    zone: "street",
    x: 10.35,
    z: -1,
    label: "Enter Akari Mart",
    targetZone: "konbini",
  });

  // door frames
  for (const [x, z] of [
    [-10.85, 13],
    [-10.85, -18],
    [10.85, -1],
  ] as const) {
    addBox("street", x, z, 0.24, 2.2, 2.7, new THREE.MeshStandardMaterial({ color: 0x1a1d27, metalness: 0.5, roughness: 0.4 }), { y: 1.35 });
    addBox("street", x + (x < 0 ? 0.14 : -0.14), z, 0.04, 1.4, 0.9, new THREE.MeshBasicMaterial({ color: 0xffd9a1, transparent: true, opacity: 0.35, toneMapped: false }), { y: 1.4 });
  }

  // ---------- interiors ----------
  function roomBase(baseX: number, width: number, depth: number, floorColor: number, wallColor: number, ceilingColor: number, zone: ZoneId) {
    // Real photo floors and walls: cafe gets warm timber, the lobby and mart get stone tile.
    const floorPbr = zone === "cafe" ? pbrParams("wood", Math.round(width / 2.6), Math.round(depth / 2.6)) : pbrParams("tile", Math.round(width / 2.2), Math.round(depth / 2.2));
    const wallPbr = pbrParams("plaster", Math.round(width / 2.8), 2);
    addBox(
      zone,
      baseX,
      0,
      width,
      depth,
      0.12,
      new THREE.MeshStandardMaterial({ color: floorPbr.map ? 0xffffff : floorColor, roughness: 0.5, metalness: 0.12, ...floorPbr }),
      { y: 0.06, receive: true },
    );
    const wallMat = new THREE.MeshStandardMaterial({ color: wallPbr.map ? 0xe8e4dd : wallColor, roughness: 0.9, ...wallPbr });
    addBox(zone, baseX, -depth / 2, width, 0.25, 3.4, wallMat, { y: 1.7, receive: true });
    addBox(zone, baseX, depth / 2, width, 0.25, 3.4, wallMat, { y: 1.7 });
    addBox(zone, baseX - width / 2, 0, 0.25, depth, 3.4, wallMat, { y: 1.7 });
    addBox(zone, baseX + width / 2, 0, 0.25, depth, 3.4, wallMat, { y: 1.7 });
    addBox(zone, baseX, 0, width, depth, 0.2, new THREE.MeshStandardMaterial({ color: ceilingColor, roughness: 0.9 }), { y: 3.35 });
  }

  function exitDoor(zone: ZoneId, x: number, z: number, targetZone: ZoneId, label: string, returnTo: { x: number; z: number; yaw: number }) {
    addBox(zone, x, z, 1.4, 0.18, 2.4, new THREE.MeshStandardMaterial({ color: 0x1c202b, metalness: 0.5, roughness: 0.4 }), { y: 1.2 });
    interactables.push({ id: `exit-${zone}`, kind: "door", zone, x, z: z - 0.35, label, targetZone, returnTo });
  }

  // Café
  roomBase(140, 18, 13, 0x3a2a24, 0x241b1a, 0x14100f, "cafe");
  addBox("cafe", 140, -2.5, 6.4, 1.0, 1.05, new THREE.MeshStandardMaterial({ color: 0x2b1d18, roughness: 0.55 }), {
    y: 0.55,
    collider: true,
    cast: true,
  });
  addBox("cafe", 140, -2.5, 6.6, 1.1, 0.08, new THREE.MeshStandardMaterial({ color: 0x6e4a34, roughness: 0.3, metalness: 0.2 }), { y: 1.1 });
  addBox("cafe", 137.6, -2.5, 1.0, 0.7, 0.55, new THREE.MeshStandardMaterial({ color: 0x9ba3b0, metalness: 0.9, roughness: 0.2 }), { y: 1.4, cast: true });
  addBox("cafe", 138.6, -2.5, 0.45, 0.45, 0.35, new THREE.MeshStandardMaterial({ color: 0x22242c, metalness: 0.5 }), { y: 1.3 });
  for (let i = 0; i < 4; i++) {
    addBox("cafe", 141.4 + i * 0.32, -2.5, 0.14, 0.14, 0.16, new THREE.MeshStandardMaterial({ color: 0xe7e3da }), { y: 1.22 });
  }
  addBox("cafe", 140, -6.4, 8, 0.35, 2.2, new THREE.MeshStandardMaterial({ color: 0x352722, roughness: 0.8 }), { y: 1.1 });
  for (let i = 0; i < 12; i++) {
    addBox(
      "cafe",
      137 + (i % 6) * 1.1,
      -6.15,
      0.34,
      0.3,
      0.34,
      new THREE.MeshStandardMaterial({ color: [0xd8b17a, 0xa87c58, 0xe2d4b8, 0x6e8f7d][i % 4], roughness: 0.7 }),
      { y: 1.6 + Math.floor(i / 6) * 0.45 },
    );
  }
  for (const [x, z] of [
    [135, 0.8],
    [145, 0.8],
    [144.4, -3.6],
  ] as const) {
    addBox("cafe", x, z, 1.5, 1.5, 0.12, new THREE.MeshStandardMaterial({ color: 0x5a3d2c, roughness: 0.5 }), { y: 0.85, cast: true });
    addBox("cafe", x, z, 0.14, 0.14, 0.8, new THREE.MeshStandardMaterial({ color: 0x2a1c16 }), { y: 0.44 });
    for (const side of [-1, 1]) {
      addBox("cafe", x + side * 1.1, z, 0.45, 0.45, 0.55, new THREE.MeshStandardMaterial({ color: 0x32241e }), { y: 0.32 });
    }
    addCollider("cafe", x - 0.8, x + 0.8, z - 0.8, z + 0.8);
  }
  addPlane(
    "cafe",
    140,
    1.9,
    6.32,
    6,
    0.8,
    new THREE.MeshBasicMaterial({ map: chalkTexture(["MIRA CAFÉ", "open late · coffee · rain"], "#ffd6a8"), toneMapped: false }),
    0,
  );
  const cafeLight = new THREE.PointLight(0xffbd82, 22, 16, 2);
  cafeLight.position.set(140, 2.9, 0);
  root.add(cafeLight);
  for (let i = 0; i < 3; i++) {
    addBox("cafe", 136 + i * 4, 2.3, 0.04, 0.04, 1.0, new THREE.MeshStandardMaterial({ color: 0x1a1a1a }), { y: 2.85 });
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.3, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffcf9a, side: THREE.DoubleSide, toneMapped: false }),
    );
    shade.position.set(136 + i * 4, 2.45, 0);
    root.add(shade);
  }
  addBox("cafe", 146.5, 3.9, 1.2, 1.0, 0.5, new THREE.MeshStandardMaterial({ color: 0x2a3a2e, roughness: 0.9 }), { y: 0.25 });
  for (let i = 0; i < 4; i++) {
    const leaf = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0x2e5b42, roughness: 0.9 }),
    );
    leaf.position.set(146.5 + (i - 1.5) * 0.22, 0.65 + (i % 2) * 0.18, 3.9 + (i % 2 ? 0.2 : -0.2));
    root.add(leaf);
  }
  interactables.push({ id: "cafe-counter", kind: "counter", zone: "cafe", x: 140, z: -1.7, label: "Order a coffee · 6 credits" });
  exitDoor("cafe", 140, 6.35, "street", "Exit to Kisetsu Ward", { x: -10.2, z: 15.4, yaw: Math.PI });

  // Lobby
  roomBase(180, 16, 11, 0x212329, 0x171a21, 0x101216, "lobby");
  addBox("lobby", 180, -5.3, 7, 0.9, 2.1, new THREE.MeshStandardMaterial({ color: 0x2d3a34, roughness: 0.8 }), { y: 1.05 });
  addBox("lobby", 180, -4.2, 3.6, 1.5, 0.45, new THREE.MeshStandardMaterial({ color: 0x2a2d35, roughness: 0.7 }), { y: 0.23, collider: true });
  addBox("lobby", 180, -4.2, 3.2, 1.15, 0.35, new THREE.MeshStandardMaterial({ color: 0x233c37, roughness: 0.85 }), { y: 0.58 });
  addBox("lobby", 174, -5.8, 3.2, 0.5, 2.6, new THREE.MeshStandardMaterial({ color: 0x242832, metalness: 0.5 }), { y: 1.3 });
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      addBox("lobby", 172.9 + col * 0.5, -5.53, 0.36, 0.04, 0.3, new THREE.MeshStandardMaterial({ color: 0x414854, metalness: 0.4 }), {
        y: 0.9 + row * 0.42,
      });
    }
  }
  addBox("lobby", 186.4, -5.7, 2.0, 0.3, 2.8, new THREE.MeshStandardMaterial({ color: 0x333944, metalness: 0.85, roughness: 0.25 }), { y: 1.4 });
  addBox("lobby", 186.4, -5.53, 0.04, 0.04, 2.4, new THREE.MeshBasicMaterial({ color: 0x9fe8ff, toneMapped: false }), { y: 1.4 });
  addBox("lobby", 180, 2.4, 2.4, 1.0, 0.4, new THREE.MeshStandardMaterial({ color: 0x25282f, roughness: 0.4 }), { y: 0.6, collider: true });
  addBox("lobby", 180, 2.4, 0.2, 0.2, 0.8, new THREE.MeshStandardMaterial({ color: 0x3a3e48 }), { y: 0.9 });
  const lobbyLight = new THREE.PointLight(0xa9c6ff, 17, 16, 2);
  lobbyLight.position.set(180, 2.8, 0);
  root.add(lobbyLight);
  addBox("lobby", 177.4, 5.3, 1.3, 1.3, 1.0, new THREE.MeshStandardMaterial({ color: 0x2b3b31, roughness: 0.9 }), { y: 0.5 });
  interactables.push({ id: "lobby-sofa", kind: "sofa", zone: "lobby", x: 180, z: -3.2, label: "Rest until morning" });
  exitDoor("lobby", 180, 5.25, "street", "Exit to Kisetsu Ward", { x: -10.2, z: -16.2, yaw: Math.PI });

  // Konbini
  roomBase(220, 17, 11, 0x2a2c30, 0x272a2f, 0x1b1d21, "konbini");
  for (let i = 0; i < 3; i++) {
    addBox("konbini", 219, 2.2, 5.5, 0.3, 1.9, new THREE.MeshStandardMaterial({ color: 0xb9bcc2, roughness: 0.5 }), {
      y: 0.95,
      collider: true,
    });
    for (let shelf = 0; shelf < 4; shelf++) {
      addBox("konbini", 219, 2.2, 5.2, 0.34, 0.04, new THREE.MeshStandardMaterial({ color: 0x8f939c }), { y: 0.35 + shelf * 0.45 });
      for (let item = 0; item < 12; item++) {
        addBox(
          "konbini",
          216.7 + item * 0.4,
          2.2 + (shelf % 2 === 0 ? -0.03 : 0.03),
          0.22,
          0.24,
          0.24,
          new THREE.MeshStandardMaterial({ color: [0xe86a6a, 0xffd166, 0x6ac7e8, 0x9b8cf0, 0x8ddf8d][(item + shelf) % 5], roughness: 0.7 }),
          { y: 0.25 + shelf * 0.45 },
        );
      }
    }
    void i;
  }
  addBox("konbini", 220, -5.3, 9, 0.5, 2.6, new THREE.MeshStandardMaterial({ color: 0x1c2733, metalness: 0.4 }), { y: 1.3 });
  for (let i = 0; i < 5; i++) {
    addPlane(
      "konbini",
      216.8 + i * 1.6,
      1.4,
      -5.0,
      1.45,
      2.1,
      new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.35, toneMapped: false }),
      0,
    );
  }
  addBox("konbini", 220, -3.1, 4.6, 1.0, 1.0, new THREE.MeshStandardMaterial({ color: 0x353b44, roughness: 0.4 }), {
    y: 0.5,
    collider: true,
  });
  addBox("konbini", 219, -3.1, 0.6, 0.4, 0.35, new THREE.MeshStandardMaterial({ color: 0x1b1e24, metalness: 0.5 }), { y: 1.18 });
  for (let i = 0; i < 4; i++) {
    addBox("konbini", 214 + i * 4, 3.1, 2.6, 0.12, 0.06, new THREE.MeshBasicMaterial({ color: 0xeaf6ff, toneMapped: false }), { y: 3.2 });
  }
  const konbiniLight = new THREE.PointLight(0xdff4ff, 24, 16, 2);
  konbiniLight.position.set(220, 2.9, 0);
  root.add(konbiniLight);
  neonSign("konbini", "AKARI MART", "#a3e635", 220, 2.7, 5.32, 5, 0.7, Math.PI);
  exitDoor("konbini", 220, 5.25, "street", "Exit to Kisetsu Ward", { x: 10.2, z: 1, yaw: 0 });

  // ---------- contact shadows ----------
  function blob(x: number, z: number, size: number) {
    const material = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false });
    const mesh = addPlane("street", x, 0.17, z, size, size, material);
    mesh.rotation.x = -Math.PI / 2;
  }
  blob(0, 9.6, 7);
  for (const [x, z] of [
    [-9, 13],
    [-9, -18],
    [9, -1],
  ] as const) {
    blob(x, z, 3.2);
  }

  // ---------- time of day ----------
  const skyKeys = [
    { h: 0, top: 0x03040c, bottom: 0x0c1020, hemi: 0x5a6bff, hemiI: 0.62, sun: 0x7f96d8, sunI: 0.3 },
    { h: 5, top: 0x050713, bottom: 0x18223a, hemi: 0x6b7bd8, hemiI: 0.68, sun: 0x8aa4e8, sunI: 0.34 },
    { h: 6.5, top: 0x2b2447, bottom: 0xf08a5d, hemi: 0xffa57a, hemiI: 0.72, sun: 0xffb27a, sunI: 1.2 },
    { h: 9, top: 0x4c8dd9, bottom: 0xcde7ff, hemi: 0xcfe8ff, hemiI: 1.25, sun: 0xfff3da, sunI: 2.1 },
    { h: 14, top: 0x3c7bd4, bottom: 0xbfe1ff, hemi: 0xcfe8ff, hemiI: 1.4, sun: 0xfff6e5, sunI: 2.4 },
    { h: 17.5, top: 0x3b3766, bottom: 0xff9d6e, hemi: 0xffb083, hemiI: 0.95, sun: 0xffc28b, sunI: 1.5 },
    { h: 19.5, top: 0x150f2b, bottom: 0xb64b6b, hemi: 0x9b7bff, hemiI: 0.55, sun: 0xff9a8a, sunI: 0.45 },
    { h: 22, top: 0x04050e, bottom: 0x11172a, hemi: 0x6e7bff, hemiI: 0.68, sun: 0x879bd9, sunI: 0.34 },
    { h: 24, top: 0x03040c, bottom: 0x0c1020, hemi: 0x5a6bff, hemiI: 0.62, sun: 0x7f96d8, sunI: 0.3 },
  ];

  function sampleKeys(hour: number) {
    for (let i = 0; i < skyKeys.length - 1; i++) {
      const a = skyKeys[i];
      const b = skyKeys[i + 1];
      if (hour >= a.h && hour <= b.h) {
        const t = (hour - a.h) / (b.h - a.h || 1);
        return {
          top: new THREE.Color(a.top).lerp(new THREE.Color(b.top), t),
          bottom: new THREE.Color(a.bottom).lerp(new THREE.Color(b.bottom), t),
          hemi: new THREE.Color(a.hemi).lerp(new THREE.Color(b.hemi), t),
          hemiI: a.hemiI + (b.hemiI - a.hemiI) * t,
          sun: new THREE.Color(a.sun).lerp(new THREE.Color(b.sun), t),
          sunI: a.sunI + (b.sunI - a.sunI) * t,
        };
      }
    }
    return {
      top: new THREE.Color(0x03040c),
      bottom: new THREE.Color(0x0c1020),
      hemi: new THREE.Color(0x5a6bff),
      hemiI: 0.62,
      sun: new THREE.Color(0x7f96d8),
      sunI: 0.3,
    };
  }

  let nightFactor = 1;
  const setTime = (minutes: number, raining: boolean) => {
    const hour = ((minutes / 60) % 24 + 24) % 24;
    const key = sampleKeys(hour);
    (skyMaterial.uniforms.topColor.value as THREE.Color).copy(key.top);
    (skyMaterial.uniforms.bottomColor.value as THREE.Color).copy(key.bottom);
    hemi.color.copy(key.hemi);
    hemi.intensity = key.hemiI * (raining ? 0.8 : 1);
    sun.color.copy(key.sun);
    sun.intensity = key.sunI * (raining ? 0.55 : 1);

    const angle = (hour / 24) * Math.PI * 2;
    const radius = 70;
    sun.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius + 18, Math.sin(angle * 0.7) * 45);
    sun.target.position.set(0, 0, 0);
    moon.position.set(Math.cos(angle + Math.PI) * 150, Math.sin(angle + Math.PI) * 120, -110);
    moon.visible = hour < 6.4 || hour > 18.8;

    nightFactor = Math.max(0, Math.min(1, (hour < 6 ? 1 : hour < 8 ? (8 - hour) / 2 : hour > 20 ? 1 : hour > 17 ? (hour - 17) / 3 : 0)));
    if (raining) nightFactor = Math.max(nightFactor, 0.55);

    (starMaterial.opacity as number) = nightFactor * 0.9;
    starMaterial.needsUpdate = true;
    stars.rotation.y = (minutes / 1440) * Math.PI * 0.4;
    sky.rotation.y = (minutes / 1440) * Math.PI * 0.1;

    for (const light of streetLights) light.intensity = (3 + nightFactor * 9) * (raining ? 0.85 : 1);
    for (const material of neonMaterials) material.opacity = 0.78 + nightFactor * 0.22;
    // Calmer window glow at night: 1.08 at full night (was 1.47) with a higher bloom threshold in the engine.
    for (const material of windowMaterials) material.emissiveIntensity = 0.2 + nightFactor * 0.88;

    const fog = (root.parent as THREE.Scene | null)?.fog as THREE.FogExp2 | undefined;
    if (fog) {
      fog.color.copy(key.bottom).multiplyScalar(raining ? 0.35 : 0.5);
      fog.density = raining ? 0.018 : 0.011;
    }
  };

  const setQuality = (quality: Quality) => {
    if (reflector) {
      const reflective = quality !== "low";
      reflector.visible = reflective;
    }
    sun.castShadow = quality !== "low";
    sun.shadow.mapSize.set(quality === "high" ? 2048 : 1024, quality === "high" ? 2048 : 1024);
  };

  function update(time: number) {
    fountainWater.position.y = 0.56 + Math.sin(time * 1.5) * 0.012;
    for (let i = 0; i < neonMaterials.length; i++) {
      if (i % 4 === 0) {
        const flicker = Math.sin(time * 23 + i * 4.7) > 0.985 ? 0.5 : 1;
        neonMaterials[i].opacity = Math.min(1, neonMaterials[i].opacity) * flicker;
      }
    }
  }

  function dispose() {
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh || (object as THREE.Points).isPoints) {
        mesh.geometry?.dispose();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material?.dispose();
      }
    });
    for (const item of disposables) {
      item.texture?.dispose();
      item.geometry?.dispose();
      item.material?.dispose();
    }
    (reflector as unknown as { dispose?: () => void } | null)?.dispose?.();
  }

  return {
    root,
    colliders,
    interactables,
    sky,
    stars,
    moon,
    hemi,
    sun,
    streetLights,
    neonMaterials,
    windowMaterials,
    reflector,
    nightFactor,
    setTime,
    setQuality,
    update,
    dispose,
  };
}
