import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import type { CityHandle, Collider, Poi } from "./city-types";
import type { FurniturePlacement } from "./furniture";
import type { DistrictDef } from "./defs";
import { buildNeonEnvironment } from "./textures";
import { buildCastFigure, type CastFigure } from "./cast";
import { buildInterior, interiorByKey, interiorNpcSpot, type InteriorInstance } from "./interiors";
import { interiorForSlot, npcsFor, slotAt, type NpcDef, type NpcPrompt, type NpcSlot } from "./npc-data";
import { DistrictAmbience } from "./audio";
import {
  QUALITY_INFO,
  WORLD_CHARACTERS,
  type CameraMode,
  type QualityLevel,
  type WorldEvent,
  type WorldSave,
  type WorldSettings,
} from "./types";

type VrmLike = {
  scene: THREE.Group;
  update(dt: number): void;
  humanoid?: { getNormalizedBoneNode(name: string): THREE.Object3D | null };
  expressionManager?: { setValue(name: string, weight: number): void };
  lookAt?: { target?: THREE.Object3D | null };
};

type BoneSet = {
  hips: THREE.Object3D | null;
  spine: THREE.Object3D | null;
  chest: THREE.Object3D | null;
  neck: THREE.Object3D | null;
  head: THREE.Object3D | null;
  leftUpperArm: THREE.Object3D | null;
  rightUpperArm: THREE.Object3D | null;
  leftLowerArm: THREE.Object3D | null;
  rightLowerArm: THREE.Object3D | null;
  leftUpperLeg: THREE.Object3D | null;
  rightUpperLeg: THREE.Object3D | null;
  leftLowerLeg: THREE.Object3D | null;
  rightLowerLeg: THREE.Object3D | null;
  leftFoot: THREE.Object3D | null;
  rightFoot: THREE.Object3D | null;
};

type Base = { x: number; y: number; z: number };
type NpcRuntime = {
  def: NpcDef;
  fig: CastFigure;
  slot: NpcSlot;
  phase: number;
  /** Current street or room position and the waypoints left to walk. */
  x: number;
  z: number;
  yaw: number;
  path: { x: number; z: number }[];
};
type InsideState = {
  inst: InteriorInstance;
  name: string;
  pois: Poi[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  colliders: Collider[];
};
type BoneBase = Partial<Record<keyof BoneSet, Base>>;

const GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uTint: { value: new THREE.Vector3(1, 1, 1) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uResolution; uniform vec3 uTint; varying vec2 vUv;
    void main(){
      vec2 d = vUv - 0.5;
      float r2 = dot(d, d);
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + d * 0.0018).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - d * 0.0018).b;
      col *= smoothstep(1.05, 0.28, r2 * 1.9);
      float n = fract(sin(dot(vUv * uResolution + uTime, vec2(12.9898, 78.233))) * 43758.5453);
      col += (n - 0.5) * 0.02;
      gl_FragColor = vec4(col * uTint, 1.0);
    }`,
};

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}

function lerpAngle(a: number, b: number, t: number) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function damp(current: number, target: number, lambda: number, dt: number) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export class WorldEngine {
  private canvas: HTMLCanvasElement;
  private emit: (event: WorldEvent) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private bloomBase: number;
  private grade: ShaderPass;
  private clock = new THREE.Clock();
  private city: CityHandle;
  private env: THREE.Texture;
  private def: DistrictDef;
  private ambience: DistrictAmbience;
  private disposed = false;
  private raf = 0;
  private started = false;
  private paused = false;
  private time = 0;
  private playtime = 0;
  private frames = 0;
  private fpsTime = 0;
  private fps = 60;
  private hudTime = 0;
  private photoCount = 0;

  // settings + save
  private settings: WorldSettings;
  private characterId: string;
  private collected: Set<number>;
  private visited: Set<string>;

  // player
  private pos = new THREE.Vector3(0, 0, 10);
  private groundY = 0;
  private jumpY = 0;
  private vy = 0;
  private onGround = true;
  private jumpRequested = false;
  private facing = Math.PI;
  private moveSpeed = 0;
  private moveBlend = 0;
  private walkPhase = 0;
  private keys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private touchSprint = false;

  // camera
  private camYaw = 0;
  private camPitch = 0.2;
  private camDist = 5.4;
  private camPos = new THREE.Vector3(0, 2.9, 15.6);
  private camMode: CameraMode = "third";
  private cinematic = false;
  private dragging = false;
  private lastPointer = { x: 0, y: 0 };
  private pointerId: number | null = null;

  // avatar
  private avatarRoot = new THREE.Group();
  private vrm: VrmLike | null = null;
  private bones: BoneSet | null = null;
  private boneBase: BoneBase = {};
  private loadToken = 0;
  private blinkTimer = 2;
  private blinkValue = 0;
  private errorToastShown = false;

  // proximity
  private nearPoi: Poi | null = null;
  private nearNpc: NpcRuntime | null = null;
  private promptedNpc: NpcRuntime | null = null;
  private npcPrimary = false;
  private keyLight: THREE.PointLight;

  // residents + walk-in interiors
  private npcs: NpcRuntime[] = [];
  private npcGroup = new THREE.Group();
  private indoorNpcs: NpcRuntime[] = [];
  private indoorGroup = new THREE.Group();
  private hour = -1;
  private hourOverride: number | null = null;
  private inside: InsideState | null = null;
  private streetReturn = new THREE.Vector3();
  private interiorCache = new Map<string, InteriorInstance>();

  private removeListeners: (() => void)[] = [];

  constructor(canvas: HTMLCanvasElement, save: WorldSave, emit: (event: WorldEvent) => void, def: DistrictDef) {
    this.canvas = canvas;
    this.emit = emit;
    this.def = def;
    this.ambience = new DistrictAmbience(def.ambience);
    this.settings = { ...save.settings };
    this.characterId = save.characterId || WORLD_CHARACTERS[0].id;
    this.collected = new Set(save.shards ?? []);
    this.visited = new Set(save.visited ?? []);
    this.camMode = this.settings.cameraMode;
    this.camYaw = save.yaw ?? 0;
    const bounds = def.bounds;
    this.pos.set(clamp(save.x ?? def.spawn.x, -bounds.xMax + 0.6, bounds.xMax - 0.6), 0, clamp(save.z ?? def.spawn.z, bounds.zMin, bounds.zMax));
    this.camPos.set(this.pos.x, 2.9, this.pos.z + this.camDist);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = def.palette.exposure;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(def.palette.bg);
    this.scene.fog = new THREE.FogExp2(def.palette.fog, def.palette.fogDensity);

    const width = Math.max(1, canvas.clientWidth || window.innerWidth);
    const height = Math.max(1, canvas.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.1, 700);
    this.camera.position.copy(this.camPos);

    this.env = buildNeonEnvironment(this.renderer);
    this.scene.environment = this.env;

    this.city = def.buildCity(this.scene, { shadows: this.settings.quality !== "low", furniture: save.furniture ?? [] });
    this.city.shards.forEach((s) => this.city.setShardCollected(s.id, this.collected.has(s.id)));

    this.npcGroup.name = "worlds-residents";
    this.scene.add(this.npcGroup);
    this.indoorGroup.name = "worlds-room-residents";
    this.indoorGroup.visible = false;
    this.scene.add(this.indoorGroup);
    this.buildNpcs();

    this.avatarRoot.position.copy(this.pos);
    this.avatarRoot.rotation.y = this.facing;
    this.scene.add(this.avatarRoot);

    // Soft key light that follows the camera so the avatar keeps its own colours
    // against the dark street. It is not part of the bloom pass.
    this.keyLight = new THREE.PointLight(def.palette.keyLight, def.palette.keyLightIntensity, 13, 1.8);
    this.keyLight.position.set(this.pos.x, 3.6, this.pos.z + 4);
    this.scene.add(this.keyLight);

    // post-processing
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(width, height), def.palette.bloomStrength, def.palette.bloomRadius, def.palette.bloomThreshold);
    this.bloomBase = def.palette.bloomStrength;
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GRADE_SHADER);
    (this.grade.uniforms.uTint.value as THREE.Vector3).set(def.gradeTint[0], def.gradeTint[1], def.gradeTint[2]);
    this.composer.addPass(this.grade);

    this.applyQuality(this.settings.quality, false);
    this.resize();
    this.bindEvents();

    emit({ type: "loading", progress: 0.05, label: def.loadingLabel });
    // Let the first frame paint before the avatar starts loading.
    requestAnimationFrame(() => {
      if (!this.disposed) void this.loadCharacter(this.characterId);
    });
  }

  /* ------------------------------------------------------------------ */
  /* public controls                                                     */
  /* ------------------------------------------------------------------ */

  start() {
    if (this.started || this.disposed) return;
    this.started = true;
    this.clock.start();
    this.loop();
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    if (!paused) this.clock.getDelta();
  }

  setMove(x: number, y: number) {
    this.touchMove.x = clamp(x, -1, 1);
    this.touchMove.y = clamp(y, -1, 1);
    if (this.cinematic && Math.hypot(x, y) > 0.2) this.setCinematic(false);
  }

  setSprint(on: boolean) {
    this.touchSprint = on;
  }

  requestJump() {
    this.jumpRequested = true;
  }

  requestInteract() {
    if (this.paused) return;
    // Whichever is closer wins: a resident or a place of interest. This keeps a shop usable
    // even when a resident is standing next to its counter.
    if (this.nearNpc && (this.npcPrimary || !this.nearPoi)) {
      this.emit({ type: "talk", npcId: this.nearNpc.def.id });
      return;
    }
    if (this.nearPoi) {
      if (this.nearPoi.kind === "enter" && this.nearPoi.interior) {
        this.enterInterior(this.nearPoi.interior);
        return;
      }
      if (this.nearPoi.kind === "exit") {
        this.exitInterior();
        return;
      }
      this.emit({ type: "interact", poi: this.nearPoi });
      return;
    }
    if (this.nearNpc) this.emit({ type: "talk", npcId: this.nearNpc.def.id });
  }

  /* ------------------------------------------------------------------ */
  /* residents + walk-in interiors                                       */
  /* ------------------------------------------------------------------ */

  private promptFor(npc: NpcRuntime): NpcPrompt {
    return {
      id: npc.def.id,
      name: npc.def.name,
      role: npc.def.role,
      colour: npc.def.colour,
      activity: npc.slot.activity,
      place: npc.slot.place,
      moving: npc.path.length > 0,
    };
  }

  private npcLift(x: number): number {
    const b = this.def.bounds;
    return Math.abs(x) > b.sidewalkX ? b.sidewalkLift : 0;
  }

  /** Local clock hour, or the hour set by the QA hook. */
  private localHour(): number {
    return this.hourOverride ?? new Date().getHours();
  }

  private addNpcRing(fig: CastFigure, colour: string) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.62, 36),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(colour), transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    fig.scene.add(ring);
  }

  private buildNpcs() {
    this.hour = this.localHour();
    const defs = npcsFor(this.def.id);
    defs.forEach((def, i) => {
      try {
        const fig = buildCastFigure(def.look, { npc: true, phase: i * 1.7 });
        const slot = slotAt(def, this.hour);
        fig.scene.position.set(slot.x, this.npcLift(slot.x), slot.z);
        // Face the middle of the district, with a small personal angle.
        const yaw = Math.atan2(this.def.center.x - slot.x, this.def.center.z - slot.z) + (i % 2 ? 0.4 : -0.4);
        fig.scene.rotation.y = yaw;
        this.addNpcRing(fig, def.colour);
        this.npcGroup.add(fig.scene);
        this.npcs.push({ def, fig, slot, phase: i * 1.7, x: slot.x, z: slot.z, yaw, path: [] });
      } catch {
        /* a resident that fails to build is skipped; the rest still appear */
      }
    });
  }

  /**
   * Simple street path from the current point to a spot: step onto the curb-side
   * lane of the target side, walk along the street, then step across to the spot.
   * Open terraces (Loft, Aetherveil) walk straight.
   */
  private streetPath(fx: number, fz: number, tx: number, tz: number): { x: number; z: number }[] {
    const b = this.def.bounds;
    const out: { x: number; z: number }[] = [];
    if (b.sidewalkX < 50) {
      const lane = Math.min(b.xMax - 0.9, b.sidewalkX + 1.0) * (tx >= 0 ? 1 : -1);
      if (Math.abs(fx - lane) > 0.05) out.push({ x: lane, z: fz });
      if (Math.abs(fz - tz) > 0.05) out.push({ x: lane, z: tz });
    }
    out.push({ x: tx, z: tz });
    return out;
  }

  /** The hour changed: give every resident with a new slot a walking path to it. */
  private transitionNpcs(hour: number) {
    for (const npc of this.npcs) {
      const next = slotAt(npc.def, hour);
      if (next === npc.slot) continue;
      npc.slot = next;
      npc.path = this.streetPath(npc.x, npc.z, next.x, next.z);
      // The player may be standing next to this resident: push the new activity and place.
      if (this.promptedNpc === npc) this.promptedNpc = null;
    }
    if (this.inside) {
      // Residents of this room follow the new hour too: rebuild who is inside and clear a stale prompt.
      this.buildIndoorNpcs(this.inside.inst.def.key);
      this.nearNpc = null;
      this.promptedNpc = null;
      this.npcPrimary = false;
      this.emit({ type: "npc", npc: null });
    }
  }

  private clearIndoorNpcs() {
    for (const npc of this.indoorNpcs) {
      this.indoorGroup.remove(npc.fig.scene);
      npc.fig.dispose();
    }
    this.indoorNpcs = [];
    this.indoorGroup.visible = false;
  }

  /** Put the residents whose schedule says they are in this room inside the room. */
  private buildIndoorNpcs(key: string) {
    this.clearIndoorNpcs();
    const hour = this.localHour();
    const inst = this.inside?.inst;
    const defs = npcsFor(this.def.id).filter((d) => interiorForSlot(slotAt(d, hour)) === key);
    defs.forEach((def, i) => {
      const spot = interiorNpcSpot(key, i);
      if (!spot) return;
      try {
        const fig = buildCastFigure(def.look, { npc: true, phase: i * 1.7 });
        fig.scene.position.set(spot.x, 0, spot.z);
        const faceX = inst ? inst.spawn.x : spot.x;
        const faceZ = inst ? inst.spawn.z : spot.z + 2;
        const yaw = Math.atan2(faceX - spot.x, faceZ - spot.z);
        fig.scene.rotation.y = yaw;
        this.addNpcRing(fig, def.colour);
        this.indoorGroup.add(fig.scene);
        this.indoorNpcs.push({ def, fig, slot: slotAt(def, hour), phase: i * 1.7, x: spot.x, z: spot.z, yaw, path: [] });
      } catch {
        /* skip a resident that fails to build */
      }
    });
    this.indoorGroup.visible = this.indoorNpcs.length > 0;
  }

  private updateNpcs(dt: number) {
    const hour = this.localHour();
    if (hour !== this.hour) {
      this.hour = hour;
      this.transitionNpcs(hour);
    }
    // Walking speed on the street in metres per second. Residents hold still while a panel is open.
    const speed = 3.6;
    const move = this.paused ? 0 : dt;
    for (const npc of this.npcs) {
      let step = speed * move;
      while (step > 0 && npc.path.length) {
        const wp = npc.path[0];
        const dx = wp.x - npc.x;
        const dz = wp.z - npc.z;
        const d = Math.hypot(dx, dz);
        if (d <= 0.001) {
          npc.path.shift();
          continue;
        }
        npc.yaw = Math.atan2(dx, dz);
        if (d <= step) {
          npc.x = wp.x;
          npc.z = wp.z;
          step -= d;
          npc.path.shift();
        } else {
          npc.x += (dx / d) * step;
          npc.z += (dz / d) * step;
          step = 0;
        }
      }
      const moving = npc.path.length > 0;
      const bob = moving ? Math.abs(Math.sin(this.time * 8 + npc.phase)) * 0.035 : 0;
      const scene = npc.fig.scene;
      scene.position.set(npc.x, this.npcLift(npc.x) + bob, npc.z);
      scene.rotation.y = lerpAngle(scene.rotation.y, npc.yaw, 1 - Math.exp(-9 * dt));
      npc.fig.update(dt);
    }
    for (const npc of this.indoorNpcs) npc.fig.update(dt);
  }

  /** Current residents with their spot and activity (used by the HUD and tests). */
  getNpcs(): (NpcPrompt & { x: number; z: number })[] {
    return this.npcs.map((n) => ({ ...this.promptFor(n), x: n.x, z: n.z }));
  }

  /** Residents inside the room you are in (empty on the street). */
  getIndoorNpcs(): (NpcPrompt & { x: number; z: number })[] {
    return this.indoorNpcs.map((n) => ({ ...this.promptFor(n), x: n.x, z: n.z }));
  }

  /** QA hook: set the local clock hour, or null to return to the real clock. */
  debugSetHour(hour: number | null) {
    if (hour === null) {
      this.hourOverride = null;
      return;
    }
    const h = ((Math.floor(hour) % 24) + 24) % 24;
    this.hourOverride = h;
    this.hour = h;
    this.transitionNpcs(h);
  }

  isInside(): string | null {
    return this.inside?.name ?? null;
  }

  /** Move the runner to a street point, or a floor point inside the current room (kept for quick travel and tests). */
  warpTo(x: number, z: number) {
    if (this.inside) {
      const b = this.inside.bounds;
      this.pos.set(clamp(x, b.minX, b.maxX), 0, clamp(z, b.minZ, b.maxZ));
    } else {
      const b = this.def.bounds;
      this.pos.set(clamp(x, -b.xMax, b.xMax), 0, clamp(z, b.zMin, b.zMax));
    }
    this.camPos.set(this.pos.x, 3.2, this.pos.z + this.camDist);
  }

  /** Step through an "enter" spot into its walk-in interior. */
  enterInterior(key: string) {
    if (this.inside || this.disposed) return;
    const idef = interiorByKey(key);
    if (!idef || idef.district !== this.def.id) return;
    let inst = this.interiorCache.get(key);
    if (!inst) {
      inst = buildInterior(idef);
      this.scene.add(inst.group);
      this.interiorCache.set(key, inst);
    }
    this.streetReturn.set(this.pos.x, 0, this.pos.z);
    inst.setVisible(true);
    this.inside = { inst, name: idef.name, pois: inst.pois, bounds: inst.bounds, colliders: inst.colliders };
    this.npcGroup.visible = false;
    this.city.setWeatherCount(0);
    this.buildIndoorNpcs(idef.key);
    this.pos.set(inst.spawn.x, 0, inst.spawn.z);
    this.groundY = 0;
    this.jumpY = 0;
    this.vy = 0;
    this.onGround = true;
    this.moveSpeed = 0;
    this.moveBlend = 0;
    this.nearPoi = null;
    this.nearNpc = null;
    this.promptedNpc = null;
    this.npcPrimary = false;
    this.emit({ type: "poi", poi: null });
    this.emit({ type: "npc", npc: null });
    this.emit({ type: "interior", name: idef.name });
    this.emit({ type: "toast", text: `Entered ${idef.name}` });
    this.camPos.set(this.pos.x, 2.9, this.pos.z + this.camDist);
    this.camera.position.copy(this.camPos);
  }

  /** Step back out to the street point where the player entered. */
  exitInterior() {
    if (!this.inside) return;
    const name = this.inside.name;
    this.inside.inst.setVisible(false);
    this.inside = null;
    this.clearIndoorNpcs();
    this.npcGroup.visible = true;
    this.city.setWeatherCount((QUALITY_INFO[this.settings.quality] ?? QUALITY_INFO.high).rain);
    this.pos.set(this.streetReturn.x, 0, this.streetReturn.z);
    this.groundY = 0;
    this.jumpY = 0;
    this.vy = 0;
    this.onGround = true;
    this.moveSpeed = 0;
    this.moveBlend = 0;
    this.nearPoi = null;
    this.nearNpc = null;
    this.promptedNpc = null;
    this.npcPrimary = false;
    this.emit({ type: "poi", poi: null });
    this.emit({ type: "npc", npc: null });
    this.emit({ type: "interior", name: null });
    this.emit({ type: "toast", text: `Left ${name}` });
    this.camPos.set(this.pos.x, 3.2, this.pos.z + this.camDist);
    this.camera.position.copy(this.camPos);
  }

  setCameraMode(mode: CameraMode) {
    this.camMode = mode;
    this.settings.cameraMode = mode;
    if (this.vrm) this.avatarRoot.visible = mode === "third";
    this.emit({ type: "camera", mode });
  }

  toggleCameraMode() {
    this.setCameraMode(this.camMode === "third" ? "first" : "third");
  }

  setCinematic(on: boolean) {
    this.cinematic = on;
    this.emit({ type: "toast", text: on ? "Cinematic camera on · press C or move to exit" : "Cinematic camera off" });
  }

  setQuality(quality: QualityLevel) {
    this.settings.quality = quality;
    this.applyQuality(quality, true);
    this.resize();
  }

  setSettings(settings: WorldSettings) {
    const prev = this.settings;
    this.settings = { ...settings };
    if (settings.cameraMode !== this.camMode) this.setCameraMode(settings.cameraMode);
    if (settings.quality !== prev.quality) this.setQuality(settings.quality);
    if (settings.soundOn !== prev.soundOn || settings.volume !== prev.volume) {
      if (settings.soundOn) this.startAudio(settings.volume);
      else this.stopAudio();
    }
    if (settings.reducedMotion && !prev.reducedMotion) this.camDist = Math.min(this.camDist, 5.4);
  }

  startAudio(volume: number) {
    this.ambience.start();
    this.ambience.setMuted(false);
    this.ambience.setVolume(volume);
  }

  stopAudio() {
    this.ambience.setMuted(true);
  }

  teleport(spot: string) {
    if (this.inside) this.exitInterior();
    const fallback = this.def.teleports[this.def.stops[0]?.key ?? ""] ?? {
      x: this.def.center.x,
      z: this.def.center.z,
      toast: this.def.resetToast,
    };
    const target = this.def.teleports[spot] ?? fallback;
    this.pos.set(target.x, 0, target.z);
    this.jumpY = 0;
    this.vy = 0;
    this.camPos.set(target.x, 3.2, target.z + this.camDist);
    this.emit({ type: "toast", text: target.toast });
  }

  /** Put the runner back on the district centre point (used by "return" in settings). */
  warpToCenter() {
    if (this.inside) this.exitInterior();
    const c = this.def.center;
    this.pos.set(c.x, 0, c.z);
    this.jumpY = 0;
    this.vy = 0;
    this.camPos.set(c.x, 3.2, c.z + this.camDist);
  }

  markVisited(id: string) {
    this.visited.add(id);
  }

  getShards(): number[] {
    return [...this.collected];
  }

  getPois(): Poi[] {
    return this.city.pois;
  }

  getShardPositions(): { id: number; x: number; z: number }[] {
    return this.city.shards.map((s) => ({ id: s.id, x: s.x, z: s.z }));
  }

  getSnapshot(): Partial<WorldSave> {
    const px = this.inside ? this.streetReturn.x : this.pos.x;
    const pz = this.inside ? this.streetReturn.z : this.pos.z;
    return {
      characterId: this.characterId,
      x: Number(px.toFixed(2)),
      z: Number(pz.toFixed(2)),
      yaw: Number(this.camYaw.toFixed(3)),
      shards: [...this.collected],
      visited: [...this.visited],
      playtimeSec: Math.round(this.playtime),
      photoCount: this.photoCount,
      settings: { ...this.settings },
    };
  }

  capturePhoto(): string | null {
    if (this.disposed) return null;
    try {
      this.composer.render();
      this.photoCount += 1;
      return this.renderer.domElement.toDataURL("image/jpeg", 0.92);
    } catch {
      return null;
    }
  }

  /** Rooftop Loft only: swap the rendered furniture after the save changes. */
  setFurniture(items: FurniturePlacement[]) {
    this.city.setFurniture?.(items);
  }

  async setCharacter(id: string) {
    if (!WORLD_CHARACTERS.some((c) => c.id === id)) return;
    this.characterId = id;
    await this.loadCharacter(id);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    for (const off of this.removeListeners) off();
    this.removeListeners = [];
    this.ambience.dispose();
    this.disposeAvatar();
    for (const npc of this.npcs) npc.fig.dispose();
    this.clearIndoorNpcs();
    this.scene.remove(this.indoorGroup);
    for (const inst of this.interiorCache.values()) {
      this.scene.remove(inst.group);
      inst.dispose();
    }
    this.interiorCache.clear();
    this.scene.remove(this.npcGroup);
    this.city.dispose();
    this.composer.dispose();
    this.env.dispose();
    this.renderer.dispose();
  }

  /* ------------------------------------------------------------------ */
  /* quality + resize                                                    */
  /* ------------------------------------------------------------------ */

  private applyQuality(quality: QualityLevel, notify: boolean) {
    const q = QUALITY_INFO[quality] ?? QUALITY_INFO.high;
    const pr = Math.min(window.devicePixelRatio || 1, q.pixelRatio);
    this.renderer.setPixelRatio(pr);
    this.bloom.enabled = q.bloom;
    this.bloomBase = q.bloomStrength;
    this.bloom.strength = q.bloomStrength;
    if (!this.inside) this.city.setWeatherCount(q.rain);
    const moon = this.scene.children.find((o) => (o as THREE.DirectionalLight).isDirectionalLight) as THREE.DirectionalLight | undefined;
    if (moon) moon.castShadow = q.shadows;
    if (notify) this.emit({ type: "toast", text: `Graphics: ${q.label} — ${q.note}` });
  }

  private resize() {
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.bloom.setSize(w, h);
    (this.grade.uniforms.uResolution.value as THREE.Vector2).set(w, h);
  }

  /* ------------------------------------------------------------------ */
  /* events                                                              */
  /* ------------------------------------------------------------------ */

  private bindEvents() {
    const on = <E extends Event>(target: EventTarget, name: string, fn: (ev: E) => void, options?: AddEventListenerOptions) => {
      const listener = fn as EventListener;
      target.addEventListener(name, listener, options);
      this.removeListeners.push(() => target.removeEventListener(name, listener, options));
    };

    on<Event>(window, "resize", () => this.resize());

    const isTyping = (ev: Event) => {
      const t = ev.target as HTMLElement | null;
      const tag = t?.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(t?.isContentEditable);
    };

    on<KeyboardEvent>(window, "keydown", (ev) => {
      if (isTyping(ev)) return;
      const key = ev.key.toLowerCase();
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift", " "].includes(key)) {
        if (this.cinematic && key !== "shift") this.setCinematic(false);
        if (this.paused && this.isOverlayOpen()) return;
      }
      this.keys.add(key);
      if (key === " " || key === "spacebar") {
        ev.preventDefault();
        if (!this.paused) this.jumpRequested = true;
      }
      if (key === "e" || key === "enter") {
        if (!this.paused) this.requestInteract();
      }
      if (key === "c") {
        // Do not flip the camera behind an open drawer or while the intro is up.
        if (!(this.paused && this.isOverlayOpen())) this.toggleCameraMode();
      }
    });
    on<KeyboardEvent>(window, "keyup", (ev) => {
      this.keys.delete(ev.key.toLowerCase());
    });
    on<Event>(window, "blur", () => this.keys.clear());

    on<PointerEvent>(this.canvas, "pointerdown", (ev) => {
      if (ev.button !== 0 && ev.pointerType === "mouse") return;
      this.dragging = true;
      this.pointerId = ev.pointerId;
      this.lastPointer = { x: ev.clientX, y: ev.clientY };
      try {
        this.canvas.setPointerCapture(ev.pointerId);
      } catch {
        /* ignore */
      }
    });
    on<PointerEvent>(this.canvas, "pointermove", (ev) => {
      if (!this.dragging || ev.pointerId !== this.pointerId) return;
      const dx = ev.clientX - this.lastPointer.x;
      const dy = ev.clientY - this.lastPointer.y;
      this.lastPointer = { x: ev.clientX, y: ev.clientY };
      this.camYaw -= dx * 0.0042;
      this.camPitch = clamp(this.camPitch + dy * 0.0032, -0.1, 0.95);
    });
    const endDrag = (ev: PointerEvent) => {
      if (ev.pointerId === this.pointerId) {
        this.dragging = false;
        this.pointerId = null;
      }
    };
    on<PointerEvent>(this.canvas, "pointerup", endDrag);
    on<PointerEvent>(this.canvas, "pointercancel", endDrag);
    on<WheelEvent>(this.canvas, "wheel", (ev) => {
      ev.preventDefault();
      this.camDist = clamp(this.camDist + ev.deltaY * 0.0025, 3.1, 10);
    }, { passive: false });
    on<MouseEvent>(this.canvas, "contextmenu", (ev) => ev.preventDefault());
  }

  private isOverlayOpen() {
    return Boolean(document.querySelector('[data-worlds-overlay="open"]'));
  }

  /* ------------------------------------------------------------------ */
  /* avatar                                                              */
  /* ------------------------------------------------------------------ */

  private disposeAvatar() {
    if (!this.vrm) return;
    this.avatarRoot.remove(this.vrm.scene);
    this.vrm.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const mat = m as THREE.MeshStandardMaterial;
          mat.map?.dispose();
          mat.dispose();
        });
      }
    });
    this.vrm = null;
    this.bones = null;
    this.boneBase = {};
  }

  private async loadCharacter(id: string) {
    const token = ++this.loadToken;
    const option = WORLD_CHARACTERS.find((c) => c.id === id) ?? WORLD_CHARACTERS[0];
    this.emit({ type: "loading", progress: 0.18, label: `Loading ${option.name}…` });
    // Aetherveil cast: built in the browser as a real figure with the same
    // humanoid bones the VRM avatars use, so walking and idle motion match.
    if (option.kind === "procedural") {
      if (this.disposed || token !== this.loadToken) return;
      const figure = buildCastFigure(option.file.replace(/^cast:/, ""), { npc: false });
      this.disposeAvatar();
      this.vrm = figure as unknown as VrmLike;
      this.bones = null;
      this.boneBase = {};
      this.characterId = option.id;
      this.avatarRoot.add(figure.scene);
      this.avatarRoot.visible = this.camMode === "third";
      this.captureBones();
      this.emit({ type: "loading", progress: 1, label: `Ready · ${option.name}` });
      this.emit({ type: "ready" });
      return;
    }
    try {
      const loader = new GLTFLoader();
      loader.register((parser) => new VRMLoaderPlugin(parser));
      const gltf = await loader.loadAsync(option.file, (ev) => {
        if (token !== this.loadToken) return;
        if (ev.total > 0) {
          const pct = Math.min(1, ev.loaded / ev.total);
          this.emit({ type: "loading", progress: 0.18 + pct * 0.72, label: `Streaming ${option.name} · ${Math.round(pct * 100)}%` });
        }
      });
      if (this.disposed || token !== this.loadToken) return;
      const vrm = gltf.userData.vrm as VrmLike | undefined;
      if (!vrm) throw new Error("This file is not a VRM avatar.");
      const utils = VRMUtils as unknown as {
        removeUnnecessaryVertices?: (o: THREE.Object3D) => void;
        removeUnnecessaryJoints?: (o: THREE.Object3D) => void;
        combineSkeletons?: (o: THREE.Object3D) => void;
      };
      try {
        utils.removeUnnecessaryVertices?.(gltf.scene);
        utils.removeUnnecessaryJoints?.(gltf.scene);
        utils.combineSkeletons?.(gltf.scene);
      } catch {
        /* optional cleanup */
      }
      vrm.scene.rotation.y = 0;
      VRMUtils.rotateVRM0(vrm as never);
      vrm.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(vrm.scene);
      const size = box.getSize(new THREE.Vector3());
      if (size.y > 0.01) {
        vrm.scene.scale.setScalar(1.66 / size.y);
        vrm.scene.updateMatrixWorld(true);
      }
      const framed = new THREE.Box3().setFromObject(vrm.scene);
      const centre = framed.getCenter(new THREE.Vector3());
      vrm.scene.position.x -= centre.x;
      vrm.scene.position.z -= centre.z;
      vrm.scene.position.y -= framed.min.y;
      vrm.scene.traverse((obj) => {
        obj.frustumCulled = false;
        if (obj instanceof THREE.SkinnedMesh) {
          obj.castShadow = true;
          obj.receiveShadow = false;
        }
      });
      vrm.update(0);

      this.disposeAvatar();
      this.vrm = vrm;
      this.characterId = option.id;
      this.avatarRoot.add(vrm.scene);
      this.avatarRoot.visible = this.camMode === "third";
      this.captureBones();
      this.emit({ type: "loading", progress: 1, label: "Ready" });
      this.emit({ type: "ready" });
    } catch (error) {
      if (this.disposed || token !== this.loadToken) return;
      if (option.id !== "builtin:cateye") {
        // The small stylised avatar is a light fallback if a large file fails.
        this.emit({ type: "toast", text: "That avatar could not load. Trying the light fallback…" });
        await this.loadCharacter("builtin:cateye");
        return;
      }
      const message = error instanceof Error ? error.message : "Avatar failed to load";
      this.emit({ type: "error", message: `Avatar: ${message}` });
      this.emit({ type: "loading", progress: 1, label: "Ready (no avatar)" });
      this.emit({ type: "ready" });
    }
  }

  private captureBones() {
    const vrm = this.vrm;
    if (!vrm?.humanoid) return;
    const get = (name: string) => vrm.humanoid?.getNormalizedBoneNode(name) ?? null;
    const bones: BoneSet = {
      hips: get("hips"),
      spine: get("spine"),
      chest: get("chest"),
      neck: get("neck"),
      head: get("head"),
      leftUpperArm: get("leftUpperArm"),
      rightUpperArm: get("rightUpperArm"),
      leftLowerArm: get("leftLowerArm"),
      rightLowerArm: get("rightLowerArm"),
      leftUpperLeg: get("leftUpperLeg"),
      rightUpperLeg: get("rightUpperLeg"),
      leftLowerLeg: get("leftLowerLeg"),
      rightLowerLeg: get("rightLowerLeg"),
      leftFoot: get("leftFoot"),
      rightFoot: get("rightFoot"),
    };
    const base: BoneBase = {};
    (Object.keys(bones) as (keyof BoneSet)[]).forEach((key) => {
      const node = bones[key];
      if (node) base[key] = { x: node.rotation.x, y: node.rotation.y, z: node.rotation.z };
    });
    // Lower the arms out of the T-pose, using the same measured approach as
    // the companion room so it works for any VRM bone roll.
    const lowerArm = (armKey: "leftUpperArm" | "rightUpperArm", lowerKey: "leftLowerArm" | "rightLowerArm") => {
      const arm = bones[armKey];
      const lower = bones[lowerKey];
      const b = base[armKey];
      if (!arm || !lower || !b) return;
      const upperWorld = new THREE.Vector3();
      const lowerWorld = new THREE.Vector3();
      arm.getWorldPosition(upperWorld);
      lower.getWorldPosition(lowerWorld);
      if (upperWorld.y - lowerWorld.y > 0.08) return;
      arm.rotation.z = b.z + 0.3;
      arm.updateWorldMatrix(true, true);
      lower.getWorldPosition(lowerWorld);
      const plusDrop = upperWorld.y - lowerWorld.y;
      arm.rotation.z = b.z - 0.3;
      arm.updateWorldMatrix(true, true);
      lower.getWorldPosition(lowerWorld);
      const minusDrop = upperWorld.y - lowerWorld.y;
      const sign = plusDrop > minusDrop ? 1 : -1;
      arm.rotation.z = b.z + sign * 1.12;
      b.z = arm.rotation.z;
      arm.updateWorldMatrix(true, true);
    };
    lowerArm("leftUpperArm", "leftLowerArm");
    lowerArm("rightUpperArm", "rightLowerArm");
    this.bones = bones;
    this.boneBase = base;
  }

  private animateAvatar(dt: number) {
    const vrm = this.vrm;
    const bones = this.bones;
    if (!vrm || !bones) return;
    const base = this.boneBase;
    const set = (key: keyof BoneSet, dx = 0, dy = 0, dz = 0) => {
      const node = bones[key];
      const b = base[key];
      if (!node || !b) return;
      node.rotation.set(b.x + dx, b.y + dy, b.z + dz);
    };
    const move = clamp(this.moveSpeed / 6, 0, 1);
    const blend = this.moveBlend;
    const t = this.time;
    const air = !this.onGround;
    const phase = this.walkPhase;
    const stride = Math.sin(phase);
    const stride2 = Math.sin(phase + Math.PI);
    const runK = this.moveSpeed > 4.2 ? 1.15 : 0.85;

    // legs
    const legSwing = (air ? 0.32 : stride * 0.62 * runK) * blend;
    set("leftUpperLeg", air ? -0.42 : legSwing);
    set("rightUpperLeg", air ? -0.16 : -legSwing);
    set("leftLowerLeg", air ? 0.85 : Math.max(0, -Math.sin(phase - 0.5)) * 0.95 * runK * blend);
    set("rightLowerLeg", air ? 0.5 : Math.max(0, -Math.sin(phase + Math.PI - 0.5)) * 0.95 * runK * blend);
    set("leftFoot", air ? 0.2 : Math.max(0, stride) * 0.25 * blend);
    set("rightFoot", air ? 0.2 : Math.max(0, stride2) * 0.25 * blend);

    // arms swing opposite to the legs
    const armSwing = (air ? 0.3 : stride2 * 0.42 * runK) * blend;
    set("leftUpperArm", armSwing - 0.06 * blend, 0, Math.sin(t * 1.6) * 0.02);
    set("rightUpperArm", -armSwing - 0.06 * blend, 0, -Math.sin(t * 1.6) * 0.02);
    set("leftLowerArm", -0.22 - Math.max(0, stride2) * 0.35 * blend - (air ? 0.5 : 0));
    set("rightLowerArm", -0.22 - Math.max(0, stride) * 0.35 * blend - (air ? 0.5 : 0));

    // torso, head and idle breathing
    const breathe = Math.sin(t * 1.5) * 0.012;
    set("hips", 0.03 + blend * 0.09, Math.sin(phase) * 0.06 * blend, 0);
    set("spine", 0.02 + breathe, Math.sin(phase) * -0.05 * blend, 0);
    set("chest", breathe * 0.8, Math.sin(phase) * 0.04 * blend, 0);
    set("neck", 0.01, Math.sin(t * 0.5) * 0.06 * (1 - move * 0.5), 0);
    set("head", air ? -0.08 : -0.02, Math.sin(t * 0.42) * 0.12 * (1 - move * 0.6), 0);

    // hips bounce while walking
    if (bones.hips && base.hips) {
      const bounce = air ? 0 : Math.abs(Math.sin(phase)) * 0.035 * blend;
      bones.hips.position.y = (bones.hips.userData.restY ??= bones.hips.position.y) + bounce;
    }

    // blinking + soft eye motion
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkValue = 1;
      this.blinkTimer = 2.4 + Math.random() * 3.2;
    }
    this.blinkValue = Math.max(0, this.blinkValue - dt * 7);
    try {
      vrm.expressionManager?.setValue("blink", this.blinkValue > 0.45 ? 1 : 0);
    } catch {
      /* model has no blink expression */
    }
    vrm.update(dt);
  }

  /* ------------------------------------------------------------------ */
  /* update loop                                                         */
  /* ------------------------------------------------------------------ */

  private updatePlayer(dt: number) {
    const kb = this.keys;
    const kx = (kb.has("d") || kb.has("arrowright") ? 1 : 0) - (kb.has("a") || kb.has("arrowleft") ? 1 : 0);
    const kz = (kb.has("w") || kb.has("arrowup") ? 1 : 0) - (kb.has("s") || kb.has("arrowdown") ? 1 : 0);
    let ix = clamp(kx + this.touchMove.x, -1, 1);
    let iz = clamp(kz + this.touchMove.y, -1, 1);
    const mag = Math.hypot(ix, iz);
    if (mag > 1) {
      ix /= mag;
      iz /= mag;
    }
    const sprint = kb.has("shift") || this.touchSprint;
    const active = !this.paused && !this.cinematic;
    const fwdX = -Math.sin(this.camYaw);
    const fwdZ = -Math.cos(this.camYaw);
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);
    let dirX = fwdX * iz + rightX * ix;
    let dirZ = fwdZ * iz + rightZ * ix;
    const dirLen = Math.hypot(dirX, dirZ);
    const moving = active && dirLen > 0.05;
    if (moving) {
      dirX /= dirLen;
      dirZ /= dirLen;
    }
    const targetSpeed = moving ? (sprint ? 6.2 : 3.4) : 0;
    this.moveSpeed = damp(this.moveSpeed, targetSpeed, moving ? 9 : 12, dt);
    if (this.moveSpeed < 0.03) this.moveSpeed = 0;
    this.moveBlend = damp(this.moveBlend, moving ? 1 : 0, 9, dt);
    this.walkPhase += this.moveSpeed * dt * 1.85;
    this.playtime += dt;

    if (moving) {
      const targetFacing = Math.atan2(dirX, dirZ);
      this.facing = lerpAngle(this.facing, targetFacing, 1 - Math.exp(-12 * dt));
      this.pos.x += dirX * this.moveSpeed * dt;
      this.pos.z += dirZ * this.moveSpeed * dt;
    }

    // jump + gravity
    if (this.jumpRequested) {
      this.jumpRequested = false;
      if (this.onGround && active) {
        this.vy = 6.4;
        this.onGround = false;
      }
    }
    if (!this.onGround) {
      this.jumpY += this.vy * dt;
      this.vy -= 18.5 * dt;
      if (this.jumpY <= 0) {
        this.jumpY = 0;
        this.vy = 0;
        this.onGround = true;
      }
    }

    // bounds + prop collisions (circle vs AABB)
    const r = 0.42;
    const bounds = this.def.bounds;
    if (this.inside) {
      this.pos.x = clamp(this.pos.x, this.inside.bounds.minX, this.inside.bounds.maxX);
      this.pos.z = clamp(this.pos.z, this.inside.bounds.minZ, this.inside.bounds.maxZ);
    } else {
      this.pos.x = clamp(this.pos.x, -bounds.xMax, bounds.xMax);
      this.pos.z = clamp(this.pos.z, bounds.zMin, bounds.zMax);
    }
    const colliders = this.inside ? this.inside.colliders : this.city.colliders;
    for (const c of colliders) {
      const nx = clamp(this.pos.x, c.minX, c.maxX);
      const nz = clamp(this.pos.z, c.minZ, c.maxZ);
      const dx = this.pos.x - nx;
      const dz = this.pos.z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 0.0001) {
          const d = Math.sqrt(d2);
          this.pos.x = nx + (dx / d) * r;
          this.pos.z = nz + (dz / d) * r;
        } else {
          // inside the box: push out through the nearest face
          const left = Math.abs(this.pos.x - c.minX);
          const right = Math.abs(c.maxX - this.pos.x);
          const near = Math.abs(this.pos.z - c.minZ);
          const far = Math.abs(c.maxZ - this.pos.z);
          const m = Math.min(left, right, near, far);
          if (m === left) this.pos.x = c.minX - r;
          else if (m === right) this.pos.x = c.maxX + r;
          else if (m === near) this.pos.z = c.minZ - r;
          else this.pos.z = c.maxZ + r;
        }
      }
    }

    const targetGround = this.inside ? 0 : Math.abs(this.pos.x) > bounds.sidewalkX ? bounds.sidewalkLift : 0;
    this.groundY = damp(this.groundY, targetGround, 12, dt);

    // POI proximity
    if (!this.paused) {
      let closest: Poi | null = null;
      let best = Infinity;
      const pois = this.inside ? this.inside.pois : this.city.pois;
      for (const poi of pois) {
        const d = Math.hypot(this.pos.x - poi.x, this.pos.z - poi.z);
        if (d < poi.radius - 0.2 && d < best) {
          best = d;
          closest = poi;
        }
      }
      if (closest?.id !== this.nearPoi?.id) {
        this.nearPoi = closest;
        this.emit({ type: "poi", poi: closest });
      }
      // residents: inside the room you are in, or on the street
      let nearNpc: NpcRuntime | null = null;
      let bestN = 2.35;
      const roster = this.inside ? this.indoorNpcs : this.npcs;
      for (const npc of roster) {
        const d = Math.hypot(this.pos.x - npc.x, this.pos.z - npc.z);
        if (d < bestN) {
          bestN = d;
          nearNpc = npc;
        }
      }
      this.nearNpc = nearNpc;
      this.npcPrimary = Boolean(nearNpc && (!closest || bestN <= best));
      const promptNpc = this.npcPrimary ? nearNpc : null;
      if (promptNpc !== this.promptedNpc) {
        this.promptedNpc = promptNpc;
        this.emit({ type: "npc", npc: promptNpc ? this.promptFor(promptNpc) : null });
      }
      // collect shards (street only)
      if (!this.inside) {
        for (const shard of this.city.shards) {
          if (this.collected.has(shard.id)) continue;
          if (Math.hypot(this.pos.x - shard.x, this.pos.z - shard.z) < 1.55) {
            this.collected.add(shard.id);
            this.city.setShardCollected(shard.id, true);
            this.emit({ type: "shard", id: shard.id, count: this.collected.size });
          }
        }
      }
    }

    this.avatarRoot.position.set(this.pos.x, this.groundY + this.jumpY, this.pos.z);
    this.avatarRoot.rotation.y = this.facing;
    this.animateAvatar(dt);
  }

  private updateCamera(dt: number) {
    // Inside a room the key light and the room lamps overlap. Lower the key light, bloom strength
    // and raise the bloom threshold so the avatar's white blouse does not bloom white.
    this.keyLight.intensity = this.inside ? this.def.palette.keyLightIntensity * 0.28 : this.def.palette.keyLightIntensity;
    this.bloom.strength = this.inside ? this.bloomBase * 0.5 : this.bloomBase;
    this.bloom.threshold = this.def.palette.bloomThreshold + (this.inside ? 0.2 : 0);
    if (this.cinematic) {
      const c = this.def.cinematic;
      const a = this.time * 0.06;
      const desired = new THREE.Vector3(c.cam[0] + Math.sin(a) * c.sway, c.cam[1], c.cam[2]);
      this.camPos.lerp(desired, 1 - Math.exp(-2.5 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(c.look[0], c.look[1], c.look[2]);
      this.keyLight.position.set(c.key[0], c.key[1], c.key[2]);
      return;
    }
    const headY = this.groundY + this.jumpY;
    if (this.camMode === "first") {
      const fx = -Math.sin(this.camYaw);
      const fz = -Math.cos(this.camYaw);
      const eye = new THREE.Vector3(this.pos.x + fx * 0.1, headY + 1.52, this.pos.z + fz * 0.1);
      this.camPos.lerp(eye, 1 - Math.exp(-24 * dt));
      this.camera.position.copy(this.camPos);
      const lookY = headY + 1.5 - (this.camPitch - 0.2) * 5.2;
      this.camera.lookAt(this.pos.x + fx * 6, lookY, this.pos.z + fz * 6);
      this.keyLight.position.set(this.camPos.x + 0.8, headY + 2.3, this.camPos.z + 0.8);
      return;
    }
    const target = new THREE.Vector3(this.pos.x, headY + 1.32, this.pos.z);
    const cp = Math.cos(this.camPitch);
    const sp = Math.sin(this.camPitch);
    const desired = new THREE.Vector3(
      target.x + Math.sin(this.camYaw) * cp * this.camDist,
      target.y + 0.55 + sp * this.camDist,
      target.z + Math.cos(this.camYaw) * cp * this.camDist,
    );
    if (this.inside) {
      const ib = this.inside.bounds;
      desired.x = clamp(desired.x, ib.minX + 0.12, ib.maxX - 0.12);
      desired.z = clamp(desired.z, ib.minZ + 0.12, ib.maxZ - 0.12);
    } else {
      const camBounds = this.def.bounds;
      desired.x = clamp(desired.x, -camBounds.xMax + 0.2, camBounds.xMax - 0.2);
      desired.z = clamp(desired.z, camBounds.camZMin, camBounds.camZMax);
    }
    desired.y = Math.max(desired.y, 0.75);
    const k = 1 - Math.exp(-11 * dt);
    this.camPos.lerp(desired, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(target.x, target.y + 0.12, target.z);
    this.keyLight.position.set(this.camPos.x * 0.72 + this.pos.x * 0.28, headY + 3.6, this.camPos.z * 0.72 + this.pos.z * 0.28 + 0.9);
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dtRaw = this.clock.getDelta();
    const dt = Math.min(0.05, Math.max(0.0001, dtRaw));
    this.time += dt;

    if (this.started) {
      this.updatePlayer(dt);
      this.updateCamera(dt);
      this.updateNpcs(dt);
      this.city.update(this.time, dt, this.camera.position);
      if (this.inside) this.inside.inst.update(this.time, dt);
      this.grade.uniforms.uTime.value = this.time;
      this.composer.render();

      this.frames += 1;
      this.fpsTime += Math.min(1, dtRaw);
      if (this.fpsTime >= 0.5) {
        this.fps = Math.round(this.frames / this.fpsTime);
        this.frames = 0;
        this.fpsTime = 0;
      }
      this.hudTime += dt;
      if (this.hudTime >= 0.2) {
        this.hudTime = 0;
        this.emit({
          type: "hud",
          hud: {
            fps: this.fps,
            x: this.pos.x,
            z: this.pos.z,
            facing: this.facing,
            speed: this.moveSpeed,
            shardCount: this.collected.size,
            nearPoiId: this.nearPoi?.id ?? null,
            cinematic: this.cinematic,
            interior: this.inside?.name ?? null,
          },
        });
        if (!this.errorToastShown && this.fps < 18 && this.time > 6 && this.settings.quality === "ultra") {
          this.errorToastShown = true;
          this.emit({ type: "toast", text: "Low frame rate detected — try Medium quality in settings." });
        }
      }
    } else {
      // Still paint one frame during construction so the canvas is never blank.
      this.composer.render();
    }
  };
}
