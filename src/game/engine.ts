import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { buildWorld, type World } from "./world";
import { buildCat, buildCharacter, makeQuestMarker, type CatRig, type CharacterRig, type Pose } from "./character";
import { ITEM_NAMES, INTERIOR_ANCHORS, NPCS, NPC_BY_ID, ZONES, formatClock, questText, scheduleAt } from "./data";
import {
  addItem,
  advanceClock,
  applyAction,
  isRaining,
  newSave,
  restUntilMorning,
  sanitiseAppearance,
  sanitiseSave,
  talkBonus,
  zoneLabel,
} from "./state";
import { avatarById, type CharacterAppearance, type DialogueOption, type DialogueView, type GameSave, type GameSettings, type HudSnapshot, type NpcDef, type ZoneId } from "./types";


/** CC0 Miraveil Worlds VRM avatars worn by the seven Kisetsu Ward residents, smallest file first. */
const NPC_VRM: Record<string, string> = {
  mei: "/models/LadyKoi.vrm",
  kaito: "/models/Vita.vrm",
  sora: "/models/Sendagaya_Shino.vrm",
  ren: "/models/Sendagaya_Shibu.vrm",
  aiko: "/models/Vivi.vrm",
  // Cat Eye and Cool Heart are mascots, so two residents share a human avatar instead.
  taro: "/models/Vita.vrm",
  yuna: "/models/LadyKoi.vrm",
};
const NPC_VRM_ORDER = ["mei", "kaito", "sora", "ren", "aiko", "taro", "yuna"];

const MOVE_KEYS: Record<string, string> = {
  KeyW: "forward",
  ArrowUp: "forward",
  KeyS: "back",
  ArrowDown: "back",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
};

type DialogState = {
  npcId: string;
  name: string;
  role: string;
  text: string;
  options: DialogueOption[];
  reply: boolean;
};

export class NightfallEngine {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private smaa: SMAAPass;
  private world: World;
  private player: CharacterRig;
  /** Soft fill light that follows the player so the character reads in the night street. */
  private playerFill: THREE.PointLight;
  private vrmToken = 0;
  private playerIsVrm = false;
  private avatarLoading = false;
  private avatarError = "";
  private npcRigs = new Map<string, CharacterRig>();
  private markers = new Map<string, THREE.Sprite>();
  private cat: CatRig;
  private parcelMesh: THREE.Mesh;
  private rain: THREE.Points;
  private rainSpeeds: Float32Array;

  save: GameSave;
  private signedIn: boolean;
  private started = false;
  private paused = false;
  private raf = 0;
  private lastTime = 0;
  private elapsed = 0;
  private fps = 60;
  private fpsFrames = 0;
  private fpsElapsed = 0;
  private timeSinceLighting = 0;
  private toast: { text: string; at: number } | null = null;

  private keys = new Set<string>();
  private touch = { x: 0, y: 0, sprint: false };
  private jumpQueued = false;
  private interactQueued = false;
  private dialog: DialogState | null = null;
  private prompt = "";
  private nearest: { kind: string; id: string; label: string; x: number; z: number } | null = null;

  private playerGrounded = true;
  private verticalSpeed = 0;
  private jumpY = 0;
  private walkPhase = 0;
  private moveSpeed = 0;
  private sprinting = false;
  private stamina = 100;

  private camYaw = 0;
  private camPitch = 0.25;
  private camDistance = 4.4;
  private dragging = false;
  private lastPointer = { x: 0, y: 0 };
  private cameraTarget = new THREE.Vector3();
  private cameraPosition = new THREE.Vector3();

  private rainCount = 1800;
  private zone: ZoneId = "street";
  private weather = true;
  private gameAudible = false;
  private audio: AudioContext | null = null;
  private rainGain: GainNode | null = null;
  private humGain: GainNode | null = null;
  private padPrev = false;
  private resizeObserver: ResizeObserver | null = null;
  private destroyed = false;
  private npcZone = new Map<string, ZoneId>();

  private removers: (() => void)[] = [];

  constructor(canvas: HTMLCanvasElement, options: { signedIn: boolean } = { signedIn: false }) {
    this.canvas = canvas;
    this.signedIn = options.signedIn;
    this.save = newSave();
    this.stamina = this.save.player.stamina;
    this.zone = this.save.zone;
    this.weather = isRaining(this.save);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x070912, 0.012);
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.1, 320);
    this.camera.position.set(0, 3, 6);

    this.world = buildWorld();
    this.scene.add(this.world.root);

    this.player = buildCharacter(this.save.appearance);
    this.scene.add(this.player.group);
    this.playerFill = new THREE.PointLight(0xcfe0ff, 4.5, 7, 2);
    this.playerFill.position.set(0, 2.3, 0.4);
    this.scene.add(this.playerFill);
    this.loadSelectedAvatar();

    for (const npc of NPCS) {
      const rig = buildCharacter(npc.look);
      rig.group.visible = false;
      this.scene.add(rig.group);
      this.npcRigs.set(npc.id, rig);
      const marker = makeQuestMarker();
      marker.visible = false;
      marker.position.y = 2.35;
      rig.group.add(marker);
      this.markers.set(npc.id, marker);
    }
    void this.loadNpcAvatars();

    this.cat = buildCat();
    this.cat.group.position.set(-10.15, 0.16, 6.05);
    this.scene.add(this.cat.group);

    const parcel = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.28, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xbba27a, emissive: 0xffd7a1, emissiveIntensity: 1.4, roughness: 0.6 }),
    );
    parcel.position.set(1.6, 1.15, -43.55);
    parcel.visible = false;
    this.scene.add(parcel);
    this.parcelMesh = parcel;
    const parcelGlow = new THREE.PointLight(0xffc98a, 5, 4, 2);
    parcelGlow.position.set(1.6, 1.6, -43.5);
    this.scene.add(parcelGlow);
    this.parcelMesh.userData.glow = parcelGlow;

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(640, 640), 0.38, 0.42, 0.84);
    this.composer.addPass(this.bloom);
    this.smaa = new SMAAPass();
    this.composer.addPass(this.smaa);
    this.composer.addPass(new OutputPass());

    const rainGeometry = new THREE.BufferGeometry();
    const rainPositions = new Float32Array(this.rainCount * 3);
    this.rainSpeeds = new Float32Array(this.rainCount);
    for (let i = 0; i < this.rainCount; i++) {
      rainPositions[i * 3] = (Math.random() - 0.5) * 42;
      rainPositions[i * 3 + 1] = Math.random() * 18;
      rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 42;
      this.rainSpeeds[i] = 15 + Math.random() * 13;
    }
    rainGeometry.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
    const rainMaterial = new THREE.PointsMaterial({
      color: 0xa9d8ff,
      size: 0.055,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.rain = new THREE.Points(rainGeometry, rainMaterial);
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);

    this.bindInput();
    this.bindResize();
    this.applySettings();
    this.teleportToZone(this.save.zone, this.save.player.x, this.save.player.z, this.save.player.yaw, true);
    this.world.setTime(this.save.minutes, this.weather);
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  /* ------------------------------- setup -------------------------------- */

  private bindResize() {
    const resize = () => {
      const parent = this.canvas.parentElement;
      const width = parent?.clientWidth || window.innerWidth;
      const height = parent?.clientHeight || window.innerHeight;
      this.renderer.setSize(width, height, false);
      this.composer.setSize(width, height);
      this.camera.aspect = width / Math.max(1, height);
      this.camera.updateProjectionMatrix();
      const quality = this.save.settings.quality;
      const scale = quality === "low" ? 0.8 : quality === "high" ? 1 : 0.9;
      const ratio = Math.min(window.devicePixelRatio || 1, quality === "high" ? 1.65 : 1.25) * scale;
      this.renderer.setPixelRatio(ratio);
      this.composer.setPixelRatio(ratio);
      this.bloom.setSize(width, height);
      this.smaa.setSize(width, height);
    };
    resize();
    this.resizeObserver = new ResizeObserver(resize);
    if (this.canvas.parentElement) this.resizeObserver.observe(this.canvas.parentElement);
    this.removers.push(() => this.resizeObserver?.disconnect());
    window.addEventListener("resize", resize);
    this.removers.push(() => window.removeEventListener("resize", resize));
  }

  private bindInput() {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      const action = MOVE_KEYS[event.code];
      if (action) {
        this.keys.add(action);
        event.preventDefault();
        return;
      }
      if (event.code === "ShiftLeft" || event.code === "ShiftRight") this.keys.add("sprint");
      if (event.code === "Space") {
        event.preventDefault();
        if (this.started && !this.paused) this.jumpQueued = true;
      }
      if (event.code === "KeyE" && !event.repeat) {
        this.interactQueued = true;
      }
      if (event.code === "Escape") {
        if (this.dialog) {
          this.dialog = null;
          this.paused = false;
        } else if (this.started) {
          this.paused = !this.paused;
        }
      }
      if (event.code === "KeyM" && !event.repeat) {
        this.toggleMute();
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const action = MOVE_KEYS[event.code];
      if (action) this.keys.delete(action);
      if (event.code === "ShiftLeft" || event.code === "ShiftRight") this.keys.delete("sprint");
    };
    const onBlur = () => this.keys.clear();
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    this.removers.push(() => window.removeEventListener("keydown", onKey));
    this.removers.push(() => window.removeEventListener("keyup", onKeyUp));
    this.removers.push(() => window.removeEventListener("blur", onBlur));

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      this.dragging = true;
      this.lastPointer = { x: event.clientX, y: event.clientY };
      this.canvas.setPointerCapture?.(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!this.dragging) return;
      const dx = event.clientX - this.lastPointer.x;
      const dy = event.clientY - this.lastPointer.y;
      this.lastPointer = { x: event.clientX, y: event.clientY };
      this.camYaw -= dx * 0.005 * this.save.settings.sensitivity;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004 * this.save.settings.sensitivity, -0.2, 0.95);
    };
    const onPointerUp = () => {
      this.dragging = false;
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      this.camDistance = THREE.MathUtils.clamp(this.camDistance + event.deltaY * 0.0025, 2.2, 8);
    };
    this.canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    this.canvas.addEventListener("wheel", onWheel, { passive: false });
    this.removers.push(() => this.canvas.removeEventListener("pointerdown", onPointerDown));
    this.removers.push(() => window.removeEventListener("pointermove", onPointerMove));
    this.removers.push(() => window.removeEventListener("pointerup", onPointerUp));
    this.removers.push(() => this.canvas.removeEventListener("wheel", onWheel));

    const onContext = (event: Event) => event.preventDefault();
    this.canvas.addEventListener("contextmenu", onContext);
    this.removers.push(() => this.canvas.removeEventListener("contextmenu", onContext));
  }

  private applySettings() {
    const settings = this.save.settings;
    const quality = settings.quality;
    this.world.setQuality(quality);
    this.world.setTime(this.save.minutes, this.weather);
    this.bloom.strength = quality === "low" ? 0.2 : quality === "high" ? 0.5 : 0.38;
    this.smaa.enabled = quality !== "low";
    this.renderer.shadowMap.enabled = quality !== "low";
    this.renderer.toneMappingExposure = quality === "low" ? 1.02 : 1.14;
    const counts = { low: 900, medium: 1800, high: 3000 };
    if (this.rainCount !== counts[quality]) {
      this.rebuildRain(counts[quality]);
    }
    if (this.rainGain) this.rainGain.gain.value = settings.mute ? 0 : 0.045;
    if (this.humGain) this.humGain.gain.value = settings.mute ? 0 : 0.018;
  }

  private rebuildRain(count: number) {
    this.rainCount = count;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 42;
      positions[i * 3 + 1] = Math.random() * 18;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 42;
      speeds[i] = 15 + Math.random() * 13;
    }
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.rain.geometry.dispose();
    this.rain.geometry = geometry;
    this.rainSpeeds = speeds;
  }

  /* -------------------------------- audio -------------------------------- */

  private setupAudio() {
    if (this.audio) return;
    try {
      const AudioCtor = window.AudioContext;
      const context = new AudioCtor();
      const master = context.createGain();
      master.gain.value = this.save.settings.mute ? 0 : 1;
      master.connect(context.destination);

      const noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.55;
      const noise = context.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 820;
      const rainGain = context.createGain();
      rainGain.gain.value = 0.045;
      noise.connect(filter).connect(rainGain).connect(master);
      noise.start();

      const hum = context.createOscillator();
      hum.type = "sine";
      hum.frequency.value = 54;
      const humGain = context.createGain();
      humGain.gain.value = 0.018;
      hum.connect(humGain).connect(master);
      hum.start();

      this.audio = context;
      this.rainGain = rainGain;
      this.humGain = humGain;
      this.gameAudible = true;
    } catch {
      this.audio = null;
    }
  }

  private toggleMute() {
    this.save.settings.mute = !this.save.settings.mute;
    if (this.rainGain) this.rainGain.gain.value = this.save.settings.mute ? 0 : 0.045;
    if (this.humGain) this.humGain.gain.value = this.save.settings.mute ? 0 : 0.018;
    this.showToast(this.save.settings.mute ? "Sound off" : "Sound on");
  }

  /* ------------------------------- helpers ------------------------------- */

  private showToast(text: string) {
    this.toast = { text, at: performance.now() };
  }

  private groundY(): number {
    if (this.zone !== "street") return 0.13;
    return Math.abs(this.player.group.position.x) > 7 ? 0.16 : 0.035;
  }

  private teleportToZone(zone: ZoneId, x?: number, z?: number, yaw?: number, snap = false) {
    this.zone = zone;
    const spawn = ZONES[zone].spawn;
    const targetX = x ?? spawn.x;
    const targetZ = z ?? spawn.z;
    const targetYaw = yaw ?? spawn.yaw;
    this.player.group.position.set(targetX, this.groundY(), targetZ);
    this.player.group.rotation.y = targetYaw;
    this.save.player.x = targetX;
    this.save.player.z = targetZ;
    this.save.player.yaw = targetYaw;
    this.zone = zone;
    if (snap) {
      this.camYaw = targetYaw - Math.PI;
      this.camPitch = 0.24;
    }
    this.verticalSpeed = 0;
    this.jumpY = 0;
    this.playerGrounded = true;
    this.cameraTarget.set(targetX, 1.4, targetZ);
    this.camera.position.copy(this.cameraTarget).add(new THREE.Vector3(Math.sin(this.camYaw) * this.camDistance, 1.4, Math.cos(this.camYaw) * this.camDistance));
  }

  /* ------------------------------ collide -------------------------------- */

  private resolveCollisions(): void {
    const colliders = this.world.colliders[this.zone];
    const radius = 0.36;
    const pos = this.player.group.position;
    const bounds = ZONES[this.zone].bounds;

    for (let pass = 0; pass < 2; pass++) {
      for (const box of colliders) {
        if (pos.x + radius <= box.minX || pos.x - radius >= box.maxX) continue;
        if (pos.z + radius <= box.minZ || pos.z - radius >= box.maxZ) continue;
        const pushLeft = pos.x + radius - box.minX;
        const pushRight = box.maxX - (pos.x - radius);
        const pushBack = pos.z + radius - box.minZ;
        const pushFront = box.maxZ - (pos.z - radius);
        const min = Math.min(pushLeft, pushRight, pushBack, pushFront);
        if (min === pushLeft) pos.x = box.minX - radius;
        else if (min === pushRight) pos.x = box.maxX + radius;
        else if (min === pushBack) pos.z = box.minZ - radius;
        else pos.z = box.maxZ + radius;
      }
    }

    pos.x = THREE.MathUtils.clamp(pos.x, bounds.minX + radius, bounds.maxX - radius);
    pos.z = THREE.MathUtils.clamp(pos.z, bounds.minZ + radius, bounds.maxZ - radius);
    this.save.player.x = pos.x;
    this.save.player.z = pos.z;
  }

  private cameraBlocked(point: THREE.Vector3): boolean {
    if (point.y < 0.4) return true;
    const bounds = ZONES[this.zone].bounds;
    if (this.zone !== "street" && (point.x < bounds.minX || point.x > bounds.maxX || point.z < bounds.minZ || point.z > bounds.maxZ)) {
      return true;
    }
    for (const box of this.world.colliders[this.zone]) {
      if (point.x > box.minX - 0.25 && point.x < box.maxX + 0.25 && point.z > box.minZ - 0.25 && point.z < box.maxZ + 0.25) {
        return true;
      }
    }
    return false;
  }

  /* ---------------------------- npc placement ---------------------------- */

  private npcPlacement(npc: NpcDef): { x: number; z: number; zone: ZoneId; activity: string; pose: Pose } {
    const slot = scheduleAt(npc.schedule, this.save.minutes);
    const anchor = this.zone === "street" ? null : INTERIOR_ANCHORS[this.zone as Exclude<ZoneId, "street">]?.[npc.id];
    const asleep = slot.activity.includes("Asleep");
    const sit = this.zone === "lobby" || slot.activity.includes("Reading") || asleep;
    return {
      x: anchor?.x ?? slot.x,
      z: anchor?.z ?? slot.z,
      zone: slot.zone,
      activity: slot.activity,
      pose: asleep ? "sleep" : sit ? "sit" : "stand",
    };
  }

  private updateNpcs(dt: number, time: number) {
    for (const npc of NPCS) {
      const rig = this.npcRigs.get(npc.id);
      if (!rig) continue;
      const slot = scheduleAt(npc.schedule, this.save.minutes);
      const visible = slot.zone === this.zone;
      rig.group.visible = visible;
      const marker = this.markers.get(npc.id);
      if (marker) {
        marker.visible = visible && npc.id === "sora" && (this.save.questStage === 0 || this.save.questStage === 2);
      }
      if (!visible) {
        this.npcZone.delete(npc.id);
        continue;
      }
      const placement = this.npcPlacement(npc);
      if (this.npcZone.get(npc.id) !== this.zone) {
        this.npcZone.set(npc.id, this.zone);
        rig.group.position.set(placement.x, this.groundY(), placement.z);
      }
      const wander =
        this.zone === "street"
          ? Math.sin(time * 0.23 + npc.name.length) * 0.55 + Math.cos(time * 0.17 + npc.id.length) * 0.35
          : 0;
      const targetX = placement.x + wander;
      const targetZ = placement.z + Math.cos(time * 0.19 + npc.name.length) * (this.zone === "street" ? 0.45 : 0);
      const dx = targetX - rig.group.position.x;
      const dz = targetZ - rig.group.position.z;
      const distance = Math.hypot(dx, dz);
      let speed = 0;
      if (distance > 0.4) {
        speed = Math.min(1.25, distance * 2.2 + 0.35);
        rig.group.position.x += (dx / distance) * speed * dt;
        rig.group.position.z += (dz / distance) * speed * dt;
        const targetYaw = Math.atan2(dx, dz);
        rig.group.rotation.y = this.lerpAngle(rig.group.rotation.y, targetYaw, 4 * dt);
      } else {
        const toPlayer = Math.atan2(this.player.group.position.x - rig.group.position.x, this.player.group.position.z - rig.group.position.z);
        const playerDistance = Math.hypot(this.player.group.position.x - rig.group.position.x, this.player.group.position.z - rig.group.position.z);
        if (playerDistance < 4 && placement.pose === "stand") {
          rig.group.rotation.y = this.lerpAngle(rig.group.rotation.y, toPlayer, 2.4 * dt);
        }
      }
      rig.group.position.y = this.groundY() + (placement.pose === "stand" ? 0 : 0);
      rig.update(time, speed, true, false, placement.pose, dt);
    }
  }

  private updateCat(dt: number, time: number) {
    const catVisible = this.zone === "street";
    this.cat.group.visible = catVisible;
    if (!catVisible) return;
    const target = this.save.flags.catFollowing
      ? { x: this.player.group.position.x - Math.sin(this.player.group.rotation.y) * 1.6 - 0.35, z: this.player.group.position.z - Math.cos(this.player.group.rotation.y) * 1.6 }
      : { x: -10.15, z: 6.05 };
    const dx = target.x - this.cat.group.position.x;
    const dz = target.z - this.cat.group.position.z;
    const distance = Math.hypot(dx, dz);
    let moving = false;
    if (distance > (this.save.flags.catFollowing ? 1.1 : 0.15)) {
      moving = true;
      const speed = Math.min(this.save.flags.catFollowing ? 4.2 : 1.0, distance * 2 + 0.4);
      this.cat.group.position.x += (dx / distance) * speed * dt;
      this.cat.group.position.z += (dz / distance) * speed * dt;
      this.cat.group.rotation.y = this.lerpAngle(this.cat.group.rotation.y, Math.atan2(dx, dz), 5 * dt);
    } else {
      this.cat.group.rotation.y = this.lerpAngle(this.cat.group.rotation.y, this.player.group.rotation.y, 1.2 * dt);
    }
    this.cat.group.position.y = 0.16;
    this.cat.update(time, moving, dt);
    if (this.save.flags.catFollowing && Math.random() < 0.0008) {
      this.showToast("Nori meows.");
    }
  }

  private lerpAngle(from: number, to: number, t: number): number {
    let delta = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (delta < -Math.PI) delta += Math.PI * 2;
    return from + delta * Math.min(1, t);
  }

  /* ------------------------------ movement ------------------------------- */

  private updateMovement(dt: number) {
    const forwardInput = (this.keys.has("forward") ? 1 : 0) - (this.keys.has("back") ? 1 : 0) + this.touch.y;
    const rightInput = (this.keys.has("right") ? 1 : 0) - (this.keys.has("left") ? 1 : 0) + this.touch.x;
    const magnitude = Math.min(1, Math.hypot(forwardInput, rightInput));
    const wantsSprint = this.keys.has("sprint") || this.touch.sprint;

    if (magnitude < 0.05) {
      this.moveSpeed = 0;
      this.stamina = Math.min(100, this.stamina + 9 * dt);
      this.save.player.stamina = this.stamina;
    } else {
      const forward = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
      const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
      const direction = forward.multiplyScalar(forwardInput).add(right.multiplyScalar(rightInput)).normalize();
      const canSprint = wantsSprint && this.stamina > 2;
      this.sprinting = canSprint;
      const speed = canSprint ? 6.1 : 3.15;
      this.moveSpeed = speed * magnitude;
      if (canSprint) {
        this.stamina = Math.max(0, this.stamina - 13 * dt);
        this.save.player.stamina = this.stamina;
      } else {
        this.stamina = Math.min(100, this.stamina + 5.5 * dt);
        this.save.player.stamina = this.stamina;
      }
      this.player.group.position.x += direction.x * this.moveSpeed * dt;
      this.player.group.position.z += direction.z * this.moveSpeed * dt;
      this.player.group.rotation.y = this.lerpAngle(this.player.group.rotation.y, Math.atan2(direction.x, direction.z), 10 * dt);
    }

    if (this.jumpQueued) {
      if (this.playerGrounded) {
        this.verticalSpeed = 5.5;
        this.playerGrounded = false;
      }
      this.jumpQueued = false;
    }
    if (!this.playerGrounded) {
      this.verticalSpeed -= 15 * dt;
      this.jumpY += this.verticalSpeed * dt;
      if (this.jumpY <= 0) {
        this.jumpY = 0;
        this.verticalSpeed = 0;
        this.playerGrounded = true;
      }
    }

    this.resolveCollisions();
    const ground = this.groundY();
    this.player.group.position.y = ground + this.jumpY;
    this.walkPhase += dt * this.moveSpeed;
    this.player.update(this.elapsed, this.moveSpeed, this.playerGrounded, this.sprinting, "stand", dt);
    this.save.player.yaw = this.player.group.rotation.y;
    this.playerFill.position.set(this.player.group.position.x, this.player.group.position.y + 2.3, this.player.group.position.z + 0.45);

    // camera
    const target = new THREE.Vector3(this.player.group.position.x, this.player.group.position.y + 1.35, this.player.group.position.z);
    this.cameraTarget.lerp(target, Math.min(1, dt * 9));
    const cosPitch = Math.cos(this.camPitch);
    const desired = new THREE.Vector3(
      this.cameraTarget.x + Math.sin(this.camYaw) * this.camDistance * cosPitch,
      this.cameraTarget.y + Math.sin(this.camPitch) * this.camDistance + 0.55,
      this.cameraTarget.z + Math.cos(this.camYaw) * this.camDistance * cosPitch,
    );
    let chosen = desired;
    const steps = 12;
    for (let i = steps; i >= 2; i--) {
      const test = this.cameraTarget.clone().lerp(desired, i / steps);
      if (!this.cameraBlocked(test)) {
        chosen = test;
        break;
      }
    }
    this.cameraPosition.lerp(chosen, Math.min(1, dt * 8));
    this.camera.position.copy(this.cameraPosition);
    this.camera.lookAt(this.cameraTarget.x, this.cameraTarget.y + 0.15, this.cameraTarget.z);
  }

  /* ----------------------------- interaction ----------------------------- */

  private findNearest() {
    const px = this.player.group.position.x;
    const pz = this.player.group.position.z;
    const candidates: { kind: string; id: string; label: string; x: number; z: number; distance: number }[] = [];

    const consider = (item: { kind: string; id: string; label: string; x: number; z: number }) => {
      const distance = Math.hypot(px - item.x, pz - item.z);
      if (distance <= 2.5) candidates.push({ ...item, distance });
    };

    for (const item of this.world.interactables) {
      if (item.zone !== this.zone) continue;
      let label = item.label;
      if (item.kind === "cat" && this.save.flags.catFollowing) label = "Pet Nori";
      if (item.kind === "cat" && (this.save.inventory.fish ?? 0) > 0 && !this.save.flags.catFollowing) label = "Feed Nori the fish";
      if (item.kind === "locker") {
        if (this.save.questStage === 0) label = "Check locker 09";
        else if (this.save.questStage === 1) label = "Open locker 09";
        else label = "Locker 09";
      }
      if (item.kind === "counter" && this.save.money < 6) label = "Order a coffee · need 6 credits";
      consider({ kind: item.kind, id: item.id, label, x: item.x, z: item.z });
    }

    for (const npc of NPCS) {
      const rig = this.npcRigs.get(npc.id);
      if (!rig?.group.visible) continue;
      const slot = scheduleAt(npc.schedule, this.save.minutes);
      const sleeping = slot.activity.includes("Asleep");
      let label = sleeping ? `${npc.name} is asleep` : `Talk to ${npc.name}`;
      if (npc.id === "sora" && this.save.questStage === 2) label = "Deliver the parcel to Sora";
      if (npc.id === "sora" && this.save.questStage === 0) label = "Talk to Sora about the parcel";
      consider({ kind: "npc", id: npc.id, label, x: rig.group.position.x, z: rig.group.position.z });
    }

    if (this.zone === "street") {
      consider({
        kind: "cat",
        id: "cat",
        label:
          this.save.flags.catFollowing
            ? "Pet Nori"
            : (this.save.inventory.fish ?? 0) > 0
              ? "Feed Nori the fish"
              : "Say hello to Nori",
        x: this.cat.group.position.x,
        z: this.cat.group.position.z,
      });
    }

    candidates.sort((a, b) => a.distance - b.distance);
    return candidates[0] ?? null;
  }

  interact() {
    if (!this.started || this.paused) return;
    if (this.dialog) return;
    const nearest = this.findNearest();
    if (!nearest) {
      this.showToast("Nothing to interact with here.");
      return;
    }
    this.nearest = nearest;
    if (nearest.kind === "npc") {
      this.openDialogue(nearest.id);
    } else if (nearest.kind === "door") {
      const item = this.world.interactables.find((entry) => entry.id === nearest.id);
      if (!item?.targetZone) return;
      if (item.targetZone === "street") {
        this.teleportToZone("street", item.returnTo?.x, item.returnTo?.z, item.returnTo?.yaw, true);
      } else {
        this.teleportToZone(item.targetZone, undefined, undefined, ZONES[item.targetZone].spawn.yaw, true);
      }
      this.showToast(zoneLabel(this.zone));
      this.closeDialogue();
    } else if (nearest.kind === "locker") {
      if (this.save.questStage === 1) {
        this.save.questStage = 2;
        addItem(this.save, "parcel", 1);
        this.showToast("Parcel found · Return it to Sora");
      } else if (this.save.questStage === 0) {
        this.showToast("Locker 09 is empty. Ask Sora what was lost.");
      } else {
        this.showToast("Locker 09 is empty now.");
      }
    } else if (nearest.kind === "cat") {
      const action = this.save.flags.catFollowing ? "petCat" : (this.save.inventory.fish ?? 0) > 0 ? "feedCat" : "petCat";
      const result = applyAction(this.save, action);
      if (result) this.showToast(result);
    } else if (nearest.kind === "vending") {
      if (this.save.money < 4) {
        this.showToast("You need 4 credits.");
      } else {
        this.save.money -= 4;
        addItem(this.save, "drink", 1);
        this.stamina = 100;
        this.save.player.stamina = 100;
        this.showToast("Cold citrus drink · stamina restored");
      }
    } else if (nearest.kind === "sofa") {
      const result = applyAction(this.save, "rest");
      this.showToast(result ?? "You rest.");
      this.world.setTime(this.save.minutes, this.weather);
      this.showToast(`The city moves on · ${formatClock(this.save.minutes)}`);
    } else if (nearest.kind === "counter") {
      const result = applyAction(this.save, "buyCoffee");
      this.showToast(result ?? "The machine is quiet.");
      this.stamina = Math.min(100, this.stamina + 30);
    }
    this.persistLocal();
  }

  private talkForNpc(npc: NpcDef): { text: string; options: DialogueOption[] } {
    if (npc.id === "sora" && this.save.questStage === 2) {
      return {
        text: "You have it. The tape, the stamp, all of it. I was starting to think the city had eaten another evening.",
        options: [
          {
            label: "Here is your parcel.",
            reply: "Thank you. Really. I can make the last train now. Take this — it is not much, but it is honest.",
            action: "deliverParcel",
          },
          { label: "What is inside?", reply: "Train tickets home, and a letter I have been too scared to send. Maybe tonight I will." },
        ],
      };
    }
    if (npc.id === "sora" && this.save.questStage >= 3) {
      return {
        text: "Last train is in forty minutes. I keep checking the clock like it will change its mind. Thank you for tonight.",
        options: [
          { label: "Get home safe.", reply: "You too. Stay on the lit streets. And if you see Nori, tell her the alley is hers." },
          { label: "Where is home?", reply: "Two stops past the river. A town with more sky than neon. I only come here when the city calls." },
        ],
      };
    }
    return npc.talk(this.save);
  }

  openDialogue(npcId: string, root = true) {
    const npc = NPC_BY_ID[npcId];
    if (!npc) return;
    const slot = scheduleAt(npc.schedule, this.save.minutes);
    if (slot.activity.includes("Asleep")) {
      this.dialog = {
        npcId,
        name: npc.name,
        role: npc.role,
        text: `${npc.name} is asleep. Their breath is slow and the city is quiet around them.`,
        options: [{ label: "Leave quietly", reply: "You step back into the night." }],
        reply: false,
      };
      this.paused = true;
      return;
    }
    if (root) talkBonus(this.save, npcId);
    const talk = this.talkForNpc(npc);
    this.dialog = {
      npcId,
      name: npc.name,
      role: npc.role,
      text: talk.text,
      options: talk.options,
      reply: false,
    };
    this.paused = true;
  }

  chooseDialogue(index: number) {
    if (!this.dialog) return;
    if (this.dialog.reply) {
      if (index === 0) {
        this.openDialogue(this.dialog.npcId, false);
      } else {
        this.closeDialogue();
        this.paused = false;
      }
      return;
    }
    const option = this.dialog.options[index];
    if (!option) return;
    let reply = option.reply;
    if (option.action) {
      const result = applyAction(this.save, option.action, this.dialog.npcId);
      if (result) {
        this.showToast(result);
        if (
          option.action === "buyEnergy" ||
          option.action === "buyNoodle" ||
          option.action === "buyCoffee" ||
          option.action === "buyFish" ||
          option.action === "feedCat"
        ) {
          if (!result.startsWith("Not enough") && !result.startsWith("You need")) {
            if (option.action === "buyEnergy") this.stamina = 100;
            if (option.action === "buyNoodle") this.stamina = Math.min(100, this.stamina + 25);
            if (option.action === "buyCoffee") this.stamina = Math.min(100, this.stamina + 30);
            this.save.player.stamina = this.stamina;
          }
        }
        if (
          result.startsWith("Not enough") ||
          result.startsWith("You need") ||
          result.startsWith("The machine")
        ) {
          reply = result;
        }
        if (option.action === "deliverParcel" || option.action === "acceptQuest") {
          this.world.setTime(this.save.minutes, this.weather);
        }
      }
    }
    if (option.close) {
      this.closeDialogue();
      this.paused = false;
      this.persistLocal();
      return;
    }
    if (option.label === "Leave quietly") {
      this.closeDialogue();
      this.paused = false;
      return;
    }
    this.dialog = {
      ...this.dialog,
      text: reply,
      options: [],
      reply: true,
    };
    this.persistLocal();
  }

  closeDialogue() {
    this.dialog = null;
  }

  /* ------------------------------- weather ------------------------------- */

  private updateWeather(dt: number) {
    const raining = this.zone === "street" && isRaining(this.save);
    if (raining !== this.weather) {
      this.weather = raining;
      this.world.setTime(this.save.minutes, raining);
      if (this.rainGain) this.rainGain.gain.value = this.save.settings.mute ? 0 : raining ? 0.045 : 0;
    }
    this.rain.visible = raining;
    if (!raining) return;
    const positions = this.rain.geometry.getAttribute("position") as THREE.BufferAttribute;
    const array = positions.array as Float32Array;
    const px = this.player.group.position.x;
    const pz = this.player.group.position.z;
    for (let i = 0; i < this.rainCount; i++) {
      array[i * 3 + 1] -= this.rainSpeeds[i] * dt;
      array[i * 3] += dt * 1.8;
      if (array[i * 3 + 1] < 0) {
        array[i * 3 + 1] = 14 + Math.random() * 6;
        array[i * 3] = px + (Math.random() - 0.5) * 36;
        array[i * 3 + 2] = pz + (Math.random() - 0.5) * 36;
      }
    }
    positions.needsUpdate = true;
    this.rain.position.set(0, 0, 0);
  }

  /* ---------------------------------- hud -------------------------------- */

  getSnapshot(): HudSnapshot {
    const quest = questText(this.save);
    const now = performance.now();
    const toastVisible = this.toast && now - this.toast.at < 3200 ? this.toast.text : null;
    const npcList = NPCS.filter((npc) => this.npcRigs.get(npc.id)?.group.visible).map((npc) => {
      const rig = this.npcRigs.get(npc.id)!;
      return {
        id: npc.id,
        name: npc.name,
        x: rig.group.position.x,
        z: rig.group.position.z,
        quest: npc.id === "sora" && (this.save.questStage === 0 || this.save.questStage === 2),
      };
    });
    const markers = [];
    if (this.save.questStage === 1) markers.push({ id: "locker", x: 1.6, z: -43.9, label: "Locker 09" });
    if (this.save.questStage === 0 || this.save.questStage === 2) {
      const sora = this.npcRigs.get("sora");
      if (sora) markers.push({ id: "sora", x: sora.group.position.x, z: sora.group.position.z, label: "Sora" });
    }
    if (!this.save.flags.catFollowing && !this.save.flags.catMet) markers.push({ id: "cat", x: -10.15, z: 6.05, label: "Nori" });

    const inventory = Object.entries(this.save.inventory)
      .filter(([, count]) => count > 0)
      .map(([id, count]) => ({ id, name: ITEM_NAMES[id] ?? id, count }));

    const dialog: DialogueView | null = this.dialog
      ? {
          npcId: this.dialog.npcId,
          name: this.dialog.name,
          role: this.dialog.role,
          text: this.dialog.text,
          options: this.dialog.reply
            ? [{ label: "Ask something else" }, { label: "Leave" }]
            : this.dialog.options.map((option) => ({ label: option.label })),
          reply: this.dialog.reply,
        }
      : null;

    return {
      zone: this.zone,
      clock: formatClock(this.save.minutes),
      day: this.save.day,
      raining: this.weather,
      weatherLabel: this.weather ? "Rain" : "Clear",
      fps: Math.round(this.fps),
      money: this.save.money,
      stamina: this.stamina,
      questTitle: quest.title,
      questText: quest.text,
      questStage: this.save.questStage,
      inventory,
      prompt: this.dialog ? "" : this.nearest?.label ?? "",
      catFollowing: this.save.flags.catFollowing,
      catNearby: Math.hypot(this.cat.group.position.x - this.player.group.position.x, this.cat.group.position.z - this.player.group.position.z) < 5,
      dialogue: dialog,
      toast: toastVisible,
      paused: this.paused,
      started: this.started,
      muted: this.save.settings.mute,
      player: { x: this.player.group.position.x, z: this.player.group.position.z, yaw: this.player.group.rotation.y },
      appearance: { ...this.save.appearance },
      npcs: npcList,
      markers,
      quality: this.save.settings.quality,
      settings: { ...this.save.settings },
      signedIn: this.signedIn,
      avatarLoading: this.avatarLoading,
      usingAvatar: this.playerIsVrm,
      avatarError: this.avatarError,
    };
  }

  /* -------------------------------- actions ------------------------------ */

  begin() {
    this.started = true;
    this.paused = false;
    this.lastTime = performance.now();
    this.keys.clear();
    this.setupAudio();
    if (this.audio?.state === "suspended") void this.audio.resume();
    this.showToast(`${zoneLabel(this.zone)} · ${formatClock(this.save.minutes)} · ${this.weather ? "Rain" : "Clear"}`);
  }

  restart() {
    this.save = newSave();
    this.stamina = 100;
    this.weather = isRaining(this.save);
    this.dialog = null;
    this.started = false;
    this.paused = true;
    this.npcZone.clear();
    this.applySettings();
    this.rebuildPlayer();
    this.teleportToZone("street", this.save.player.x, this.save.player.z, this.save.player.yaw, true);
    this.world.setTime(this.save.minutes, this.weather);
    try {
      localStorage.removeItem("miraveil.nightfall.save");
    } catch {
      /* ignore */
    }
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) this.keys.clear();
  }

  togglePause() {
    if (!this.started) return;
    this.paused = !this.paused;
  }

  setTouchMove(x: number, y: number) {
    this.touch.x = THREE.MathUtils.clamp(x, -1, 1);
    this.touch.y = THREE.MathUtils.clamp(y, -1, 1);
  }

  setTouchSprint(sprint: boolean) {
    this.touch.sprint = sprint;
  }

  jump() {
    if (this.started && !this.paused) this.jumpQueued = true;
  }

  requestInteract() {
    this.interact();
  }

  updateSettings(patch: Partial<GameSettings>) {
    this.save.settings = { ...this.save.settings, ...patch };
    this.applySettings();
    this.persistLocal();
  }

  /** Change the player's look and rebuild the 3D character in place. */
  setAppearance(patch: Partial<CharacterAppearance>): CharacterAppearance {
    const prevAvatar = this.save.appearance.avatarId || "";
    this.save.appearance = sanitiseAppearance({ ...this.save.appearance, ...patch });
    const nextAvatar = this.save.appearance.avatarId || "";
    if (prevAvatar === nextAvatar && nextAvatar !== "" && this.playerIsVrm) {
      // A Worlds avatar is live: height scales it; colour options belong to the Nightfall runner.
      this.player.group.scale.setScalar(this.save.appearance.height / 1.76);
      this.persistLocal();
      return this.save.appearance;
    }
    this.rebuildPlayer();
    this.persistLocal();
    return this.save.appearance;
  }

  /**
   * Swap the seven street residents to real CC0 VRM anime avatars from Miraveil Worlds.
   * Files stream one at a time (smallest first) so the ward stays playable while they load.
   * The toon figures stay in place for any resident whose model cannot load.
   */
  private async loadNpcAvatars() {
    try {
      const { buildVrmRig } = await import("./vrmRig");
      if (this.destroyed) return;
      for (const id of NPC_VRM_ORDER) {
        if (this.destroyed) return;
        const file = NPC_VRM[id];
        const old = this.npcRigs.get(id);
        if (!file || !old) continue;
        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            resolve();
          };
          let rig: CharacterRig | null = null;
          rig = buildVrmRig(file, (ok) => {
            try {
              if (this.destroyed || !ok || !rig) {
                rig?.dispose();
                return;
              }
              const previous = this.npcRigs.get(id);
              if (!previous || previous !== old) {
                rig.dispose();
                return;
              }
              const marker = this.markers.get(id);
              rig.group.position.copy(old.group.position);
              rig.group.rotation.copy(old.group.rotation);
              rig.group.visible = old.group.visible;
              if (marker) rig.group.add(marker);
              this.scene.remove(old.group);
              old.dispose();
              this.scene.add(rig.group);
              this.npcRigs.set(id, rig);
            } finally {
              finish();
            }
          });
        });
      }
    } catch {
      /* keep the toon figures when the VRM loader is not available */
    }
  }

  /** Stream the selected Worlds avatar in as the player. The runner stays visible until it is ready. */
  private loadSelectedAvatar() {
    const token = ++this.vrmToken;
    const avatar = avatarById(this.save.appearance.avatarId);
    this.playerIsVrm = false;
    this.avatarError = "";
    this.avatarLoading = Boolean(avatar);
    if (!avatar) return;
    const fail = () => {
      if (token !== this.vrmToken || this.destroyed) return;
      this.avatarLoading = false;
      this.avatarError = "This avatar could not load. The Nightfall runner stays on.";
    };
    // Load the VRM pipeline only when a Worlds avatar is picked, so runner-only players
    // do not download three-vrm and GLTFLoader with the Nightfall engine.
    void import("./vrmRig")
      .then(({ buildVrmRig }) => {
        if (token !== this.vrmToken || this.destroyed) return;
        let rig: CharacterRig | null = null;
        rig = buildVrmRig(avatar.file, (ok) => {
          if (token !== this.vrmToken || this.destroyed) {
            rig?.dispose();
            return;
          }
          this.avatarLoading = false;
          if (!ok || !rig) {
            this.avatarError = "This avatar could not load. The Nightfall runner stays on.";
            return;
          }
          // The wrapper owns height: the model inside is a fixed 1.66 m tall.
          this.swapPlayerRig(rig);
        });
      })
      .catch(fail);
  }

  private swapPlayerRig(rig: CharacterRig) {
    const position = this.player.group.position.clone();
    const rotation = this.player.group.rotation.clone();
    this.scene.remove(this.player.group);
    this.player.dispose();
    this.player = rig;
    this.player.group.position.copy(position);
    this.player.group.rotation.copy(rotation);
    this.player.group.scale.setScalar(this.save.appearance.height / 1.76);
    this.scene.add(this.player.group);
    this.playerIsVrm = true;
  }

  private rebuildPlayer() {
    const position = this.player.group.position.clone();
    const rotation = this.player.group.rotation.clone();
    this.scene.remove(this.player.group);
    this.player.dispose();
    this.player = buildCharacter(this.save.appearance);
    this.player.group.position.copy(position);
    this.player.group.rotation.copy(rotation);
    this.player.group.scale.setScalar(1);
    this.scene.add(this.player.group);
    this.loadSelectedAvatar();
  }

  toggleMutePublic() {
    this.toggleMute();
  }

  /* --------------------------------- save -------------------------------- */

  serialize(): GameSave {
    this.save.player.x = this.player.group.position.x;
    this.save.player.z = this.player.group.position.z;
    this.save.player.yaw = this.player.group.rotation.y;
    this.save.player.stamina = Math.round(this.stamina);
    this.save.savedAt = new Date().toISOString();
    return JSON.parse(JSON.stringify(this.save)) as GameSave;
  }

  restore(input: unknown): boolean {
    const save = sanitiseSave(input);
    if (!save) return false;
    this.save = save;
    this.stamina = save.player.stamina;
    this.weather = isRaining(save);
    this.rebuildPlayer();
    this.applySettings();
    this.npcZone.clear();
    this.teleportToZone(save.zone, save.player.x, save.player.z, save.player.yaw, true);
    this.world.setTime(save.minutes, this.weather);
    this.paused = true;
    this.started = false;
    this.dialog = null;
    return true;
  }

  private persistLocal() {
    try {
      const save = this.serialize();
      localStorage.setItem("miraveil.nightfall.save", JSON.stringify(save));
      localStorage.setItem("miraveil.nightfall.savedAt", save.savedAt);
    } catch {
      /* storage can be full or blocked */
    }
  }

  /* --------------------------------- loop -------------------------------- */

  private loop = (now: number) => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.loop);
    const rawDelta = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (document.hidden) return;
    const dt = Math.min(0.05, Math.max(0.001, rawDelta));
    this.elapsed += dt;

    this.fpsFrames += 1;
    this.fpsElapsed += dt;
    if (this.fpsElapsed >= 0.5) {
      this.fps = this.fpsFrames / this.fpsElapsed;
      this.fpsFrames = 0;
      this.fpsElapsed = 0;
    }

    const active = this.started && !this.paused;
    if (active) {
      this.updateMovement(dt);
      advanceClock(this.save, dt);
      this.save.player.x = this.player.group.position.x;
      this.save.player.z = this.player.group.position.z;
      this.nearest = this.findNearest();
      this.prompt = this.nearest?.label ?? "";
      if (this.interactQueued) {
        this.interactQueued = false;
        this.interact();
      }
      this.pollGamepad();
    } else {
      this.nearest = null;
      this.prompt = "";
      this.player.update(this.elapsed, 0, true, false, "stand", dt);
      if (!this.started) {
        this.camYaw += dt * 0.06;
        const target = this.player.group.position;
        this.cameraTarget.lerp(new THREE.Vector3(target.x, target.y + 1.3, target.z), Math.min(1, dt * 4));
        const desired = new THREE.Vector3(
          this.cameraTarget.x + Math.sin(this.camYaw) * 5.2,
          this.cameraTarget.y + 1.3,
          this.cameraTarget.z + Math.cos(this.camYaw) * 5.2,
        );
        this.cameraPosition.lerp(desired, Math.min(1, dt * 3));
        this.camera.position.copy(this.cameraPosition);
        this.camera.lookAt(this.cameraTarget);
      }
    }

    this.updateNpcs(dt, this.elapsed);
    this.updateCat(dt, this.elapsed);
    this.updateWeather(dt);
    this.world.update(this.elapsed);
    this.timeSinceLighting += dt;
    if (this.timeSinceLighting > 0.2) {
      this.timeSinceLighting = 0;
      this.world.setTime(this.save.minutes, this.weather);
    }

    const parcelVisible = this.save.questStage === 1 && this.zone === "street";
    this.parcelMesh.visible = parcelVisible;
    const glow = this.parcelMesh.userData.glow as THREE.PointLight | undefined;
    if (glow) glow.visible = parcelVisible;
    if (parcelVisible) {
      this.parcelMesh.rotation.y += dt * 0.8;
      this.parcelMesh.position.y = 1.15 + Math.sin(this.elapsed * 2) * 0.06;
    }

    if (this.started && !this.paused && Math.floor(this.save.minutes) % 60 === 0 && Math.floor(this.save.minutes) !== this.lastAutosaveMinute) {
      this.lastAutosaveMinute = Math.floor(this.save.minutes);
      this.persistLocal();
    }

    this.composer.render();
  };

  private lastAutosaveMinute = -1;

  private pollGamepad() {
    if (!navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    const pad = pads && pads[0];
    if (!pad) return;
    const x = pad.axes[0] ?? 0;
    const y = pad.axes[1] ?? 0;
    if (Math.abs(x) > 0.18) this.touch.x = x;
    else if (this.touch.x !== 0 && !this.touchActive) this.touch.x = 0;
    if (Math.abs(y) > 0.18) this.touch.y = -y;
    else if (this.touch.y !== 0 && !this.touchActive) this.touch.y = 0;
    this.setTouchSprint(pad.buttons[5]?.pressed || pad.buttons[7]?.pressed || false);
    const interactPressed = pad.buttons[1]?.pressed || pad.buttons[2]?.pressed || false;
    if (interactPressed && !this.padPrev) this.interact();
    if (pad.buttons[0]?.pressed) this.jumpQueued = true;
    this.padPrev = interactPressed;
  }

  touchActive = false;

  markTouchActive(active: boolean) {
    this.touchActive = active;
    if (!active) {
      this.touch.x = 0;
      this.touch.y = 0;
      this.touch.sprint = false;
    }
  }

  dispose() {
    this.destroyed = true;
    this.vrmToken += 1;
    cancelAnimationFrame(this.raf);
    for (const remove of this.removers) remove();
    this.world.dispose();
    this.player.dispose();
    for (const rig of this.npcRigs.values()) rig.dispose();
    this.cat.dispose();
    this.rain.geometry.dispose();
    (this.rain.material as THREE.Material).dispose();
    this.parcelMesh.geometry.dispose();
    (this.parcelMesh.material as THREE.Material).dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (this.audio) void this.audio.close();
    this.renderer.forceContextLoss();
  }
}

export { restUntilMorning, sanitiseSave };
