import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  billboardTexture,
  facadeTexture,
  glowTexture,
  makeAnimatedScreen,
  neonSignTexture,
  pavementTexture,
  roadTextures,
  shopfrontTexture,
  softBlobTexture,
  trainTexture,
  vendingTexture,
  type FacadeStyle,
  type ShopStyle,
} from "./textures";

export type PoiKind = "ramen" | "arcade" | "station" | "viewpoint" | "vending" | "gallery";

export type Poi = {
  id: string;
  title: string;
  subtitle: string;
  kind: PoiKind;
  x: number;
  z: number;
  color: string;
  radius: number;
};

export type Shard = { id: number; x: number; y: number; z: number };

export type Collider = { minX: number; maxX: number; minZ: number; maxZ: number };

export type CityHandle = {
  colliders: Collider[];
  pois: Poi[];
  shards: Shard[];
  shardMeshes: THREE.Mesh[];
  setShardCollected(id: number, collected: boolean): void;
  setRainCount(count: number): void;
  update(t: number, dt: number, cameraPos: THREE.Vector3): void;
  dispose(): void;
};

export const STREET_HALF = 78;
export const CORRIDOR_X = 11.4;

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const NEON = {
  pink: "#ff4fd8",
  cyan: "#2ee6ff",
  violet: "#a78bfa",
  amber: "#ffb347",
  red: "#ff4d5e",
  green: "#4ade80",
  blue: "#4f7cff",
};

const SIGN_TEXT: { text: string; colour: keyof typeof NEON_COLOURS; vertical: boolean; sub?: string }[] = [
  { text: "ラーメン", colour: "amber", vertical: true },
  { text: "カラオケ", colour: "pink", vertical: true },
  { text: "ネオン", colour: "cyan", vertical: true, sub: "NEON" },
  { text: "珈琲", colour: "amber", vertical: true },
  { text: "ゲーム", colour: "violet", vertical: true },
  { text: "夜市", colour: "red", vertical: true },
  { text: "未来書店", colour: "cyan", vertical: true },
  { text: "HOTEL", colour: "pink", vertical: true, sub: "ホテル" },
  { text: "BAR", colour: "violet", vertical: true },
  { text: "24H", colour: "green", vertical: true },
  { text: "CYBER TEA", colour: "cyan", vertical: false },
  { text: "NOODLE BAR", colour: "amber", vertical: false },
  { text: "STARLIGHT", colour: "pink", vertical: false },
  { text: "HOLO MART", colour: "violet", vertical: false },
  { text: "OPEN", colour: "red", vertical: false },
  { text: "MIRAVEIL", colour: "cyan", vertical: false },
];

const NEON_COLOURS = { pink: 1, cyan: 1, violet: 1, amber: 1, red: 1, green: 1 } as const;

function glowPlane(colour: string, w: number, h: number, opacity: number, tex: THREE.Texture): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    color: new THREE.Color(colour),
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.rotation.x = -Math.PI / 2;
  return m;
}

export function buildCity(scene: THREE.Scene, opts: { shadows: boolean }): CityHandle {
  const group = new THREE.Group();
  group.name = "neon-downtown-city";
  scene.add(group);
  const colliders: Collider[] = [];
  const rand = rng(20261223);
  const glowTex = glowTexture("#ffffff");
  const blobTex = softBlobTexture();
  const animated: ((t: number, dt: number) => void)[] = [];

  /* ---------------- lighting ---------------- */
  const hemi = new THREE.HemisphereLight(0x8f9bff, 0x1a0b2e, 0.88);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xb9c4ff, 1.28);
  moon.position.set(-18, 42, 22);
  moon.target.position.set(0, 0, -10);
  if (opts.shadows) {
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    moon.shadow.camera.near = 5;
    moon.shadow.camera.far = 140;
    moon.shadow.camera.left = -40;
    moon.shadow.camera.right = 40;
    moon.shadow.camera.top = 60;
    moon.shadow.camera.bottom = -60;
    moon.shadow.bias = -0.0006;
  }
  scene.add(moon, moon.target);
  const rimPink = new THREE.PointLight(0xff4fd8, 44, 46, 2);
  rimPink.position.set(-9, 8, 8);
  const rimCyan = new THREE.PointLight(0x2ee6ff, 44, 46, 2);
  rimCyan.position.set(9, 9, -14);
  const rimAmber = new THREE.PointLight(0xffb347, 32, 32, 2);
  rimAmber.position.set(8, 4, 22);
  scene.add(rimPink, rimCyan, rimAmber);

  /* ---------------- sky ---------------- */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vPos; uniform float uTime;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec3 d = normalize(vPos);
        float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 top = vec3(0.012, 0.008, 0.05);
        vec3 mid = vec3(0.11, 0.045, 0.27);
        vec3 low = vec3(0.42, 0.07, 0.36);
        vec3 col = mix(mix(low, mid, smoothstep(0.42, 0.54, h)), top, smoothstep(0.54, 0.9, h));
        // soft drifting cloud bands
        float cloud = sin(d.x * 7.0 + uTime * 0.03) * sin(d.z * 6.0 - uTime * 0.02 + d.x * 2.0);
        col += vec3(0.16, 0.08, 0.26) * smoothstep(0.1, 0.9, cloud) * smoothstep(0.48, 0.62, h) * (1.0 - smoothstep(0.62, 0.82, h));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), skyMat);
  group.add(sky);

  // stars + moon
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(0.25 + rand() * 0.7);
    const r = 380;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0xcfd6ff, size: 1.9, sizeAttenuation: false, map: glowTex, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  group.add(stars);
  const moonSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture("rgba(220,228,255,0.95)"), color: 0xdfe6ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
  );
  moonSprite.position.set(-70, 120, -250);
  moonSprite.scale.set(90, 90, 1);
  group.add(moonSprite);

  /* ---------------- ground ---------------- */
  const road = roadTextures();
  road.map.repeat.set(1, 5);
  road.roughnessMap.repeat.set(1, 5);
  const roadMat = new THREE.MeshStandardMaterial({
    map: road.map,
    roughnessMap: road.roughnessMap,
    roughness: 0.42,
    metalness: 0.72,
    envMapIntensity: 1.6,
    color: 0xbfc4de,
  });
  const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(14, STREET_HALF * 2 + 16), roadMat);
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.receiveShadow = opts.shadows;
  group.add(roadMesh);

  const pave = pavementTexture();
  const paveMat = new THREE.MeshStandardMaterial({
    map: pave.map,
    roughnessMap: pave.roughnessMap,
    roughness: 0.5,
    metalness: 0.55,
    envMapIntensity: 1.1,
    color: 0xc7c9dd,
  });
  const walkW = 4.6;
  for (const side of [-1, 1]) {
    const tex = pave.map.clone();
    tex.needsUpdate = true;
    tex.repeat.set(2, 26);
    const texR = pave.roughnessMap.clone();
    texR.needsUpdate = true;
    texR.repeat.set(2, 26);
    const mat = paveMat.clone();
    mat.map = tex;
    mat.roughnessMap = texR;
    const walk = new THREE.Mesh(new THREE.BoxGeometry(walkW, 0.26, STREET_HALF * 2 + 16), mat);
    walk.position.set(side * (7 + walkW / 2), 0.13, 0);
    walk.receiveShadow = opts.shadows;
    group.add(walk);
    // curb light strip
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.05, STREET_HALF * 2 + 10),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0x2ee6ff : 0xff4fd8 }),
    );
    curb.position.set(side * 7.02, 0.27, 0);
    group.add(curb);
  }
  // crosswalks
  for (const cz of [-28, 18]) {
    for (let i = 0; i < 9; i++) {
      const stripe = new THREE.Mesh(
        new THREE.PlaneGeometry(0.55, 4.6),
        new THREE.MeshStandardMaterial({ color: 0xe6e9ff, roughness: 0.6, metalness: 0.2, transparent: true, opacity: 0.72 }),
      );
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(-6 + i * 1.5, 0.02, cz);
      group.add(stripe);
    }
  }

  /* ---------------- buildings ---------------- */
  const facadeCache: Record<string, THREE.CanvasTexture> = {};
  const facadeFor = (style: FacadeStyle, seed: number) => {
    const key = `${style}:${seed % 4}`;
    if (!facadeCache[key]) facadeCache[key] = facadeTexture(style, seed);
    return facadeCache[key];
  };
  const shopCache: Record<string, THREE.CanvasTexture[]> = {};
  const shopFor = (style: ShopStyle, seed: number) => {
    if (!shopCache[style]) shopCache[style] = [0, 1, 2].map((i) => shopfrontTexture(style, seed + i * 17));
    return shopCache[style][seed % 3];
  };
  const signCache = new Map<string, THREE.CanvasTexture>();
  const signFor = (index: number) => {
    const def = SIGN_TEXT[index % SIGN_TEXT.length];
    const key = `${index % SIGN_TEXT.length}`;
    if (!signCache.has(key)) {
      signCache.set(key, neonSignTexture(def.text, def.colour, { vertical: def.vertical, sub: def.sub }));
    }
    return signCache.get(key) as THREE.CanvasTexture;
  };
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x070810, roughness: 0.9, metalness: 0.2 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x0b0c16, roughness: 0.55, metalness: 0.7 });
  // Neon emitters run slightly above 1.0 so bloom picks them up without washing out the street.
  const lensMat = (color: string | number, intensity = 1) =>
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity * 0.68) });

  const shopStyles: ShopStyle[] = ["ramen", "arcade", "konbini", "cafe"];
  const facadeStyles: FacadeStyle[] = ["tower", "office", "hotel", "tower", "office", "industrial"];
  let signCursor = 0;
  let shopCursor = 0;

  type BuildingSpec = { z: number; w: number; h: number; depth: number; style: FacadeStyle };
  const buildingSpecs: { side: number; spec: BuildingSpec }[] = [];
  for (const side of [-1, 1]) {
    let z = -STREET_HALF - 4;
    while (z < STREET_HALF + 4) {
      const w = 8 + rand() * 4.5;
      const depth = 11 + rand() * 4;
      const landmark = rand() > 0.82;
      const h = landmark ? 42 + rand() * 24 : 15 + rand() * 28;
      const style = facadeStyles[Math.floor(rand() * facadeStyles.length)];
      buildingSpecs.push({ side, spec: { z: z + w / 2, w: w - 0.35, h, depth, style } });
      z += w;
    }
  }

  const billboardTexCache = [billboardTexture(0), billboardTexture(1), billboardTexture(2)];
  const animatedScreen = makeAnimatedScreen();
  animated.push((t) => animatedScreen.draw(t));

  buildingSpecs.forEach(({ side, spec }, index) => {
    const b = new THREE.Group();
    b.position.set(side * (12.2 + spec.depth / 2), 0, spec.z);
    const tex = facadeFor(spec.style, index * 7 + 3);
    const mkMat = (rx: number, ry: number) => {
      const t = tex.clone();
      t.needsUpdate = true;
      t.repeat.set(rx, ry);
      return new THREE.MeshStandardMaterial({
        map: t,
        emissiveMap: t,
        emissive: new THREE.Color(0xbfc6ff),
        emissiveIntensity: 0.62,
        roughness: 0.62,
        metalness: 0.35,
        envMapIntensity: 0.8,
        color: 0x9aa0c2,
      });
    };
    const matX = mkMat(spec.w / 6.2, spec.h / 13.5);
    const matZ = mkMat(spec.depth / 6.2, spec.h / 13.5);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(spec.depth, spec.h, spec.w), [matX, matX, roofMat, roofMat, matZ, matZ]);
    mesh.position.y = spec.h / 2;
    if (opts.shadows) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    b.add(mesh);

    const frontX = -side * (spec.depth / 2); // street-facing face of this group
    const faceRot = side === 1 ? -Math.PI / 2 : Math.PI / 2;

    // storefront
    const shopStyle = shopStyles[shopCursor++ % shopStyles.length];
    const shopTex = shopFor(shopStyle, index * 5 + 1);
    const shopW = Math.min(spec.w * 0.84, 8.4);
    const shop = new THREE.Mesh(
      new THREE.PlaneGeometry(shopW, 3.1),
      new THREE.MeshBasicMaterial({ map: shopTex, color: new THREE.Color(1.0, 1.0, 1.0) }),
    );
    shop.position.set(frontX - side * 0.06, 1.9, 0);
    shop.rotation.y = faceRot;
    b.add(shop);
    // awning
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, shopW + 0.5), frameMat);
    awning.position.set(frontX - side * 0.55, 3.62, 0);
    if (opts.shadows) awning.castShadow = true;
    b.add(awning);
    const awningTrim = new THREE.Mesh(
      new THREE.BoxGeometry(1.17, 0.045, shopW + 0.52),
      lensMat(NEON[shopCursor % 2 === 0 ? "pink" : "cyan"], 1.6),
    );
    awningTrim.position.set(frontX - side * 0.55, 3.53, 0);
    b.add(awningTrim);
    // shop light spill on the pavement
    const spill = glowPlane(shopCursor % 2 === 0 ? NEON.amber : NEON.cyan, 6.5, 5, 0.3, glowTex);
    spill.position.set(frontX - side * 1.6, 0.29, 0);
    b.add(spill);

    // horizontal sign above the shop
    if (rand() > 0.28) {
      const def = SIGN_TEXT[signCursor++ % SIGN_TEXT.length];
      const tex = neonSignTexture(def.text, def.colour, { sub: def.sub, w: 512, h: 144 });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.05), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.12, 1.12, 1.12) }));
      sign.position.set(frontX - side * 0.12, 4.55, (rand() - 0.5) * (spec.w - 4.6));
      sign.rotation.y = faceRot;
      b.add(sign);
      const backing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.2, 3.95), frameMat);
      backing.position.copy(sign.position);
      backing.position.x += side * 0.08;
      b.add(backing);
    }

    // protruding vertical blade signs
    if (spec.h > 18 && rand() > 0.25) {
      const count = spec.h > 34 ? 2 : 1;
      for (let k = 0; k < count; k++) {
        const t = neonSignTexture(
          SIGN_TEXT[signCursor % SIGN_TEXT.length].text,
          SIGN_TEXT[signCursor % SIGN_TEXT.length].colour,
          { vertical: true, sub: SIGN_TEXT[signCursor % SIGN_TEXT.length].sub },
        );
        signCursor++;
        const sh = 4.4 + rand() * 2.2;
        const sw = 1.02;
        const sy = 6.2 + k * 5.2 + rand() * 3;
        const sz = (k === 0 ? -1 : 1) * (spec.w * 0.3);
        const sMat = new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.15, 1.15, 1.15) });
        const board = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), sMat);
        board.position.set(frontX - side * 0.75, sy, sz);
        b.add(board);
        const boardBack = board.clone();
        boardBack.rotation.y = Math.PI;
        boardBack.position.z = sz - 0.05;
        b.add(boardBack);
        const brace = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.12, 0.12), frameMat);
        brace.position.set(frontX - side * 0.52, sy + sh / 2 + 0.06, sz);
        b.add(brace);
        const brace2 = brace.clone();
        brace2.position.y = sy - sh / 2 - 0.06;
        b.add(brace2);
      }
    }

    // rooftop clutter and billboards
    const roofY = spec.h;
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(spec.depth + 0.3, 0.55, spec.w + 0.3), roofMat);
    parapet.position.y = roofY + 0.27;
    b.add(parapet);
    if (rand() > 0.4) {
      const block = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 4.2), roofMat);
      block.position.set(0.4, roofY + 1.1, (rand() - 0.5) * (spec.w * 0.4));
      b.add(block);
    }
    if (rand() > 0.35) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 2.4, 12), frameMat);
      tank.position.set(-side * 1.0, roofY + 1.2, (rand() - 0.5) * (spec.w * 0.45));
      b.add(tank);
    }
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 6.5, 6), frameMat);
    antenna.position.set(1.5, roofY + 3.2, -spec.w * 0.28);
    b.add(antenna);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), lensMat(NEON.red, 3));
    beacon.position.set(1.5, roofY + 6.5, -spec.w * 0.28);
    b.add(beacon);
    const phase = rand() * 6;
    animated.push((t) => {
      const blink = Math.sin(t * 2.2 + phase) > 0.55 ? 1 : 0.15;
      (beacon.material as THREE.MeshBasicMaterial).color.setRGB(3 * blink, 0.25 * blink, 0.35 * blink);
    });

    const putBillboard = (w: number, h: number, y: number, variant: number) => {
      const tex = billboardTexCache[variant % billboardTexCache.length];
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.06, 1.06, 1.06) }));
      screen.position.set(frontX - side * 0.35, y, 0);
      screen.rotation.y = faceRot;
      b.add(screen);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.35, h + 0.5, w + 0.5), frameMat);
      frame.position.set(frontX + side * 0.05, y, 0);
      b.add(frame);
      // spot glow
      const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(NEON.violet), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
      g.position.set(frontX - side * 1.4, y - 0.4, 0);
      g.scale.set(w * 1.6, h * 2.0, 1);
      b.add(g);
    };
    if (spec.style === "tower" && spec.h > 22 && rand() > 0.35) {
      putBillboard(Math.min(spec.w * 0.86, 9), 4.4, spec.h - 1.8, index);
    } else if (spec.h > 16 && rand() > 0.62) {
      putBillboard(Math.min(spec.w * 0.7, 6), 3.0, Math.min(spec.h - 2.4, 11 + rand() * 6), index + 1);
    }
    if (index === 9) {
      // big animated screen on one landmark building
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(10.5, 5.25),
        new THREE.MeshBasicMaterial({ map: animatedScreen.texture, color: new THREE.Color(1.06, 1.06, 1.06) }),
      );
      screen.position.set(frontX - side * 0.4, Math.min(spec.h - 4, 20), 0);
      screen.rotation.y = faceRot;
      b.add(screen);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5.8, 11.0), frameMat);
      frame.position.set(frontX + side * 0.02, screen.position.y, 0);
      b.add(frame);
    }
    group.add(b);
  });

  // solid boundary walls behind the buildings so nothing shows through gaps
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 40, STREET_HALF * 2 + 20), new THREE.MeshBasicMaterial({ color: 0x05040d }));
    wall.position.set(side * 28.5, 20, 0);
    group.add(wall);
  }

  /* ---------------- skyline ring ---------------- */
  const skylineCount = 42;
  for (let i = 0; i < skylineCount; i++) {
    const a = (i / skylineCount) * Math.PI * 2;
    if (Math.abs(Math.sin(a)) < 0.34) continue; // keep the street corridor clear
    const r = 92 + rand() * 74;
    const h = 26 + rand() * 78;
    const w = 10 + rand() * 16;
    const tex = facadeFor(facadeStyles[i % facadeStyles.length], i * 3);
    const t = tex.clone();
    t.needsUpdate = true;
    t.repeat.set(w / 9, h / 16);
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, w * 0.8),
      new THREE.MeshStandardMaterial({
        map: t,
        emissiveMap: t,
        emissive: new THREE.Color(0x7f8cff),
        emissiveIntensity: 0.55,
        roughness: 1,
        color: 0x232746,
      }),
    );
    m.position.set(Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r);
    m.rotation.y = rand() * Math.PI;
    group.add(m);
  }

  /* ---------------- street ends: gates ---------------- */
  for (const end of [-1, 1]) {
    const z = end * (STREET_HALF + 2);
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(52, 46, 3),
      new THREE.MeshStandardMaterial({ color: 0x0a0a1a, roughness: 0.8, metalness: 0.3 }),
    );
    wall.position.set(0, 23, z + end * 6);
    group.add(wall);
    const gateTex = neonSignTexture("NEON DOWNTOWN", "cyan", { sub: "ネオン・ダウンタウン", w: 1024, h: 200 });
    const gate = new THREE.Mesh(new THREE.PlaneGeometry(15, 2.9), new THREE.MeshBasicMaterial({ map: gateTex, color: new THREE.Color(1.12, 1.12, 1.12), side: THREE.DoubleSide }));
    gate.position.set(0, 7.4, z);
    if (end > 0) gate.rotation.y = Math.PI;
    group.add(gate);
    for (const px of [-7.6, 7.6]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 9, 1.5), frameMat);
      pillar.position.set(px, 4.5, z);
      group.add(pillar);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 8.4, 0.12), lensMat(NEON.pink, 2.2));
      strip.position.set(px - Math.sign(px) * 0.78, 4.4, z + (end > 0 ? -0.8 : 0.8));
      group.add(strip);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(17, 0.6, 1.8), frameMat);
    beam.position.set(0, 9, z);
    group.add(beam);
  }

  /* ---------------- elevated railway + train ---------------- */
  const railZ = -46;
  const bridgeMat = new THREE.MeshStandardMaterial({ color: 0x14172a, roughness: 0.7, metalness: 0.45 });
  for (const px of [-10.4, 10.4]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 8.6, 1.8), bridgeMat);
    pillar.position.set(px, 4.3, railZ);
    if (opts.shadows) pillar.castShadow = true;
    group.add(pillar);
    colliders.push({ minX: px - 1.1, maxX: px + 1.1, minZ: railZ - 1.2, maxZ: railZ + 1.2 });
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(STREET_HALF * 2 + 30, 1.0, 6.2), bridgeMat);
  deck.position.set(0, 8.9, railZ);
  if (opts.shadows) deck.castShadow = true;
  group.add(deck);
  for (const dz of [-3.1, 3.1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(STREET_HALF * 2 + 30, 0.9, 0.22), bridgeMat);
    rail.position.set(0, 9.9, railZ + dz);
    group.add(rail);
  }
  const underLight = new THREE.Mesh(new THREE.BoxGeometry(STREET_HALF * 2 + 10, 0.08, 0.25), lensMat(NEON.cyan, 1.8));
  underLight.position.set(0, 8.36, railZ);
  group.add(underLight);
  const underSpill = glowPlane(NEON.cyan, 12, 10, 0.22, glowTex);
  underSpill.position.set(0, 0.04, railZ);
  group.add(underSpill);

  const trainTex = trainTexture();
  const train = new THREE.Group();
  const carLen = 9.2;
  for (let i = 0; i < 4; i++) {
    const car = new THREE.Group();
    const sideMat = new THREE.MeshStandardMaterial({
      map: trainTex,
      emissiveMap: trainTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.95,
      roughness: 0.4,
      metalness: 0.5,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(carLen, 2.7, 2.8), [frameMat, frameMat, frameMat, frameMat, sideMat, sideMat]);
    car.add(body);
    const roofStrip = new THREE.Mesh(new THREE.BoxGeometry(carLen * 0.9, 0.1, 1.2), lensMat(NEON.violet, 1.5));
    roofStrip.position.y = 1.4;
    car.add(roofStrip);
    car.position.set(i * (carLen + 0.35) - (carLen + 0.35) * 1.5, 11.4, railZ);
    train.add(car);
  }
  const headlight = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(0xfff2c4), transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  headlight.scale.set(7, 7, 1);
  train.add(headlight);
  group.add(train);
  let trainOffset = -70;
  let trainWait = 0;
  animated.push((t, dt) => {
    const headX = train.children[0].position.x + trainOffset;
    headlight.position.set(headX - carLen / 2 - 0.5, 11.3, railZ + 1.6);
    if (trainWait > 0) {
      trainWait -= dt;
      return;
    }
    trainOffset += 19 * dt;
    if (trainOffset > 78) {
      trainOffset = -78;
      trainWait = 9 + Math.random() * 6;
    }
    train.position.x = trainOffset;
    train.position.y = Math.sin(t * 2.2) * 0.03;
  });

  /* ---------------- street lamps ---------------- */
  const lampHeadMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.84, 1.0).multiplyScalar(2.0) });
  for (let z = -66; z <= 66; z += 14) {
    for (const side of [-1, 1]) {
      const lamp = new THREE.Group();
      lamp.position.set(side * 7.55, 0.26, z + (side > 0 ? 7 : 0));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 5.4, 8), frameMat);
      pole.position.y = 2.7;
      if (opts.shadows) pole.castShadow = true;
      lamp.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.08), frameMat);
      arm.position.set(-side * 0.75, 5.35, 0);
      lamp.add(arm);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.34), frameMat);
      head.position.set(-side * 1.5, 5.28, 0);
      lamp.add(head);
      const bulb = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.26), lampHeadMat);
      bulb.rotation.x = Math.PI / 2;
      bulb.position.set(-side * 1.5, 5.21, 0);
      lamp.add(bulb);
      const spill = glowPlane(side > 0 ? "#7f9cff" : "#b58cff", 6.5, 6.5, 0.26, glowTex);
      spill.position.set(-side * 1.5, 0.04, 0);
      lamp.add(spill);
      const arm2 = lamp;
      arm2.userData.isLamp = true;
      group.add(lamp);
      colliders.push({ minX: lamp.position.x - 0.28, maxX: lamp.position.x + 0.28, minZ: lamp.position.z - 0.28, maxZ: lamp.position.z + 0.28 });
    }
  }
  // a few real point lights for the wet road highlights
  for (const [lx, lz, col] of [
    [-5.4, -36, 0x9fb4ff],
    [5.4, -8, 0xc9a6ff],
    [-5.4, 26, 0x9fb4ff],
    [5.4, 56, 0xff9fe4],
  ] as [number, number, number][]) {
    const p = new THREE.PointLight(col, 36, 30, 2);
    p.position.set(lx, 5.4, lz);
    group.add(p);
  }

  /* ---------------- vending machines ---------------- */
  const vendTex = vendingTexture();
  const vendFrontMat = new THREE.MeshBasicMaterial({ map: vendTex, color: new THREE.Color(1.02, 1.02, 1.02) });
  for (const [vx, vz] of [
    [-9.9, 22],
    [9.9, -10],
    [-9.9, -60],
    [9.9, 46],
  ] as [number, number][]) {
    const side = Math.sign(vx);
    const m = new THREE.Group();
    m.position.set(vx, 0.26, vz);
    const vendBodyMat = new THREE.MeshStandardMaterial({ color: 0x1b2342, roughness: 0.4, metalness: 0.55 });
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.9, 2.0, 1.25, 4, 0.08), vendBodyMat);
    body.position.y = 1.0;
    if (opts.shadows) body.castShadow = true;
    m.add(body);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 1.76), vendFrontMat);
    front.position.set(-side * 0.47, 1.04, 0);
    front.rotation.y = side === 1 ? -Math.PI / 2 : Math.PI / 2;
    m.add(front);
    // Side and top trims so the machine reads as a lit unit from every angle.
    for (const zs of [-1, 1]) {
      const trim = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.12), lensMat(NEON.cyan, 1.5));
      trim.position.set(0, 1.86, zs * 0.632);
      trim.rotation.y = zs > 0 ? 0 : Math.PI;
      m.add(trim);
      const sidePanel = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.62), new THREE.MeshBasicMaterial({ map: vendTex, color: new THREE.Color(0.62, 0.7, 0.86) }));
      sidePanel.position.set(0, 1.26, zs * 0.632);
      sidePanel.rotation.y = zs > 0 ? 0 : Math.PI;
      m.add(sidePanel);
    }
    const glow = glowPlane("#67e8f9", 4.2, 3.6, 0.34, glowTex);
    glow.position.set(-side * 0.9, 0.03, 0);
    m.add(glow);
    group.add(m);
    colliders.push({ minX: vx - 0.65, maxX: vx + 0.65, minZ: vz - 0.8, maxZ: vz + 0.8 });
  }

  /* ---------------- planters + bollards ---------------- */
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x123a2a, roughness: 0.85, metalness: 0.05 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x1b4d3a, roughness: 0.85, metalness: 0.05 });
  for (const [px, pz] of [
    [-8.9, 6],
    [8.9, 14],
    [-8.9, -22],
    [8.9, -30],
    [-8.9, 40],
    [8.9, 58],
    [-8.9, -48],
  ] as [number, number][]) {
    const g = new THREE.Group();
    g.position.set(px, 0.26, pz);
    const box = new THREE.Mesh(new RoundedBoxGeometry(1.2, 0.6, 2.4, 3, 0.08), new THREE.MeshStandardMaterial({ color: 0x171a2b, roughness: 0.6, metalness: 0.4 }));
    box.position.y = 0.3;
    if (opts.shadows) box.castShadow = true;
    g.add(box);
    for (let i = 0; i < 5; i++) {
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42 + rand() * 0.2, 1), i % 2 ? leafMat : leafMat2);
      bush.position.set((rand() - 0.5) * 0.6, 0.75 + rand() * 0.22, (i - 2) * 0.42);
      bush.scale.y = 0.85;
      g.add(bush);
    }
    // tiny fairy lights in the bush
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), lensMat(NEON.amber, 2.6));
    dot.position.set(0.3, 0.95, 0.5);
    g.add(dot);
    group.add(g);
    colliders.push({ minX: px - 0.7, maxX: px + 0.7, minZ: pz - 1.3, maxZ: pz + 1.3 });
  }
  const bollardCount = 56;
  const bollards = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.09, 0.82, 8), frameMat, bollardCount);
  const bollardCaps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 8, 8), lensMat(NEON.cyan, 2.2), bollardCount);
  const dummy = new THREE.Object3D();
  let bi = 0;
  for (const side of [-1, 1]) {
    for (let z = -68; z <= 68 && bi < bollardCount; z += 5) {
      dummy.position.set(side * 7.25, 0.66, z);
      dummy.updateMatrix();
      bollards.setMatrixAt(bi, dummy.matrix);
      dummy.position.set(side * 7.25, 1.1, z);
      dummy.updateMatrix();
      bollardCaps.setMatrixAt(bi, dummy.matrix);
      bi++;
    }
  }
  group.add(bollards, bollardCaps);

  /* ---------------- cables and lanterns ---------------- */
  const cableMat = new THREE.MeshBasicMaterial({ color: 0x05060c });
  for (const cz of [-56, -14, 24, 54]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      const x = -11.2 + u * 22.4;
      const sag = Math.sin(u * Math.PI) * 1.1;
      pts.push(new THREE.Vector3(x, 7.6 - sag, cz + Math.sin(u * Math.PI) * 0.4));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.025, 5, false), cableMat);
    group.add(tube);
    for (const u of [0.3, 0.5, 0.7]) {
      const p = curve.getPoint(u);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), lensMat(u === 0.5 ? NEON.red : NEON.amber, 2.4));
      lantern.position.copy(p);
      lantern.position.y -= 0.18;
      group.add(lantern);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(NEON.amber), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.position.copy(lantern.position);
      halo.scale.set(1.5, 1.5, 1);
      group.add(halo);
    }
    for (const sx of [-11.2, 11.2]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 7.8, 8), frameMat);
      pole.position.set(sx, 4.16, cz);
      group.add(pole);
    }
  }

  /* ---------------- manholes + steam ---------------- */
  const manholes: [number, number][] = [
    [2.2, -6],
    [-2.6, 30],
    [0.5, 58],
    [-3.2, -52],
    [9.2, 2],
  ];
  const steamSprites: { s: THREE.Sprite; base: number; speed: number; phase: number }[] = [];
  for (const [mx, mz] of manholes) {
    const hole = new THREE.Mesh(
      new THREE.CircleGeometry(0.62, 20),
      new THREE.MeshStandardMaterial({ color: 0x0a0b12, roughness: 0.35, metalness: 0.85 }),
    );
    hole.rotation.x = -Math.PI / 2;
    hole.position.set(mx, 0.025, mz);
    group.add(hole);
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: blobTex, color: 0xc9d2ff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.position.set(mx + (rand() - 0.5) * 0.5, 0.3, mz + (rand() - 0.5) * 0.5);
      s.scale.set(1.6, 2.4, 1);
      group.add(s);
      steamSprites.push({ s, base: 0.2, speed: 0.55 + rand() * 0.4, phase: rand() * 6 });
    }
  }
  animated.push((t, dt) => {
    for (const st of steamSprites) {
      st.s.position.y += st.speed * dt;
      if (st.s.position.y > 4.2) st.s.position.y = 0.25;
      const life = st.s.position.y / 4.2;
      (st.s.material as THREE.SpriteMaterial).opacity = Math.sin(life * Math.PI) * 0.26;
      st.s.scale.setScalar(1.2 + life * 2.4);
    }
  });

  /* ---------------- cars ---------------- */
  const carDefs = [
    { lane: 3.3, dir: 1, color: 0x2ee6ff, under: NEON.cyan, z: -20, speed: 12 },
    { lane: 3.3, dir: 1, color: 0xff4fd8, under: NEON.pink, z: 34, speed: 14.5 },
    { lane: -3.3, dir: -1, color: 0xa78bfa, under: NEON.violet, z: 12, speed: 13 },
    { lane: -3.3, dir: -1, color: 0xffb347, under: NEON.amber, z: -44, speed: 11 },
  ];
  const carGlass = new THREE.MeshPhysicalMaterial({ color: 0x0a0d1c, roughness: 0.08, metalness: 0.4, clearcoat: 1 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x05060a, roughness: 0.85, metalness: 0.2 });
  for (const def of carDefs) {
    const car = new THREE.Group();
    const paint = new THREE.MeshPhysicalMaterial({ color: def.color, metalness: 0.75, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.6 });
    const body = new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.56, 4.3, 4, 0.22), paint);
    body.position.y = 0.56;
    if (opts.shadows) body.castShadow = true;
    car.add(body);
    const cabin = new THREE.Mesh(new RoundedBoxGeometry(1.62, 0.52, 2.1, 4, 0.22), carGlass);
    cabin.position.set(0, 1.0, -0.15);
    car.add(cabin);
    const roof = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.08, 1.7, 3, 0.06), paint);
    roof.position.set(0, 1.27, -0.15);
    car.add(roof);
    for (const wx of [-0.92, 0.92]) {
      for (const wz of [-1.35, 1.35]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 16), wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.34, wz);
        car.add(wheel);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.26, 12), lensMat(def.under, 1.6));
        rim.rotation.z = Math.PI / 2;
        rim.position.set(wx, 0.34, wz);
        car.add(rim);
      }
    }
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.06), lensMat(0xfff3cf, 3.2));
    head.position.set(0, 0.62, 2.16);
    car.add(head);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.06), lensMat(NEON.red, 2.8));
    tail.position.set(0, 0.64, -2.16);
    car.add(tail);
    const under = glowPlane(def.under, 3.4, 5.6, 0.5, glowTex);
    under.position.y = 0.04;
    car.add(under);
    const beam = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 7.5),
      new THREE.MeshBasicMaterial({ map: glowTex, color: new THREE.Color(0xfff0c4), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(0, 0.05, 4.4);
    car.add(beam);
    car.rotation.y = def.dir > 0 ? 0 : Math.PI;
    car.position.set(def.lane, 0, def.z);
    group.add(car);
    animated.push((t, dt) => {
      car.position.z += def.dir * def.speed * dt;
      if (def.dir > 0 && car.position.z > STREET_HALF + 14) car.position.z = -STREET_HALF - 14;
      if (def.dir < 0 && car.position.z < -STREET_HALF - 14) car.position.z = STREET_HALF + 14;
      car.position.y = Math.sin(t * 5 + def.speed) * 0.012;
    });
  }

  /* ---------------- holo koi + drones ---------------- */
  for (let k = 0; k < 4; k++) {
    const koi = new THREE.Group();
    const col = k % 2 === 0 ? NEON.cyan : NEON.pink;
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(2.2), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const bodyK = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), mat);
    bodyK.scale.set(0.5, 0.42, 2.4);
    koi.add(bodyK);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 4), mat);
    fin.rotation.x = Math.PI / 2;
    fin.scale.set(0.9, 1, 0.22);
    fin.position.z = -0.95;
    koi.add(fin);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(col), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(2.6, 2.6, 1);
    koi.add(halo);
    koi.scale.setScalar(1.25);
    group.add(koi);
    const rX = 3.2 + rand() * 2.5;
    const rZ = 12 + rand() * 9;
    const cZ = -30 + k * 22 + rand() * 8;
    const y = 5.5 + rand() * 4;
    const speed = 0.16 + rand() * 0.1;
    const offset = rand() * 10;
    animated.push((t) => {
      const a = t * speed + offset;
      const x = Math.cos(a) * rX;
      const z = cZ + Math.sin(a * 1.0) * rZ;
      koi.position.set(x, y + Math.sin(a * 2.3) * 0.35, z);
      const ahead = a + 0.08;
      koi.rotation.y = Math.atan2(Math.cos(ahead) * rX - x, Math.sin(ahead * 1.0) * rZ - z) + Math.PI;
      koi.rotation.z = Math.sin(a * 3) * 0.16;
    });
  }
  for (let d = 0; d < 4; d++) {
    const drone = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), frameMat);
    drone.add(core);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.025, 6, 20), lensMat(d % 2 ? NEON.cyan : NEON.pink, 2.2));
    ring.rotation.x = Math.PI / 2;
    drone.add(ring);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), lensMat(0xffffff, 3));
    eye.position.z = 0.15;
    drone.add(eye);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(d % 2 ? NEON.cyan : NEON.pink), transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(1.4, 1.4, 1);
    drone.add(halo);
    group.add(drone);
    animated.push((t) => {
      const a = t * (0.35 + d * 0.05) + d * 1.7;
      drone.position.set(Math.cos(a) * (4 + d), 7.5 + Math.sin(a * 2 + d) * 1.2, -50 + d * 30 + Math.sin(a) * 8);
      drone.rotation.y = -a;
    });
  }

  /* ---------------- interactive POIs ---------------- */
  const pois: Poi[] = [
    { id: "ramen", title: "Midnight Ramen", subtitle: "深夜ラーメン · open until 5 AM", kind: "ramen", x: 9.6, z: 14, color: NEON.amber, radius: 2.9 },
    { id: "arcade", title: "Neon Arcade", subtitle: "ゲームセンター · High / Low card game", kind: "arcade", x: -9.6, z: -6, color: NEON.pink, radius: 2.9 },
    { id: "station", title: "Loop Line Station", subtitle: "Fast travel along the district", kind: "station", x: 8.6, z: -42, color: NEON.cyan, radius: 3.1 },
    { id: "viewpoint", title: "Skyline Viewpoint", subtitle: "Cinematic camera · photo spot", kind: "viewpoint", x: -9.2, z: 36, color: NEON.violet, radius: 2.9 },
    { id: "vending", title: "Smart Vending", subtitle: "DRINK · 24H", kind: "vending", x: 9.4, z: 48.5, color: "#67e8f9", radius: 2.7 },
    { id: "gallery", title: "Holo Gallery", subtitle: "Characters and credits", kind: "gallery", x: -9.4, z: -58, color: NEON.green, radius: 2.8 },
  ];
  for (const poi of pois) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(poi.radius - 0.42, poi.radius - 0.32, 48),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(poi.color), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(poi.x, 0.3, poi.z);
    group.add(ring);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(poi.radius - 0.4, poi.radius - 0.4, 0.06, 40, 1, true),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(poi.color), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    beam.position.set(poi.x, 0.4, poi.z);
    group.add(beam);
    animated.push((t) => {
      const pulse = 0.45 + Math.sin(t * 2 + poi.x) * 0.18;
      (ring.material as THREE.MeshBasicMaterial).opacity = pulse;
    });
  }
  // decorative stall markers at the ramen and arcade POIs
  const stallLights = [
    { x: 9.9, z: 12.6, col: NEON.amber },
    { x: -9.9, z: -4.6, col: NEON.pink },
  ];
  for (const sl of stallLights) {
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), lensMat(sl.col, 2.4));
    lantern.position.set(sl.x, 3.1, sl.z);
    group.add(lantern);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(sl.col), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.copy(lantern.position);
    halo.scale.set(2.6, 2.6, 1);
    group.add(halo);
  }

  /* ---------------- collectible neon shards ---------------- */
  const shards: Shard[] = [
    { id: 0, x: -3.5, y: 1.25, z: -12 },
    { id: 1, x: 9.6, y: 1.25, z: -24 },
    { id: 2, x: 0, y: 1.3, z: -62 },
    { id: 3, x: -9.0, y: 1.25, z: 6 },
    { id: 4, x: 9.1, y: 1.25, z: 32 },
    { id: 5, x: -2.5, y: 1.3, z: 62 },
  ];
  const shardMeshes: THREE.Mesh[] = [];
  shards.forEach((s, i) => {
    const col = i % 2 === 0 ? NEON.cyan : NEON.pink;
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.3, 0),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(2.4) }),
    );
    mesh.position.set(s.x, s.y, s.z);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(col), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(2.2, 2.2, 1);
    mesh.add(halo);
    const marker = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.68, 32),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(col), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(s.x, 0.06, s.z);
    group.add(marker);
    group.add(mesh);
    shardMeshes.push(mesh);
    const baseY = s.y;
    const phase = i * 1.3;
    animated.push((t) => {
      mesh.rotation.y = t * 1.6 + phase;
      mesh.rotation.x = Math.sin(t * 0.9 + phase) * 0.35;
      mesh.position.y = baseY + Math.sin(t * 2 + phase) * 0.16;
      marker.rotation.z = t * 0.6;
    });
  });

  /* ---------------- floating dust ---------------- */
  const dustGeo = new THREE.BufferGeometry();
  const dustCount = 260;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (rand() - 0.5) * 26;
    dustPos[i * 3 + 1] = 0.6 + rand() * 13;
    dustPos[i * 3 + 2] = (rand() - 0.5) * 120;
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(
    dustGeo,
    // Round soft motes: the glow map keeps each point circular instead of a square.
    new THREE.PointsMaterial({ color: 0xb9c7ff, size: 0.22, map: glowTex, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }),
  );
  group.add(dust);
  animated.push((t) => {
    dust.position.y = Math.sin(t * 0.35) * 0.25;
    dust.rotation.y = Math.sin(t * 0.05) * 0.03;
  });

  /* ---------------- rain (line segments) ---------------- */
  const RAIN_MAX = 5200;
  const rainGeo = new THREE.BufferGeometry();
  const rainPos = new Float32Array(RAIN_MAX * 2 * 3);
  const rainDrop: { x: number; y: number; z: number; speed: number; len: number }[] = [];
  for (let i = 0; i < RAIN_MAX; i++) {
    const drop = {
      x: (rand() - 0.5) * 50,
      y: rand() * 30 + 2,
      z: (rand() - 0.5) * 84,
      speed: 22 + rand() * 14,
      len: 0.55 + rand() * 0.75,
    };
    rainDrop.push(drop);
  }
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(
    rainGeo,
    new THREE.LineBasicMaterial({ color: 0xa9b8ff, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  rain.frustumCulled = false;
  group.add(rain);
  let rainCount = 3000;
  rainGeo.setDrawRange(0, rainCount * 2);

  const writeRain = (i: number, cam: THREE.Vector3) => {
    const d = rainDrop[i];
    const idx = i * 6;
    rainPos[idx] = d.x;
    rainPos[idx + 1] = d.y;
    rainPos[idx + 2] = d.z;
    rainPos[idx + 3] = d.x + 0.08;
    rainPos[idx + 4] = d.y + d.len;
    rainPos[idx + 5] = d.z + 0.04;
  };
  for (let i = 0; i < RAIN_MAX; i++) {
    const d = rainDrop[i];
    d.z = (rand() - 0.5) * 150;
    writeRain(i, new THREE.Vector3());
  }
  animated.push((t, dt, ) => {
    const cam = lastCam;
    for (let i = 0; i < rainCount; i++) {
      const d = rainDrop[i];
      d.y -= d.speed * dt;
      d.x -= 1.6 * dt;
      if (d.y < 0.1) {
        d.y = 22 + Math.random() * 9;
        d.x = cam.x + (Math.random() - 0.5) * 46;
        d.z = cam.z + (Math.random() - 0.5) * 58;
      }
      writeRain(i, cam);
    }
    // keep drops near the camera as it moves along the long street
    if (Math.abs(rain.position.z - cam.z) > 24) {
      const shift = cam.z - rain.position.z;
      rain.position.z = cam.z;
      for (let i = 0; i < rainCount; i++) rainDrop[i].z += shift;
    }
    rain.position.x = cam.x * 0.35;
    (rainGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  });

  /* ---------------- update ---------------- */
  const lastCam = new THREE.Vector3();
  const handle: CityHandle = {
    colliders,
    pois,
    shards,
    shardMeshes,
    setShardCollected(id, collected) {
      const m = shardMeshes[id];
      if (m) m.visible = !collected;
    },
    setRainCount(count) {
      rainCount = Math.max(0, Math.min(RAIN_MAX, Math.floor(count)));
      rainGeo.setDrawRange(0, rainCount * 2);
      rain.visible = rainCount > 0;
    },
    update(t, dt, cameraPos) {
      lastCam.copy(cameraPos);
      skyMat.uniforms.uTime.value = t;
      stars.position.set(cameraPos.x, 0, cameraPos.z);
      sky.position.set(cameraPos.x, 0, cameraPos.z);
      for (const fn of animated) fn(t, dt);
    },
    dispose() {
      scene.remove(group);
      group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh || (obj as THREE.Points).isPoints || (obj as THREE.LineSegments).isLineSegments) {
          mesh.geometry?.dispose();
          const mat = mesh.material as THREE.Material | THREE.Material[];
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat?.dispose();
        }
      });
      Object.values(facadeCache).forEach((t) => t.dispose());
      billboardTexCache.forEach((t) => t.dispose());
      signCache.forEach((t) => t.dispose());
      glowTex.dispose();
      blobTex.dispose();
      animatedScreen.texture.dispose();
      scene.remove(hemi, moon, moon.target, rimPink, rimCyan, rimAmber);
    },
  };
  return handle;
}
