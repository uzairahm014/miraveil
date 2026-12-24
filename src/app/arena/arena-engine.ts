/**
 * Neon Arena — original Babylon.js combat game engine.
 *
 * Everything on screen is built with Babylon.js at runtime: scene, lights,
 * shadows, glow, meshes, procedural textures, HUD bars, effects and sound.
 * There are no external models or textures. The React layer only draws the
 * HTML overlay and calls the small handle returned by createArena().
 */
import {
  Color3,
  Color4,
  DirectionalLight,
  DynamicTexture,
  Engine,
  FreeCamera,
  GlowLayer,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  PointLight,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { arenaCoresEarned, type ArenaUpgrades } from "@/lib/arena";

export type ArenaQuality = "low" | "medium" | "high";

export type ArenaHud = {
  hp: number;
  maxHp: number;
  energy: number;
  wave: number;
  score: number;
  combo: number;
  enemies: number;
  dashPct: number;
};

export type ArenaResult = { score: number; wave: number; kills: number; cores: number };

export type ArenaOptions = {
  quality: ArenaQuality;
  muted: boolean;
  upgrades: ArenaUpgrades;
  onHud: (hud: ArenaHud) => void;
  onWave: (wave: number, boss: boolean) => void;
  onOver: (result: ArenaResult) => void;
  onPauseChange: (paused: boolean) => void;
  onHurt: () => void;
};

export type ArenaTouchAction = "up" | "down" | "left" | "right" | "attack" | "dash" | "ult";

export type ArenaHandle = {
  start: () => void;
  pause: () => void;
  resume: () => void;
  togglePause: () => void;
  setQuality: (quality: ArenaQuality) => void;
  setMuted: (muted: boolean) => void;
  setUpgrades: (upgrades: ArenaUpgrades) => void;
  touch: (action: ArenaTouchAction, down: boolean) => void;
  dispose: () => void;
};

type EnemyKind = "grunt" | "brute" | "boss";

type Enemy = {
  kind: EnemyKind;
  root: TransformNode;
  spinner: TransformNode;
  accent: StandardMaterial;
  baseEmissive: Color3;
  bar: Mesh | null;
  barMat: StandardMaterial | null;
  barTex: DynamicTexture | null;
  barY: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  radius: number;
  range: number;
  attackCd: number;
  spawnT: number;
  hitT: number;
  deathT: number;
  lunge: number;
  dead: boolean;
  gone: boolean;
  bob: number;
  spin: number;
  baseScale: number;
  baseY: number;
  knock: Vector3;
  bossCd: number;
  bossTele: number;
};

type Spark = { mesh: Mesh; vel: Vector3; life: number; max: number };
type RingFx = { mesh: Mesh; mat: StandardMaterial; life: number; max: number; from: number; to: number };
type Mote = { mesh: Mesh; base: Vector3; phase: number };

const ARENA_R = 23.2;
const ATTACK_DUR = 0.26;
const ATTACK_CD = 0.36;
const DASH_CD = 1.35;
const TAU = Math.PI * 2;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function angleTowards(current: number, target: number, amount: number): number {
  let diff = ((target - current + Math.PI) % TAU + TAU) % TAU - Math.PI;
  if (diff < -Math.PI) diff += TAU;
  return current + clamp(diff, -amount, amount);
}

function makeTexture(scene: Scene, name: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): DynamicTexture {
  const tex = new DynamicTexture(name, { width: w, height: h }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  draw(ctx);
  tex.update();
  return tex;
}

export function createArena(canvas: HTMLCanvasElement, opts: ArenaOptions): ArenaHandle {
  const engine = new Engine(canvas, true, { stencil: false, preserveDrawingBuffer: false, antialias: true, powerPreference: "high-performance" }, true);
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.018, 0.014, 0.05, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = new Color3(0.035, 0.025, 0.08);
  scene.fogDensity = 0.0075;

  /* ---------------- materials & textures ---------------- */
  const std = (name: string, diffuse: [number, number, number], emissive: [number, number, number] = [0, 0, 0], spec: [number, number, number] = [0.5, 0.5, 0.6]): StandardMaterial => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = new Color3(...diffuse);
    m.emissiveColor = new Color3(...emissive);
    m.specularColor = new Color3(...spec);
    m.specularPower = 48;
    return m;
  };

  const floorTex = makeTexture(scene, "floor-tex", 1024, 1024, (ctx) => {
    ctx.fillStyle = "#060512";
    ctx.fillRect(0, 0, 1024, 1024);
    const glow = ctx.createRadialGradient(512, 512, 40, 512, 512, 560);
    glow.addColorStop(0, "rgba(80, 52, 180, 0.55)");
    glow.addColorStop(0.55, "rgba(20, 24, 70, 0.35)");
    glow.addColorStop(1, "rgba(4, 4, 12, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.lineWidth = 2;
    for (let i = 0; i <= 16; i++) {
      const p = i * 64;
      const major = i % 4 === 0;
      ctx.strokeStyle = major ? "rgba(84, 226, 255, 0.42)" : "rgba(126, 104, 255, 0.18)";
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 1024);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(1024, p);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255, 90, 190, 0.5)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(512, 512, 330, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = "rgba(84, 226, 255, 0.45)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(512, 512, 236, 0, TAU);
    ctx.stroke();
    ctx.save();
    ctx.translate(512, 512);
    for (let i = 0; i < 8; i++) {
      ctx.rotate(TAU / 8);
      ctx.strokeStyle = i % 2 === 0 ? "rgba(84, 226, 255, 0.35)" : "rgba(255, 90, 190, 0.32)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 60);
      ctx.lineTo(0, 224);
      ctx.stroke();
    }
    ctx.restore();
  });
  floorTex.anisotropicFilteringLevel = 8;
  const floorMat = std("floor-mat", [0.95, 0.95, 1], [0.8, 0.8, 0.95], [0.35, 0.45, 0.65]);
  floorMat.diffuseTexture = floorTex;
  floorMat.emissiveTexture = floorTex;
  floorMat.specularPower = 88;

  const wallTex = makeTexture(scene, "wall-tex", 512, 256, (ctx) => {
    ctx.fillStyle = "rgba(10, 8, 28, 0.92)";
    ctx.fillRect(0, 0, 512, 256);
    for (let x = 0; x < 512; x += 32) {
      ctx.fillStyle = x % 64 === 0 ? "rgba(84, 226, 255, 0.22)" : "rgba(255, 90, 190, 0.16)";
      ctx.fillRect(x, 0, 3, 256);
    }
    ctx.fillStyle = "rgba(84, 226, 255, 0.35)";
    ctx.fillRect(0, 30, 512, 6);
    ctx.fillStyle = "rgba(255, 90, 190, 0.35)";
    ctx.fillRect(0, 210, 512, 6);
  });
  wallTex.wrapU = 4;
  wallTex.uScale = 8;
  const wallMat = std("wall-mat", [0.35, 0.35, 0.55], [0.55, 0.55, 0.75], [0.2, 0.2, 0.4]);
  wallMat.diffuseTexture = wallTex;
  wallMat.emissiveTexture = wallTex;
  wallMat.alpha = 0.42;
  wallMat.backFaceCulling = false;

  const skyTex = makeTexture(scene, "sky-tex", 64, 512, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, "#04030c");
    g.addColorStop(0.45, "#120b2e");
    g.addColorStop(0.72, "#3a1452");
    g.addColorStop(0.86, "#7b2a63");
    g.addColorStop(1, "#120a22");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 512);
  });

  /* ---------------- environment ---------------- */
  const floor = MeshBuilder.CreateGround("floor", { width: 62, height: 62, subdivisions: 2 }, scene);
  floor.material = floorMat;
  floor.receiveShadows = true;
  floor.isPickable = false;

  const sky = MeshBuilder.CreateSphere("sky", { diameter: 180, segments: 20, sideOrientation: Mesh.BACKSIDE }, scene);
  const skyMat = new StandardMaterial("sky-mat", scene);
  skyMat.disableLighting = true;
  skyMat.emissiveTexture = skyTex;
  skyMat.diffuseColor = new Color3(0, 0, 0);
  skyMat.specularColor = new Color3(0, 0, 0);
  sky.material = skyMat;
  sky.applyFog = false;
  sky.isPickable = false;

  const wall = MeshBuilder.CreateCylinder("wall", { diameter: 58, height: 5.6, tessellation: 72, sideOrientation: Mesh.DOUBLESIDE, cap: Mesh.NO_CAP }, scene);
  wall.position.y = 2.8;
  wall.material = wallMat;
  wall.isPickable = false;

  const ringMats: StandardMaterial[] = [];
  const ringDefs: [number, [number, number, number], number][] = [
    [9.5, [0.22, 0.86, 1], 0.85],
    [17.5, [1, 0.3, 0.75], 0.75],
    [24.6, [1, 0.7, 0.3], 0.85],
  ];
  for (const [radius, color, alpha] of ringDefs) {
    const m = std(`ring-${radius}`, [0.05, 0.05, 0.1], color);
    m.alpha = alpha;
    m.disableLighting = true;
    ringMats.push(m);
    const torus = MeshBuilder.CreateTorus(`floor-ring-${radius}`, { diameter: radius * 2, thickness: 0.09, tessellation: 72 }, scene);
    torus.position.y = 0.05;
    torus.material = m;
    torus.isPickable = false;
  }

  const topRingMat = std("top-ring-mat", [0.05, 0.05, 0.1], [0.3, 0.9, 1]);
  topRingMat.disableLighting = true;
  const topRing = MeshBuilder.CreateTorus("top-ring", { diameter: 58, thickness: 0.22, tessellation: 80 }, scene);
  topRing.position.y = 5.6;
  topRing.material = topRingMat;
  topRing.isPickable = false;
  const lowRingMat = std("low-ring-mat", [0.05, 0.05, 0.1], [1, 0.28, 0.72]);
  lowRingMat.disableLighting = true;
  const lowRing = MeshBuilder.CreateTorus("low-ring", { diameter: 57.6, thickness: 0.12, tessellation: 80 }, scene);
  lowRing.position.y = 0.12;
  lowRing.material = lowRingMat;
  lowRing.isPickable = false;

  const pillarBody = std("pillar-body", [0.055, 0.05, 0.13], [0.015, 0.015, 0.05], [0.5, 0.5, 0.8]);
  const pillarCyan = std("pillar-cyan", [0.04, 0.15, 0.2], [0.25, 0.9, 1]);
  pillarCyan.disableLighting = true;
  const pillarPink = std("pillar-pink", [0.2, 0.05, 0.14], [1, 0.28, 0.72]);
  pillarPink.disableLighting = true;
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU;
    const r = 28.4;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const post = MeshBuilder.CreateBox(`pillar-${i}`, { width: 1.35, height: 6.8, depth: 1.35 }, scene);
    post.position.set(x, 3.4, z);
    post.material = pillarBody;
    post.rotation.y = -a;
    post.isPickable = false;
    const strip = MeshBuilder.CreateBox(`pillar-strip-${i}`, { width: 0.18, height: 5.8, depth: 0.12 }, scene);
    strip.parent = post;
    strip.position.set(0, 0, 0.7);
    strip.material = i % 2 === 0 ? pillarCyan : pillarPink;
    strip.isPickable = false;
  }

  // Distant skyline blocks (procedural window lights, no external art).
  const winCyan = makeTexture(scene, "win-cyan", 64, 256, (ctx) => {
    ctx.fillStyle = "#06051a";
    ctx.fillRect(0, 0, 64, 256);
    for (let y = 10; y < 250; y += 16) for (let x = 6; x < 58; x += 12) if (Math.random() > 0.52) { ctx.fillStyle = Math.random() > 0.3 ? "rgba(94, 226, 255, 0.9)" : "rgba(255, 120, 200, 0.85)"; ctx.fillRect(x, y, 6, 8); }
  });
  const winPink = makeTexture(scene, "win-pink", 64, 256, (ctx) => {
    ctx.fillStyle = "#0d0620";
    ctx.fillRect(0, 0, 64, 256);
    for (let y = 12; y < 250; y += 18) for (let x = 5; x < 58; x += 12) if (Math.random() > 0.55) { ctx.fillStyle = Math.random() > 0.4 ? "rgba(255, 108, 198, 0.9)" : "rgba(255, 196, 92, 0.82)"; ctx.fillRect(x, y, 6, 9); }
  });
  const towerMatA = new StandardMaterial("tower-a", scene);
  towerMatA.diffuseTexture = winCyan;
  towerMatA.emissiveTexture = winCyan;
  towerMatA.emissiveColor = new Color3(0.9, 0.9, 1);
  towerMatA.specularColor = new Color3(0.05, 0.05, 0.1);
  const towerMatB = new StandardMaterial("tower-b", scene);
  towerMatB.diffuseTexture = winPink;
  towerMatB.emissiveTexture = winPink;
  towerMatB.emissiveColor = new Color3(0.9, 0.9, 1);
  towerMatB.specularColor = new Color3(0.05, 0.05, 0.1);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU + 0.11;
    const r = 38 + ((i * 7) % 18);
    const h = 9 + ((i * 11) % 27);
    const w = 4.5 + ((i * 5) % 4);
    const tower = MeshBuilder.CreateBox(`tower-${i}`, { width: w, height: h, depth: w }, scene);
    tower.position.set(Math.cos(a) * r, h / 2 - 1, Math.sin(a) * r);
    tower.rotation.y = -a;
    tower.material = i % 2 === 0 ? towerMatA : towerMatB;
    tower.isPickable = false;
  }

  /* ---------------- lights ---------------- */
  const hemi = new HemisphericLight("hemi", new Vector3(0, 1, 0), scene);
  hemi.intensity = 0.6;
  hemi.diffuse = new Color3(0.55, 0.56, 0.95);
  hemi.groundColor = new Color3(0.13, 0.06, 0.22);
  const centerLight = new PointLight("center-light", new Vector3(0, 10, 0), scene);
  centerLight.diffuse = new Color3(0.4, 0.86, 1);
  centerLight.intensity = 1.2;
  centerLight.range = 44;
  const sideLight = new PointLight("side-light", new Vector3(-13, 5, 10), scene);
  sideLight.diffuse = new Color3(1, 0.32, 0.78);
  sideLight.intensity = 0.95;
  sideLight.range = 36;
  const dirLight = new DirectionalLight("dir", new Vector3(-0.35, -1, 0.28), scene);
  dirLight.position = new Vector3(10, 26, 10);
  dirLight.intensity = 0.85;
  dirLight.diffuse = new Color3(0.8, 0.86, 1);
  const shadows = new ShadowGenerator(1024, dirLight);
  shadows.useBlurExponentialShadowMap = true;
  shadows.blurKernel = 24;
  shadows.setDarkness(0.35);

  const glow = new GlowLayer("glow", scene, { mainTextureFixedSize: 512, blurKernelSize: 40 });
  glow.intensity = 0.75;

  /* ---------------- player ---------------- */
  const armorMat = std("armor", [0.84, 0.88, 1], [0.07, 0.1, 0.2], [0.9, 0.95, 1]);
  const darkMat = std("dark-cloth", [0.09, 0.08, 0.2], [0.02, 0.02, 0.08], [0.4, 0.4, 0.75]);
  const skinMat = std("skin", [0.96, 0.84, 0.78], [0.07, 0.045, 0.04]);
  const hairMat = std("hair", [0.18, 0.08, 0.38], [0.13, 0.04, 0.32]);
  const cyanMat = std("player-cyan", [0.1, 0.35, 0.45], [0.25, 0.92, 1], [0.6, 0.9, 1]);
  cyanMat.disableLighting = true;
  const pinkMat = std("player-pink", [0.45, 0.12, 0.36], [1, 0.28, 0.74], [0.9, 0.5, 0.9]);
  const goldMat = std("player-gold", [0.5, 0.33, 0.08], [1, 0.74, 0.28], [0.9, 0.8, 0.5]);
  const bladeMat = std("blade", [0.55, 0.8, 0.9], [0.35, 0.95, 1], [0.9, 1, 1]);
  bladeMat.disableLighting = true;
  const capeMat = std("cape", [0.2, 0.05, 0.36], [0.5, 0.12, 0.85], [0.3, 0.2, 0.5]);
  capeMat.alpha = 0.86;
  capeMat.backFaceCulling = false;

  const playerRoot = new TransformNode("player-root", scene);
  playerRoot.position.set(0, 0, 4);
  playerRoot.rotation.y = Math.PI;
  const rig = new TransformNode("player-rig", scene);
  rig.parent = playerRoot;
  const casters: Mesh[] = [];
  const part = (mesh: Mesh, mat: StandardMaterial, parent: TransformNode, cast = true): Mesh => {
    mesh.material = mat;
    mesh.parent = parent;
    mesh.isPickable = false;
    if (cast) casters.push(mesh);
    return mesh;
  };

  part(MeshBuilder.CreateBox("hips", { width: 0.62, height: 0.28, depth: 0.38 }, scene), darkMat, rig).position.set(0, 1.06, 0);
  part(MeshBuilder.CreateCylinder("torso", { diameterTop: 0.78, diameterBottom: 0.95, height: 1.15, tessellation: 14 }, scene), armorMat, rig).position.set(0, 1.68, 0);
  part(MeshBuilder.CreateBox("belt", { width: 0.82, height: 0.12, depth: 0.54 }, scene), cyanMat, rig, false).position.set(0, 1.17, 0);
  part(MeshBuilder.CreateSphere("core", { diameter: 0.26, segments: 10 }, scene), cyanMat, rig, false).position.set(0, 1.78, 0.38);
  const padL = part(MeshBuilder.CreateSphere("pad-l", { diameter: 0.48, segments: 10 }, scene), armorMat, rig);
  padL.position.set(-0.53, 2.14, 0);
  padL.scaling.set(1.15, 0.72, 1.1);
  const padR = part(MeshBuilder.CreateSphere("pad-r", { diameter: 0.48, segments: 10 }, scene), armorMat, rig);
  padR.position.set(0.53, 2.14, 0);
  padR.scaling.set(1.15, 0.72, 1.1);
  const scarf = part(MeshBuilder.CreateTorus("scarf", { diameter: 0.62, thickness: 0.17, tessellation: 18 }, scene), pinkMat, rig);
  scarf.position.set(0, 2.26, 0);
  scarf.rotation.x = Math.PI / 2;

  part(MeshBuilder.CreateSphere("head", { diameter: 0.62, segments: 14 }, scene), skinMat, rig).position.set(0, 2.66, 0);
  const hairTop = part(MeshBuilder.CreateSphere("hair-top", { diameter: 0.66, segments: 14 }, scene), hairMat, rig);
  hairTop.position.set(0, 2.84, -0.05);
  hairTop.scaling.set(1.08, 0.72, 1.07);
  const hairBack = part(MeshBuilder.CreateBox("hair-back", { width: 0.52, height: 0.72, depth: 0.2 }, scene), hairMat, rig);
  hairBack.position.set(0, 2.42, -0.28);
  for (const side of [-1, 1]) {
    const bang = part(MeshBuilder.CreateBox("hair-bang", { width: 0.13, height: 0.48, depth: 0.16 }, scene), hairMat, rig);
    bang.position.set(side * 0.27, 2.56, 0.15);
    bang.rotation.z = side * 0.14;
    const tail = part(MeshBuilder.CreateCylinder("hair-tail", { diameterTop: 0.16, diameterBottom: 0.04, height: 0.95, tessellation: 8 }, scene), hairMat, rig);
    tail.position.set(side * 0.42, 2.1, -0.24);
    tail.rotation.z = side * 0.22;
    tail.rotation.x = -0.25;
  }
  part(MeshBuilder.CreateBox("visor", { width: 0.4, height: 0.075, depth: 0.07 }, scene), cyanMat, rig, false).position.set(0, 2.69, 0.3);
  const halo = part(MeshBuilder.CreateTorus("halo", { diameter: 0.62, thickness: 0.045, tessellation: 24 }, scene), goldMat, rig, false);
  halo.position.set(0, 3.24, 0);
  halo.rotation.x = Math.PI / 2;

  const legL = new TransformNode("leg-l", scene);
  legL.parent = rig;
  legL.position.set(-0.24, 1.06, 0);
  const legR = new TransformNode("leg-r", scene);
  legR.parent = rig;
  legR.position.set(0.24, 1.06, 0);
  for (const [legNode, side] of [[legL, -1], [legR, 1]] as [TransformNode, number][]) {
    part(MeshBuilder.CreateCylinder("leg", { diameter: 0.28, height: 0.98, tessellation: 10 }, scene), darkMat, legNode).position.set(0, -0.54, 0);
    part(MeshBuilder.CreateBox("boot", { width: 0.3, height: 0.26, depth: 0.5 }, scene), armorMat, legNode).position.set(0, -1.04, 0.09);
    part(MeshBuilder.CreateBox("boot-glow", { width: 0.32, height: 0.06, depth: 0.1 }, scene), side < 0 ? cyanMat : pinkMat, legNode, false).position.set(0, -0.96, 0.35);
  }

  const armL = new TransformNode("arm-l", scene);
  armL.parent = rig;
  armL.position.set(-0.56, 2.06, 0);
  part(MeshBuilder.CreateSphere("shoulder-l", { diameter: 0.3, segments: 8 }, scene), armorMat, armL).position.set(0, 0, 0);
  part(MeshBuilder.CreateCylinder("arm-l-mesh", { diameter: 0.23, height: 0.9, tessellation: 10 }, scene), darkMat, armL).position.set(0, -0.48, 0);
  part(MeshBuilder.CreateSphere("hand-l", { diameter: 0.2, segments: 8 }, scene), skinMat, armL).position.set(0, -0.98, 0);

  const armR = new TransformNode("arm-r", scene);
  armR.parent = rig;
  armR.position.set(0.56, 2.06, 0);
  part(MeshBuilder.CreateSphere("shoulder-r", { diameter: 0.3, segments: 8 }, scene), armorMat, armR).position.set(0, 0, 0);
  part(MeshBuilder.CreateCylinder("arm-r-mesh", { diameter: 0.23, height: 0.9, tessellation: 10 }, scene), darkMat, armR).position.set(0, -0.48, 0);
  part(MeshBuilder.CreateSphere("hand-r", { diameter: 0.2, segments: 8 }, scene), skinMat, armR).position.set(0, -0.98, 0);
  const blade = part(MeshBuilder.CreateBox("blade", { width: 0.11, height: 0.17, depth: 2.4 }, scene), bladeMat, armR, true);
  blade.position.set(0, -1.02, 1.18);
  const guard = part(MeshBuilder.CreateBox("guard", { width: 0.46, height: 0.13, depth: 0.12 }, scene), goldMat, armR, false);
  guard.position.set(0, -1.02, 0.02);

  const cape = part(MeshBuilder.CreatePlane("cape", { width: 0.9, height: 1.55, sideOrientation: Mesh.DOUBLESIDE }, scene), capeMat, rig, false);
  cape.position.set(0, 1.62, -0.36);
  cape.rotation.x = 0.14;

  const arcPoints: Vector3[] = [];
  const ARC_SPAN = 2.1;
  for (let i = 0; i <= 26; i++) {
    const u = -ARC_SPAN / 2 + (ARC_SPAN * i) / 26;
    arcPoints.push(new Vector3(Math.sin(u) * 2.8, 0, Math.cos(u) * 2.8));
  }
  const slashArc = MeshBuilder.CreateTube("slash-arc", { path: arcPoints, radius: 0.09, tessellation: 12, cap: Mesh.NO_CAP }, scene);
  const slashMat = std("slash-mat", [0.1, 0.3, 0.4], [0.35, 0.95, 1], [0.6, 0.9, 1]);
  slashMat.disableLighting = true;
  slashMat.alpha = 0.85;
  slashArc.material = slashMat;
  slashArc.parent = playerRoot;
  slashArc.position.y = 1.25;
  slashArc.isPickable = false;
  slashArc.isVisible = false;

  for (const m of casters) shadows.addShadowCaster(m, false);

  /* ---------------- effects pools ---------------- */
  const sparkMats: Record<string, StandardMaterial> = {
    cyan: std("spark-cyan", [0.1, 0.3, 0.4], [0.3, 0.95, 1]),
    pink: std("spark-pink", [0.4, 0.1, 0.3], [1, 0.28, 0.74]),
    gold: std("spark-gold", [0.4, 0.28, 0.05], [1, 0.76, 0.28]),
  };
  const sparks: Spark[] = [];
  for (let i = 0; i < 30; i++) {
    const spark = MeshBuilder.CreateSphere(`spark-${i}`, { diameter: 0.22, segments: 3 }, scene);
    spark.material = sparkMats.cyan;
    spark.isPickable = false;
    spark.isVisible = false;
    spark.applyFog = false;
    sparks.push({ mesh: spark, vel: new Vector3(), life: 0, max: 0.4 });
  }
  let sparkCursor = 0;
  function spawnSpark(x: number, y: number, z: number, color: "cyan" | "pink" | "gold", life = 0.35, speed = 4.5): void {
    const s = sparks[sparkCursor % sparks.length];
    sparkCursor += 1;
    s.mesh.material = sparkMats[color];
    s.mesh.position.set(x, y, z);
    s.mesh.scaling.setAll(1);
    s.mesh.isVisible = true;
    const a = Math.random() * TAU;
    const up = Math.random() * 0.9 + 0.2;
    s.vel.set(Math.cos(a) * speed * (0.4 + Math.random() * 0.6), up * speed * 0.8, Math.sin(a) * speed * (0.4 + Math.random() * 0.6));
    s.life = life;
    s.max = life;
  }
  function spawnBurst(x: number, y: number, z: number, color: "cyan" | "pink" | "gold", count: number): void {
    for (let i = 0; i < count; i++) spawnSpark(x, y, z, color, 0.35 + Math.random() * 0.25, 5 + Math.random() * 3);
  }

  const ringsFx: RingFx[] = [];
  for (let i = 0; i < 5; i++) {
    const mesh = MeshBuilder.CreateTorus(`fx-ring-${i}`, { diameter: 2, thickness: 0.1, tessellation: 56 }, scene);
    const mat = std(`fx-ring-mat-${i}`, [0.1, 0.1, 0.2], [1, 1, 1]);
    mat.disableLighting = true;
    mat.alpha = 0.9;
    mesh.material = mat;
    mesh.position.y = 0.1;
    mesh.isPickable = false;
    mesh.isVisible = false;
    mesh.applyFog = false;
    ringsFx.push({ mesh, mat, life: 0, max: 0.5, from: 0.3, to: 6 });
  }
  let ringCursor = 0;
  function triggerRing(x: number, z: number, color: Color3, toRadius: number, life: number, fromScale = 0.4): void {
    const fx = ringsFx[ringCursor % ringsFx.length];
    ringCursor += 1;
    fx.mesh.position.set(x, 0.11 + (ringCursor % 3) * 0.02, z);
    fx.mesh.scaling.setAll(fromScale);
    fx.mesh.isVisible = true;
    fx.mat.emissiveColor = color;
    fx.mat.alpha = 0.9;
    fx.life = life;
    fx.max = life;
    fx.from = fromScale;
    fx.to = toRadius;
  }

  const motes: Mote[] = [];
  for (let i = 0; i < 34; i++) {
    const mote = MeshBuilder.CreateSphere(`mote-${i}`, { diameter: 0.11, segments: 3 }, scene);
    mote.material = i % 3 === 0 ? sparkMats.pink : i % 3 === 1 ? sparkMats.cyan : sparkMats.gold;
    mote.isPickable = false;
    mote.applyFog = false;
    const a = Math.random() * TAU;
    const r = 4 + Math.random() * 22;
    const base = new Vector3(Math.cos(a) * r, 0.8 + Math.random() * 8, Math.sin(a) * r);
    mote.position.copyFrom(base);
    motes.push({ mesh: mote, base, phase: Math.random() * TAU });
  }

  /* ---------------- enemy builders ---------------- */
  const enemyBody = std("enemy-body", [0.06, 0.045, 0.15], [0.04, 0.02, 0.1], [0.45, 0.4, 0.75]);
  const enemyBaseAccent: Record<EnemyKind, [number, number, number]> = {
    grunt: [1, 0.2, 0.42],
    brute: [1, 0.58, 0.16],
    boss: [1, 0.16, 0.24],
  };
  let enemySeq = 0;

  function drawEnemyBar(e: Enemy): void {
    if (!e.barTex) return;
    const ctx = e.barTex.getContext() as unknown as CanvasRenderingContext2D;
    const ratio = clamp(e.hp / Math.max(1, e.maxHp), 0, 1);
    ctx.clearRect(0, 0, 128, 16);
    ctx.fillStyle = "rgba(4, 4, 12, 0.86)";
    ctx.fillRect(0, 0, 128, 16);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 126, 14);
    const col = e.kind === "boss" ? "#ff4d6a" : e.kind === "brute" ? "#ffb347" : "#ff5ea8";
    ctx.fillStyle = col;
    ctx.fillRect(4, 4, Math.max(0, Math.round(120 * ratio)), 8);
    e.barTex.update();
  }

  function createEnemy(kind: EnemyKind, wave: number): Enemy {
    const id = enemySeq++;
    const a = Math.random() * TAU;
    const r = 19 + Math.random() * 3.5;
    const root = new TransformNode(`enemy-${id}`, scene);
    root.position.set(Math.cos(a) * r, 0.2, Math.sin(a) * r);
    const spinner = new TransformNode(`enemy-spin-${id}`, scene);
    spinner.parent = root;

    const accentEmissive = enemyBaseAccent[kind];
    const accent = std(`enemy-accent-${id}`, [accentEmissive[0] * 0.35, accentEmissive[1] * 0.3, accentEmissive[2] * 0.35], accentEmissive);
    accent.disableLighting = true;
    const bodyMat = enemyBody.clone(`enemy-body-${id}`);
    const mesh = (m: Mesh, mat: StandardMaterial, x: number, y: number, z: number): Mesh => {
      m.parent = spinner;
      m.material = mat;
      m.position.set(x, y, z);
      m.isPickable = false;
      return m;
    };

    let baseScale = 1;
    let hp = 30;
    let speed = 2.5;
    let damage = 8;
    let radius = 0.85;
    let range = 2.0;
    let barWidth = 1.5;

    if (kind === "grunt") {
      mesh(MeshBuilder.CreateCylinder("e-top", { diameterTop: 0, diameterBottom: 1.05, height: 0.85, tessellation: 6 }, scene), bodyMat, 0, 0.42, 0);
      mesh(MeshBuilder.CreateCylinder("e-bottom", { diameterTop: 1.05, diameterBottom: 0, height: 0.85, tessellation: 6 }, scene), bodyMat, 0, -0.42, 0);
      mesh(MeshBuilder.CreateSphere("e-core", { diameter: 0.44, segments: 10 }, scene), accent, 0, 0, 0);
      for (const s of [-1, 1]) {
        const shard = mesh(MeshBuilder.CreateBox("e-shard", { width: 0.13, height: 0.46, depth: 0.13 }, scene), accent, s * 0.86, 0.08, 0);
        shard.rotation.z = s * 0.35;
      }
      hp = 30 + wave * 7;
      speed = 2.35 + Math.min(1.5, wave * 0.09);
      damage = 8 + Math.floor(wave * 0.5);
      barWidth = 1.5;
    } else if (kind === "brute") {
      baseScale = 1.5;
      mesh(MeshBuilder.CreateCylinder("e-top", { diameterTop: 0, diameterBottom: 1.15, height: 0.95, tessellation: 6 }, scene), bodyMat, 0, 0.45, 0);
      mesh(MeshBuilder.CreateCylinder("e-bottom", { diameterTop: 1.15, diameterBottom: 0, height: 0.95, tessellation: 6 }, scene), bodyMat, 0, -0.45, 0);
      mesh(MeshBuilder.CreateSphere("e-core", { diameter: 0.56, segments: 10 }, scene), accent, 0, 0, 0);
      for (const s of [-1, 1]) {
        const shard = mesh(MeshBuilder.CreateBox("e-shard", { width: 0.16, height: 0.62, depth: 0.16 }, scene), accent, s * 0.95, 0.1, 0);
        shard.rotation.z = s * 0.4;
      }
      hp = 76 + wave * 10;
      speed = 1.75 + Math.min(0.9, wave * 0.05);
      damage = 14 + Math.floor(wave * 0.6);
      radius = 1.15;
      range = 2.6;
      barWidth = 2.1;
    } else {
      baseScale = 1.15;
      mesh(MeshBuilder.CreateSphere("e-body", { diameter: 2.0, segments: 14 }, scene), bodyMat, 0, 0, 0);
      mesh(MeshBuilder.CreateSphere("e-core", { diameter: 1.02, segments: 12 }, scene), accent, 0, 0, 0);
      const ringA = mesh(MeshBuilder.CreateTorus("e-ring-a", { diameter: 3.3, thickness: 0.12, tessellation: 40 }, scene), accent, 0, 0, 0);
      ringA.rotation.x = Math.PI / 2;
      ringA.rotation.z = 0.35;
      const ringB = mesh(MeshBuilder.CreateTorus("e-ring-b", { diameter: 3.9, thickness: 0.07, tessellation: 40 }, scene), accent, 0, 0, 0);
      ringB.rotation.x = Math.PI / 2.4;
      ringB.rotation.z = -0.5;
      for (let i = 0; i < 4; i++) {
        const sa = (i / 4) * TAU;
        mesh(MeshBuilder.CreateBox("e-shard", { width: 0.18, height: 0.62, depth: 0.18 }, scene), accent, Math.cos(sa) * 1.75, 0.1, Math.sin(sa) * 1.75);
      }
      hp = 250 + wave * 46;
      speed = 2.05;
      damage = 16 + Math.floor(wave * 0.5);
      radius = 1.7;
      range = 3.1;
      barWidth = 3.6;
    }

    const barTex = makeTexture(scene, `enemy-bar-${id}`, 128, 16, () => undefined);
    const barMat = std(`enemy-bar-mat-${id}`, [0.15, 0.15, 0.2], [1, 1, 1]);
    barMat.disableLighting = true;
    barMat.diffuseTexture = barTex;
    barMat.emissiveTexture = barTex;
    barMat.specularColor = new Color3(0, 0, 0);
    const bar = MeshBuilder.CreatePlane(`enemy-bar-${id}`, { width: barWidth, height: barWidth * 0.11 }, scene);
    bar.material = barMat;
    bar.billboardMode = Mesh.BILLBOARDMODE_ALL;
    bar.isPickable = false;
    bar.applyFog = false;

    const e: Enemy = {
      kind,
      root,
      spinner,
      accent,
      baseEmissive: new Color3(...accentEmissive),
      bar,
      barMat,
      barTex,
      barY: kind === "boss" ? 2.55 : kind === "brute" ? 1.95 : 1.5,
      hp,
      maxHp: hp,
      speed,
      damage,
      radius,
      range,
      attackCd: 0.6,
      spawnT: 0.7,
      hitT: 0,
      deathT: 0.4,
      lunge: 0,
      dead: false,
      gone: false,
      bob: Math.random() * TAU,
      spin: kind === "boss" ? 0.7 : 1.6 + Math.random(),
      baseScale,
      baseY: kind === "boss" ? 1.95 : kind === "brute" ? 1.55 : 1.2,
      knock: new Vector3(),
      bossCd: 3.5,
      bossTele: 0,
    };
    drawEnemyBar(e);
    return e;
  }

  function destroyEnemy(e: Enemy): void {
    e.root.dispose(false, true);
    e.bar?.dispose();
    e.barTex?.dispose();
    e.barMat?.dispose();
    e.accent.dispose();
    e.gone = true;
  }

  /* ---------------- game state ---------------- */
  const G = {
    mode: "ready" as "ready" | "playing" | "paused" | "over",
    time: 0,
    quality: opts.quality as ArenaQuality,
    muted: opts.muted,
    upgrades: { ...opts.upgrades } as ArenaUpgrades,
    hp: 100,
    maxHp: 100,
    energy: 0,
    wave: 0,
    score: 0,
    kills: 0,
    combo: 0,
    comboTimer: 0,
    enemies: [] as Enemy[],
    spawnQueue: 0,
    spawnTimer: 0,
    bossPending: false,
    interWave: 0,
    attackT: 0,
    attackCd: 0,
    swingSide: 1,
    swingCount: 0,
    dashT: 0,
    dashCd: 0,
    dashDir: new Vector3(0, 0, 1),
    invuln: 0,
    facing: Math.PI,
    walkT: 0,
    shake: 0,
    cameraSnap: true,
  };

  function currentHud(): ArenaHud {
    return {
      hp: Math.max(0, Math.ceil(G.hp)),
      maxHp: G.maxHp,
      energy: Math.floor(G.energy),
      wave: G.wave,
      score: Math.floor(G.score),
      combo: G.combo,
      enemies: G.enemies.filter((e) => !e.dead).length + G.spawnQueue,
      dashPct: Math.round(clamp(1 - G.dashCd / DASH_CD, 0, 1) * 100),
    };
  }

  function applyUpgradeStats(refill: boolean): void {
    G.upgrades = { ...G.upgrades };
    const nextMax = 100 + 20 * G.upgrades.vitality;
    const wasFull = G.hp >= G.maxHp;
    G.maxHp = nextMax;
    if (refill || wasFull) G.hp = nextMax;
    else G.hp = Math.min(G.hp, nextMax);
  }
  applyUpgradeStats(true);

  function startWave(n: number): void {
    G.wave = n;
    const boss = n % 3 === 0;
    G.bossPending = boss;
    G.spawnQueue = boss ? 2 + Math.min(4, Math.floor(n / 3)) : 3 + Math.min(9, n);
    G.spawnTimer = 0.35;
    opts.onWave(n, boss);
  }

  function resetRun(): void {
    for (const e of G.enemies) destroyEnemy(e);
    G.enemies = [];
    G.attackT = 0;
    G.attackCd = 0;
    G.combo = 0;
    G.comboTimer = 0;
    G.swingCount = 0;
    G.dashT = 0;
    G.dashCd = 0;
    G.invuln = 1;
    G.energy = 0;
    G.wave = 0;
    G.score = 0;
    G.kills = 0;
    G.spawnQueue = 0;
    G.spawnTimer = 0;
    G.bossPending = false;
    G.interWave = 0;
    G.shake = 0;
    G.facing = Math.PI;
    G.mode = "playing";
    G.cameraSnap = true;
    playerRoot.position.set(0, 0, 4);
    playerRoot.rotation.y = Math.PI;
    applyUpgradeStats(true);
    G.hp = G.maxHp;
    press.attack = false;
    press.dash = false;
    press.ult = false;
    slashArc.isVisible = false;
    startWave(1);
    opts.onHud(currentHud());
  }

  function endRun(): void {
    if (G.mode !== "playing") return;
    G.mode = "over";
    G.attackT = 0;
    G.dashT = 0;
    slashArc.isVisible = false;
    const score = Math.floor(G.score);
    const result: ArenaResult = { score, wave: G.wave, kills: G.kills, cores: arenaCoresEarned(score, G.wave) };
    opts.onHud(currentHud());
    opts.onOver(result);
  }

  /* ---------------- sound (synthesised, no files) ---------------- */
  let audio: AudioContext | null = null;
  type SfxKind = "slash" | "hit" | "kill" | "dash" | "ult" | "hurt" | "wave" | "charge" | "boom";
  function playSfx(kind: SfxKind): void {
    if (G.muted) return;
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      if (!audio) audio = new Ctor();
      if (audio.state === "suspended") void audio.resume().catch(() => undefined);
      const t = audio.currentTime;
      const table: Record<SfxKind, [OscillatorType, number, number, number]> = {
        slash: ["sawtooth", 880, 240, 0.11],
        hit: ["square", 180, 90, 0.09],
        kill: ["triangle", 520, 1040, 0.16],
        dash: ["sine", 320, 960, 0.14],
        ult: ["sawtooth", 120, 42, 0.6],
        hurt: ["square", 150, 70, 0.2],
        wave: ["triangle", 440, 880, 0.35],
        charge: ["sine", 180, 420, 0.4],
        boom: ["sawtooth", 90, 34, 0.5],
      };
      const [type, f0, f1, dur] = table[kind];
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      const loud = kind === "ult" || kind === "boom" ? 0.11 : 0.065;
      gain.gain.setValueAtTime(loud, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    } catch {
      /* sound is optional */
    }
  }

  /* ---------------- combat ---------------- */
  function killEnemy(e: Enemy): void {
    if (e.dead) return;
    e.dead = true;
    e.hp = 0;
    e.deathT = 0.4;
    G.kills += 1;
    G.score += e.kind === "boss" ? 420 + G.wave * 40 : e.kind === "brute" ? 95 : 45;
    G.energy = Math.min(100, G.energy + 5);
    if (e.bar) e.bar.isVisible = false;
    const px = e.root.position.x;
    const pz = e.root.position.z;
    spawnBurst(px, e.root.position.y, pz, e.kind === "boss" ? "gold" : "pink", e.kind === "boss" ? 16 : 7);
    triggerRing(px, pz, e.kind === "boss" ? new Color3(1, 0.72, 0.28) : new Color3(1, 0.3, 0.72), e.kind === "boss" ? 8 : 3, 0.45);
    if (e.kind === "boss") {
      G.shake = Math.max(G.shake, 1);
      playSfx("boom");
    } else {
      G.shake = Math.max(G.shake, 0.25);
      playSfx("kill");
    }
  }

  function hitEnemy(e: Enemy, dmg: number, nx: number, nz: number): void {
    if (e.dead) return;
    e.hp -= dmg;
    e.hitT = 0.2;
    e.knock.set(nx * 7, 0, nz * 7);
    drawEnemyBar(e);
    spawnBurst(e.root.position.x, e.root.position.y + 0.1, e.root.position.z, "pink", 4);
    if (e.hp <= 0) killEnemy(e);
  }

  function hurtPlayer(dmg: number, nx: number, nz: number): void {
    if (G.mode !== "playing" || G.invuln > 0) return;
    G.hp = Math.max(0, G.hp - dmg);
    G.invuln = 0.65;
    G.shake = Math.max(G.shake, 0.6);
    playerRoot.position.x += nx * 1.5;
    playerRoot.position.z += nz * 1.5;
    opts.onHurt();
    playSfx("hurt");
    if (G.hp <= 0) endRun();
  }

  function doAttack(): void {
    G.attackCd = ATTACK_CD;
    G.attackT = ATTACK_DUR;
    G.swingSide = G.swingCount % 2 === 0 ? 1 : -1;
    G.swingCount += 1;
    playSfx("slash");
    const pos = playerRoot.position;
    const fx = Math.sin(playerRoot.rotation.y);
    const fz = Math.cos(playerRoot.rotation.y);
    const base = 20 * (1 + 0.15 * G.upgrades.damage);
    const chainMul = 1 + Math.min(0.5, G.combo * 0.05);
    let landed = 0;
    for (const e of G.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      const dx = e.root.position.x - pos.x;
      const dz = e.root.position.z - pos.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      if (dist > 3.7 + e.radius * 0.7) continue;
      const dot = (dx / dist) * fx + (dz / dist) * fz;
      if (dot < 0.02) continue;
      landed += 1;
      hitEnemy(e, base * chainMul, dx / dist, dz / dist);
    }
    if (landed > 0) {
      G.combo += landed;
      G.comboTimer = 1.9;
      G.energy = Math.min(100, G.energy + 7 * (1 + 0.2 * G.upgrades.focus) * Math.min(2, landed));
      G.score += (12 + G.wave * 2) * landed;
      G.shake = Math.max(G.shake, 0.2);
      playSfx("hit");
    }
  }

  function doDash(ix: number, iz: number): void {
    const dx = ix !== 0 || iz !== 0 ? ix : Math.sin(playerRoot.rotation.y);
    const dz = ix !== 0 || iz !== 0 ? iz : Math.cos(playerRoot.rotation.y);
    const len = Math.hypot(dx, dz) || 1;
    G.dashDir.set(dx / len, 0, dz / len);
    G.dashT = 0.17;
    G.dashCd = DASH_CD;
    G.invuln = Math.max(G.invuln, 0.38);
    G.energy = Math.min(100, G.energy + 3);
    triggerRing(playerRoot.position.x, playerRoot.position.z, new Color3(0.3, 0.92, 1), 2.4, 0.3);
    spawnBurst(playerRoot.position.x, 1.1, playerRoot.position.z, "cyan", 4);
    playSfx("dash");
  }

  function doUlt(): void {
    G.energy = 0;
    G.shake = Math.max(G.shake, 0.9);
    playSfx("ult");
    const pos = playerRoot.position;
    triggerRing(pos.x, pos.z, new Color3(0.3, 0.95, 1), 12, 0.65);
    triggerRing(pos.x, pos.z, new Color3(1, 0.28, 0.75), 9, 0.5);
    spawnBurst(pos.x, 1.3, pos.z, "cyan", 16);
    const base = 85 * (1 + 0.15 * G.upgrades.damage);
    for (const e of G.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      const dx = e.root.position.x - pos.x;
      const dz = e.root.position.z - pos.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      if (dist > 9.5) continue;
      hitEnemy(e, base, dx / dist, dz / dist);
    }
  }

  /* ---------------- input ---------------- */
  const keys = new Set<string>();
  const press = { attack: false, dash: false, ult: false };
  const touchKeys: Record<string, string> = { up: "TouchUp", down: "TouchDown", left: "TouchLeft", right: "TouchRight" };

  function togglePause(): void {
    if (G.mode === "playing") {
      G.mode = "paused";
      opts.onPauseChange(true);
    } else if (G.mode === "paused") {
      G.mode = "playing";
      opts.onPauseChange(false);
    }
  }

  function onKeyDown(ev: KeyboardEvent): void {
    const target = ev.target as HTMLElement | null;
    if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
    const code = ev.code;
    const onControl = Boolean(target && (target.tagName === "BUTTON" || target.tagName === "A"));
    // Outside a live run, Space and Enter must activate a focused button or link.
    if (onControl && (code === "Space" || code === "Enter") && G.mode !== "playing") return;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(code)) ev.preventDefault();
    if (code === "Escape" || code === "KeyP") {
      if (!ev.repeat) togglePause();
      return;
    }
    if (ev.repeat) return;
    keys.add(code);
    if (G.mode !== "playing") return;
    if (code === "KeyJ" || code === "Space") press.attack = true;
    if (code === "KeyK" || code === "ShiftLeft" || code === "ShiftRight") press.dash = true;
    if (code === "KeyL" || code === "KeyQ") press.ult = true;
  }
  function onKeyUp(ev: KeyboardEvent): void {
    keys.delete(ev.code);
  }
  function onBlur(): void {
    keys.clear();
  }
  function onVisibility(): void {
    if (document.hidden && G.mode === "playing") togglePause();
  }
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  document.addEventListener("visibilitychange", onVisibility);

  /* ---------------- update loops ---------------- */
  function updateAmbient(dt: number): void {
    for (const m of motes) {
      m.mesh.position.x = m.base.x + Math.sin(G.time * 0.35 + m.phase) * 1.3;
      m.mesh.position.y = m.base.y + Math.sin(G.time * 0.8 + m.phase) * 0.55;
      m.mesh.position.z = m.base.z + Math.cos(G.time * 0.3 + m.phase) * 1.1;
    }
    for (const s of sparks) {
      if (!s.mesh.isVisible) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.isVisible = false;
        continue;
      }
      s.vel.y -= 9 * dt;
      s.mesh.position.addInPlace(s.vel.scale(dt));
      const k = Math.max(0.05, s.life / s.max);
      s.mesh.scaling.setAll(k);
      if (s.mesh.position.y < 0.08) {
        s.mesh.position.y = 0.08;
        s.vel.y = Math.abs(s.vel.y) * 0.35;
      }
    }
    for (const fx of ringsFx) {
      if (!fx.mesh.isVisible) continue;
      fx.life -= dt;
      if (fx.life <= 0) {
        fx.mesh.isVisible = false;
        continue;
      }
      const p = 1 - fx.life / fx.max;
      const s = fx.from + (fx.to - fx.from) * (1 - Math.pow(1 - p, 2));
      fx.mesh.scaling.setAll(s);
      fx.mat.alpha = 0.9 * (1 - p);
    }
    halo.rotation.z += dt * 1.3;
    if (G.mode !== "playing") {
      rig.position.y = 0.02 + Math.sin(G.time * 1.6) * 0.035;
      cape.rotation.x = 0.14 + Math.sin(G.time * 1.5) * 0.03;
      armR.rotation.x = -0.55;
      armR.rotation.y = 0.25;
      armR.rotation.z = -0.12;
      armL.rotation.x = -0.05;
      legL.rotation.x = 0;
      legR.rotation.x = 0;
    }
  }

  function updateGame(dt: number): void {
    const pos = playerRoot.position;
    G.invuln = Math.max(0, G.invuln - dt);
    G.dashCd = Math.max(0, G.dashCd - dt);
    G.attackCd = Math.max(0, G.attackCd - dt);
    G.shake = Math.max(0, G.shake - dt * 2.2);
    if (G.comboTimer > 0) {
      G.comboTimer -= dt;
      if (G.comboTimer <= 0) G.combo = 0;
    }

    const ixRaw = (keys.has("KeyD") || keys.has("ArrowRight") || keys.has("TouchRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") || keys.has("TouchLeft") ? 1 : 0);
    const izRaw = (keys.has("KeyS") || keys.has("ArrowDown") || keys.has("TouchDown") ? 1 : 0) - (keys.has("KeyW") || keys.has("ArrowUp") || keys.has("TouchUp") ? 1 : 0);
    const len = Math.hypot(ixRaw, izRaw) || 1;
    const ix = ixRaw / len;
    const iz = izRaw / len;
    const moving = ixRaw !== 0 || izRaw !== 0;

    if (G.dashT > 0) {
      G.dashT -= dt;
      pos.x += G.dashDir.x * 46 * dt;
      pos.z += G.dashDir.z * 46 * dt;
      if (Math.random() < 0.7) spawnSpark(pos.x, 1.1, pos.z, "cyan", 0.25, 2);
    } else if (moving) {
      G.facing = Math.atan2(ix, iz);
      pos.x += ix * 9.6 * dt;
      pos.z += iz * 9.6 * dt;
      G.walkT += dt;
    }
    const pr = Math.hypot(pos.x, pos.z);
    if (pr > ARENA_R) {
      pos.x *= ARENA_R / pr;
      pos.z *= ARENA_R / pr;
    }
    playerRoot.rotation.y = angleTowards(playerRoot.rotation.y, G.facing, dt * 16);

    if (press.attack) {
      press.attack = false;
      if (G.attackCd <= 0 && G.dashT <= 0) doAttack();
    }
    if (press.dash) {
      press.dash = false;
      if (G.dashCd <= 0) doDash(ixRaw, izRaw);
    }
    if (press.ult) {
      press.ult = false;
      if (G.energy >= 100) doUlt();
    }

    // Player animation
    if (G.attackT > 0) {
      G.attackT -= dt;
      const p = 1 - Math.max(0, G.attackT) / ATTACK_DUR;
      const side = G.swingSide;
      armR.rotation.x = -1.25;
      armR.rotation.y = side * (1.9 - 3.8 * p);
      armR.rotation.z = 0;
      slashArc.isVisible = true;
      slashArc.rotation.y = side * (1.0 - 2.0 * p);
      slashArc.scaling.setAll(0.82 + 0.32 * Math.sin(p * Math.PI));
      slashMat.alpha = 0.9 * Math.sin(p * Math.PI);
    } else {
      armR.rotation.x = -0.55 + Math.sin(G.time * 1.8) * 0.03;
      armR.rotation.y = 0.25;
      armR.rotation.z = -0.12;
      slashArc.isVisible = false;
    }
    if (G.dashT > 0) {
      rig.rotation.x = 0.35;
      legL.rotation.x = 0.55;
      legR.rotation.x = -0.45;
      armL.rotation.x = 0.45;
    } else if (moving) {
      rig.rotation.x = 0.1;
      const sw = Math.sin(G.walkT * 12);
      legL.rotation.x = sw * 0.65;
      legR.rotation.x = -sw * 0.65;
      armL.rotation.x = -sw * 0.5 - 0.05;
      armL.rotation.z = 0.1;
      rig.position.y = Math.abs(Math.sin(G.walkT * 12)) * 0.07;
      cape.rotation.x = 0.55 + Math.sin(G.walkT * 9) * 0.08;
    } else {
      rig.rotation.x = 0;
      legL.rotation.x = 0;
      legR.rotation.x = 0;
      armL.rotation.x = -0.05 + Math.sin(G.time * 1.6) * 0.03;
      armL.rotation.z = 0.08;
      rig.position.y = 0.02 + Math.sin(G.time * 1.6) * 0.035;
      cape.rotation.x = 0.14 + Math.sin(G.time * 1.5) * 0.03;
    }
    if (G.invuln > 0 && Math.floor(G.invuln * 14) % 2 === 0) {
      capeMat.alpha = 0.5;
    } else {
      capeMat.alpha = 0.86;
    }

    // Wave spawning
    if (G.spawnQueue > 0) {
      G.spawnTimer -= dt;
      const aliveNow = G.enemies.filter((e) => !e.dead).length;
      if (G.spawnTimer <= 0 && aliveNow < 14) {
        let kind: EnemyKind = "grunt";
        if (G.bossPending) {
          kind = "boss";
          G.bossPending = false;
        } else if (G.wave >= 2 && Math.random() < 0.28) {
          kind = "brute";
        }
        G.enemies.push(createEnemy(kind, G.wave));
        G.spawnQueue -= 1;
        G.spawnTimer = kind === "boss" ? 1.1 : 0.5;
      }
    }
    const alive = G.enemies.filter((e) => !e.dead);
    if (G.spawnQueue === 0 && alive.length === 0) {
      if (G.interWave <= 0) {
        G.interWave = 2.0;
        G.hp = Math.min(G.maxHp, G.hp + 12);
        G.energy = Math.min(100, G.energy + 10);
        G.score += 80 * G.wave;
        triggerRing(pos.x, pos.z, new Color3(1, 0.75, 0.3), 6, 0.6);
        playSfx("wave");
      } else {
        G.interWave -= dt;
        if (G.interWave <= 0) startWave(G.wave + 1);
      }
    }

    // Enemies
    for (const e of G.enemies) {
      if (e.dead) {
        e.deathT -= dt;
        const s = Math.max(0.01, e.deathT / 0.4);
        e.root.scaling.setAll(e.baseScale * s);
        e.root.position.y = Math.max(0.1, e.baseY * s);
        if (e.deathT <= 0) destroyEnemy(e);
        continue;
      }
      if (e.spawnT > 0) {
        e.spawnT -= dt;
        const p = 1 - Math.max(0, e.spawnT) / 0.7;
        e.root.scaling.setAll(e.baseScale * (0.55 + 0.45 * p));
        e.root.position.y = 0.2 + (e.baseY - 0.2) * p;
        if (e.bar) e.bar.position.set(e.root.position.x, e.root.position.y + e.barY, e.root.position.z);
        continue;
      }
      if (G.mode !== "playing") {
        if (e.bar) e.bar.position.set(e.root.position.x, e.root.position.y + e.barY, e.root.position.z);
        continue;
      }

      const ex = e.root.position.x;
      const ez = e.root.position.z;
      const dx = pos.x - ex;
      const dz = pos.z - ez;
      const dist = Math.hypot(dx, dz) || 0.001;
      let sx = 0;
      let sz = 0;
      for (const o of G.enemies) {
        if (o === e || o.dead || o.spawnT > 0) continue;
        const ox = ex - o.root.position.x;
        const oz = ez - o.root.position.z;
        const od = Math.hypot(ox, oz);
        const min = (e.radius + o.radius) * 0.95;
        if (od > 0.001 && od < min) {
          sx += (ox / od) * (min - od);
          sz += (oz / od) * (min - od);
        }
      }
      e.root.position.x += e.knock.x * dt + sx * dt * 2.4;
      e.root.position.z += e.knock.z * dt + sz * dt * 2.4;
      e.knock.scaleInPlace(Math.max(0, 1 - dt * 9));
      e.attackCd = Math.max(0, e.attackCd - dt);
      e.hitT = Math.max(0, e.hitT - dt);
      e.lunge = Math.max(0, e.lunge - dt * 3.5);

      if (e.kind === "boss") {
        if (e.bossTele > 0) {
          e.bossTele -= dt;
          if (e.bossTele <= 0) {
            triggerRing(e.root.position.x, e.root.position.z, new Color3(1, 0.2, 0.3), 8.5, 0.45);
            G.shake = Math.max(G.shake, 0.6);
            playSfx("boom");
            if (dist < 8.2) hurtPlayer(20 + Math.floor(G.wave * 0.6), dx / dist, dz / dist);
            e.bossCd = 4.2 + Math.random() * 1.4;
            if (G.mode !== "playing") break;
          }
        } else {
          e.bossCd -= dt;
          if (e.bossCd <= 0 && dist < 11) {
            e.bossTele = 0.85;
            triggerRing(e.root.position.x, e.root.position.z, new Color3(1, 0.65, 0.2), 8.5, 0.85);
            playSfx("charge");
          }
        }
      }

      const stopAt = Math.max(1.0, e.range - 0.6);
      if (dist > stopAt && e.bossTele <= 0) {
        e.root.position.x += (dx / dist) * e.speed * dt;
        e.root.position.z += (dz / dist) * e.speed * dt;
      }
      if (dist <= e.range && e.attackCd <= 0 && e.bossTele <= 0) {
        e.attackCd = e.kind === "boss" ? 1.7 : 1.45;
        e.hitT = 0.001;
        e.lunge = 1;
        hurtPlayer(e.damage, dx / dist, dz / dist);
        if (G.mode !== "playing") break;
      }

      e.root.position.y = e.baseY + Math.sin(G.time * 2.1 + e.bob) * 0.14;
      e.spinner.rotation.y += dt * e.spin;
      const pulse = 1 + Math.max(0, e.hitT) * 0.7 + e.lunge * 0.14;
      e.root.scaling.setAll(e.baseScale * pulse);
      if (e.hitT > 0) e.accent.emissiveColor.set(e.baseEmissive.r * 2.4, e.baseEmissive.g * 2.4, e.baseEmissive.b * 2.4);
      else e.accent.emissiveColor.copyFrom(e.baseEmissive);
      const er = Math.hypot(e.root.position.x, e.root.position.z);
      if (er > 25.2) {
        e.root.position.x *= 25.2 / er;
        e.root.position.z *= 25.2 / er;
      }
      if (e.bar) e.bar.position.set(e.root.position.x, e.root.position.y + e.barY, e.root.position.z);
    }
    G.enemies = G.enemies.filter((e) => !e.gone);
  }

  function updateCamera(dt: number): void {
    const pos = playerRoot.position;
    if (G.mode === "ready") {
      const a = G.time * 0.22;
      camera.position.x = Math.sin(a) * 11.2;
      camera.position.y = 8.4 + Math.sin(G.time * 0.5) * 0.9;
      camera.position.z = Math.cos(a) * 11.2 + 1.9;
      camera.setTarget(new Vector3(0, 1.35, 1.6));
      return;
    }
    if (G.mode === "over" || G.mode === "paused") {
      if (G.mode === "over") {
        const a = G.time * 0.25;
        camera.position.x += (pos.x + Math.sin(a) * 8.8 - camera.position.x) * Math.min(1, dt * 2);
        camera.position.y += (7.2 - camera.position.y) * Math.min(1, dt * 2);
        camera.position.z += (pos.z + Math.cos(a) * 8.8 - camera.position.z) * Math.min(1, dt * 2);
        camera.setTarget(new Vector3(pos.x, 1.25, pos.z));
      }
      return;
    }
    const k = G.cameraSnap ? 1 : Math.min(1, dt * 4.5);
    const tx = pos.x * 0.72;
    const ty = 9.3;
    const tz = pos.z * 0.72 + 11.6;
    camera.position.x += (tx - camera.position.x) * k;
    camera.position.y += (ty - camera.position.y) * k;
    camera.position.z += (tz - camera.position.z) * k;
    G.cameraSnap = false;
    if (G.shake > 0.001) {
      camera.position.x += (Math.random() - 0.5) * G.shake * 0.9;
      camera.position.y += (Math.random() - 0.5) * G.shake * 0.7;
    }
    camera.setTarget(new Vector3(pos.x, 1.2, pos.z));
  }

  let publishT = 0;
  function publish(dt: number): void {
    publishT += dt;
    if (publishT < 0.08) return;
    publishT = 0;
    opts.onHud(currentHud());
  }

  const camera = new FreeCamera("camera", new Vector3(0, 8.4, 13.2), scene);
  camera.fov = 0.78;
  camera.minZ = 0.1;
  camera.maxZ = 260;
  camera.setTarget(new Vector3(0, 1.6, 2.2));

  function applyQuality(q: ArenaQuality): void {
    G.quality = q;
    engine.setHardwareScalingLevel(q === "high" ? 1 : q === "medium" ? 1.25 : 1.8);
    glow.intensity = q === "low" ? 0 : q === "medium" ? 0.6 : 0.8;
    dirLight.shadowEnabled = q !== "low";
    engine.resize();
  }
  applyQuality(opts.quality);

  function resize(): void {
    engine.resize();
  }
  window.addEventListener("resize", resize);

  let last = performance.now();
  engine.runRenderLoop(() => {
    const now = performance.now();
    const dt = clamp((now - last) / 1000, 0.001, 0.05);
    last = now;
    G.time += dt;
    if (G.mode === "playing") updateGame(dt);
    updateAmbient(dt);
    updateCamera(dt);
    publish(dt);
    scene.render();
  });
  opts.onHud(currentHud());

  return {
    start(): void {
      resetRun();
    },
    pause(): void {
      if (G.mode === "playing") togglePause();
    },
    resume(): void {
      if (G.mode === "paused") togglePause();
    },
    togglePause(): void {
      togglePause();
    },
    setQuality(q: ArenaQuality): void {
      applyQuality(q);
    },
    setMuted(m: boolean): void {
      G.muted = m;
    },
    setUpgrades(u: ArenaUpgrades): void {
      G.upgrades = { ...u };
      applyUpgradeStats(G.mode !== "playing" && G.mode !== "paused");
    },
    touch(action: ArenaTouchAction, down: boolean): void {
      if (action === "attack" || action === "dash" || action === "ult") {
        if (down && G.mode === "playing") press[action] = true;
        return;
      }
      const code = touchKeys[action];
      if (down) keys.add(code);
      else keys.delete(code);
    },
    dispose(): void {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      engine.stopRenderLoop();
      if (audio) {
        void audio.close().catch(() => undefined);
        audio = null;
      }
      scene.dispose();
      engine.dispose();
    },
  };
}

