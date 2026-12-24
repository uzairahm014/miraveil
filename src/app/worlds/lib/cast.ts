/**
 * Procedural 3D figures for the Aetherveil original cast.
 *
 * Each figure is a real Three.js skeleton (hips, spine, chest, neck, head,
 * arms, legs) built to the same humanoid layout the Worlds engine drives, so
 * a cast member can be worn as the player avatar or stand in the city as an
 * NPC. No external model files are needed: hair, outfits, weapons, the witch
 * hat and the headset are built from standard geometry.
 */

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { castBySlug, type CastMember } from "./cast-data";

export type CastFigure = {
  scene: THREE.Group;
  update(dt: number): void;
  humanoid: { getNormalizedBoneNode(name: string): THREE.Object3D | null };
  expressionManager: { setValue(name: string, weight: number): void };
  dispose(): void;
};

type SwayItem = { obj: THREE.Object3D; baseX: number; baseZ: number; amp: number; phase: number; speed: number };
type Rest = { x: number; y: number; z: number };

export function buildCastFigure(input: string | CastMember, opts: { npc?: boolean; phase?: number } = {}): CastFigure {
  const spec = typeof input === "string" ? castBySlug(input) : input;
  const look = spec.look;
  const isF = look.body === "f";
  const npc = Boolean(opts.npc);
  const phase = opts.phase ?? 0;

  const scene = new THREE.Group();
  scene.name = `aetherveil-cast-${spec.slug}`;
  scene.scale.setScalar(0.975);

  /* ---------- materials ---------- */
  const std = (color: number, rough = 0.62, metal = 0.06, emissive?: number, ei = 0) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: rough,
      metalness: metal,
      emissive: emissive ?? 0x000000,
      emissiveIntensity: ei,
    });
  const skin = std(spec.skin, 0.66, 0.02);
  const hairMat = std(spec.hair, 0.48, 0.12);
  const hairShade = std(spec.hairShade, 0.52, 0.1, spec.hair, 0.08);
  const outfit = std(spec.outfit, 0.58, 0.16);
  const outfit2 = std(spec.outfit2, 0.6, 0.05);
  const accent = std(spec.accent, 0.38, 0.25, spec.accent, 0.9);
  const metalMat = std(spec.metal, 0.3, 0.78);
  const dark = std(0x0c0d14, 0.55, 0.18);
  const eyeWhite = std(0xf7f9ff, 0.3, 0);
  const iris = std(spec.eye, 0.28, 0.05, spec.eye, 0.65);
  const lip = std(0xc9787f, 0.55, 0.02);
  const skirtMat = std(spec.outfit, 0.62, 0.1);
  skirtMat.side = THREE.DoubleSide;

  const add = <T extends THREE.BufferGeometry>(
    parent: THREE.Object3D,
    geo: T,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const pivot = (parent: THREE.Object3D, x: number, y: number, z: number): THREE.Group => {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    parent.add(group);
    return group;
  };
  const ring = (parent: THREE.Object3D, mat: THREE.Material, radius: number, x: number, y: number, z: number, tube = 0.009) => {
    const r = add(parent, new THREE.TorusGeometry(radius, tube, 6, 16), mat, x, y, z);
    r.rotation.x = Math.PI / 2;
    return r;
  };

  const sway: SwayItem[] = [];
  const addSway = (obj: THREE.Object3D, amp: number, speed = 1.4, offset = 0) => {
    sway.push({ obj, baseX: obj.rotation.x, baseZ: obj.rotation.z, amp, phase: phase + offset, speed });
  };

  /* ---------- hips + torso ---------- */
  const hips = pivot(scene, 0, 0.94, 0);
  const hipW = isF ? 0.25 : 0.285;
  const torsoW = isF ? 0.265 : 0.31;
  const shoulderX = isF ? 0.165 : 0.2;

  add(hips, new RoundedBoxGeometry(hipW, 0.17, 0.175, 3, 0.055), outfit, 0, 0, 0);
  add(hips, new RoundedBoxGeometry(hipW + 0.02, 0.048, 0.185, 2, 0.02), metalMat, 0, 0.072, 0);
  add(hips, new RoundedBoxGeometry(0.06, 0.052, 0.02, 2, 0.01), accent, 0, 0.072, 0.095);

  const spine = pivot(hips, 0, 0.075, 0);
  add(spine, new RoundedBoxGeometry(torsoW, 0.2, 0.16, 3, 0.055), outfit, 0, 0.06, 0);
  if (isF) {
    add(spine, new THREE.SphereGeometry(0.06, 12, 10), outfit, -0.058, 0.085, 0.07);
    add(spine, new THREE.SphereGeometry(0.06, 12, 10), outfit, 0.058, 0.085, 0.07);
  }

  const chest = pivot(spine, 0, 0.17, 0);
  add(chest, new RoundedBoxGeometry(torsoW + 0.018, 0.24, 0.18, 3, 0.06), outfit, 0, 0.07, 0);
  if (isF) {
    add(chest, new THREE.SphereGeometry(0.062, 12, 10), outfit, -0.06, 0.055, 0.078);
    add(chest, new THREE.SphereGeometry(0.062, 12, 10), outfit, 0.06, 0.055, 0.078);
  }

  const frontMat =
    look.coat === "haori" ? outfit : look.coat === "dress" && spec.slug === "sumire" ? outfit2 : look.coat === "jacket" ? outfit2 : outfit2;
  add(chest, new RoundedBoxGeometry(isF ? 0.1 : 0.115, 0.25, 0.03, 3, 0.02), frontMat, 0, 0.045, 0.088);
  if (look.coat === "haori") {
    // white haori lapels over the black inner robe
    for (const side of [-1, 1]) {
      const lapel = add(chest, new RoundedBoxGeometry(0.045, 0.27, 0.035, 2, 0.015), outfit2, side * 0.082, 0.06, 0.093);
      lapel.rotation.z = side * -0.16;
    }
  } else if (look.strap) {
    const strap = add(chest, new RoundedBoxGeometry(0.036, 0.38, 0.022, 2, 0.01), spec.slug === "ren" ? outfit2 : accent, 0.0, 0.04, 0.104);
    strap.rotation.z = 0.5;
    add(chest, new RoundedBoxGeometry(0.055, 0.05, 0.03, 2, 0.01), metalMat, 0.035, 0.075, 0.108).rotation.z = 0.5;
  }
  // collar
  if (look.coat === "jacket" || look.coat === "long") {
    add(chest, new RoundedBoxGeometry(0.19, 0.075, 0.16, 2, 0.03), outfit, 0, 0.205, -0.005);
    add(chest, new THREE.BoxGeometry(0.03, 0.07, 0.012), accent, 0.055, 0.2, 0.082);
  }

  /* ---------- neck + head ---------- */
  const neck = pivot(chest, 0, 0.215, 0);
  add(neck, new THREE.CylinderGeometry(0.036, 0.044, 0.085, 12), skin, 0, 0.028, 0);
  const head = pivot(neck, 0, 0.07, 0);
  const hc = 0.1; // skull centre height inside the head group

  const skull = add(head, new THREE.SphereGeometry(0.112, 24, 18), skin, 0, hc, 0);
  skull.scale.set(0.94, 1.04, 0.96);
  const jaw = add(head, new THREE.SphereGeometry(0.072, 14, 10), skin, 0, hc - 0.045, 0.026);
  jaw.scale.set(0.88, 0.9, 0.9);
  for (const side of [-1, 1]) add(head, new THREE.SphereGeometry(0.02, 8, 6), skin, side * 0.104, hc - 0.005, 0);

  // eyes (scaled closed by the blink expression)
  const eyeGroups: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const eye = pivot(head, side * 0.042, hc + 0.004, 0.096);
    const white = add(eye, new THREE.SphereGeometry(0.023, 12, 10), eyeWhite, 0, 0, 0);
    white.scale.set(1.06, 1.3, 0.32);
    const irisMesh = add(eye, new THREE.SphereGeometry(0.0158, 12, 10), iris, 0, -0.002, 0.0045);
    irisMesh.scale.set(0.94, 1.34, 0.3);
    const pupil = add(eye, new THREE.SphereGeometry(0.0072, 8, 6), dark, 0, -0.002, 0.0085);
    pupil.scale.set(0.9, 1.25, 0.25);
    const shine = add(eye, new THREE.SphereGeometry(0.0042, 6, 5), eyeWhite, side * -0.006, 0.008, 0.011);
    shine.scale.set(1, 1.2, 0.3);
    const lash = add(eye, new THREE.BoxGeometry(0.054, 0.009, 0.009), dark, side * -0.004, 0.031, 0.011);
    lash.rotation.z = side * -0.13;
    eyeGroups.push(eye);
  }
  for (const side of [-1, 1]) {
    const brow = add(head, new THREE.BoxGeometry(0.044, 0.007, 0.009), hairShade, side * 0.043, hc + 0.052, 0.097);
    brow.rotation.z = side * 0.12;
  }
  add(head, new THREE.SphereGeometry(0.0075, 6, 5), skin, 0, hc - 0.024, 0.106);
  add(head, new THREE.BoxGeometry(0.03, 0.006, 0.007), lip, 0, hc - 0.055, 0.094);

  /* ---------- hair ---------- */
  const hs = look.hairStyle;
  const cap = add(head, new THREE.SphereGeometry(0.122, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.68), hairMat, 0, hc + 0.012, -0.006);
  cap.scale.set(0.99, 1.05, 1.01);
  // back volume so the head never shows a bald gap from behind
  add(head, new THREE.SphereGeometry(0.112, 16, 12), hairMat, 0, hc - 0.02, -0.036);
  // bangs
  const bangs: [number, number, number, number][] = [
    [-0.084, 0.17, 0.082, 0.105],
    [-0.048, 0.168, 0.095, 0.118],
    [-0.012, 0.162, 0.101, 0.138],
    [0.03, 0.168, 0.097, 0.12],
    [0.066, 0.17, 0.088, 0.108],
    [0.094, 0.176, 0.072, 0.095],
  ];
  for (const [bx, by, bz, bh] of bangs) {
    const strand = add(head, new THREE.ConeGeometry(0.031, bh, 6), hairMat, bx, by, bz);
    strand.rotation.x = Math.PI - 0.2;
    strand.rotation.z = bx * 1.4;
    strand.scale.z = 0.55;
  }
  // side locks
  const sideLen = hs === "short" || hs === "bob" ? 0.13 : 0.27;
  for (const side of [-1, 1]) {
    const lock = add(head, new THREE.CapsuleGeometry(0.021, sideLen, 4, 8), hairMat, side * 0.103, hc - 0.018 - sideLen / 2, 0.032);
    lock.rotation.z = side * 0.07;
  }
  // top shine strands
  for (const side of [-1, 1]) {
    const shine = add(head, new THREE.CapsuleGeometry(0.008, 0.1, 3, 6), hairShade, side * 0.04, hc + 0.095, -0.02);
    shine.rotation.x = 1.05;
    shine.rotation.z = side * 0.5;
  }

  if (hs === "long") {
    const main = add(head, new THREE.CapsuleGeometry(0.088, 0.46, 5, 12), hairMat, 0, hc - 0.25, -0.082);
    main.scale.z = 0.72;
    addSway(main, 0.022, 1.25, 0.3);
    for (const side of [-1, 1]) {
      const strand = add(head, new THREE.CapsuleGeometry(0.052, 0.5, 5, 10), hairMat, side * 0.08, hc - 0.27, -0.058);
      strand.rotation.z = side * 0.07;
      strand.scale.z = 0.75;
      addSway(strand, 0.032, 1.35, 0.5 + side * 0.2);
      const tip = add(head, new THREE.ConeGeometry(0.048, 0.2, 8), hairShade, side * 0.092, hc - 0.58, -0.07);
      tip.rotation.x = Math.PI;
      tip.scale.z = 0.7;
    }
  } else if (hs === "twin") {
    for (const side of [-1, 1]) {
      const tie = pivot(head, side * 0.125, hc + 0.075, -0.018);
      tie.rotation.z = side * -0.2;
      tie.rotation.x = 0.12;
      add(tie, new THREE.SphereGeometry(0.045, 10, 8), hairMat, 0, 0, 0);
      ring(tie, accent, 0.047, 0, -0.03, 0, 0.012);
      const tail = add(tie, new THREE.CapsuleGeometry(0.05, 0.56, 5, 10), hairMat, 0, -0.34, 0);
      tail.scale.z = 0.85;
      addSway(tail, 0.05, 1.5, 0.4 + side);
      const tip = add(tie, new THREE.ConeGeometry(0.048, 0.18, 8), hairShade, 0, -0.7, 0);
      tip.rotation.x = Math.PI;
    }
  } else if (hs === "ponytail") {
    const tie = pivot(head, 0, hc + 0.085, -0.088);
    tie.rotation.x = 0.36;
    add(tie, new THREE.SphereGeometry(0.048, 10, 8), hairMat, 0, 0, 0);
    ring(tie, accent, 0.05, 0, 0.01, 0, 0.012);
    const tail = add(tie, new THREE.CapsuleGeometry(0.058, 0.56, 5, 12), hairMat, 0, -0.34, 0);
    tail.scale.z = 0.85;
    addSway(tail, 0.035, 1.4, 0.5);
    const tip = add(tie, new THREE.ConeGeometry(0.054, 0.2, 8), hairShade, 0, -0.71, 0);
    tip.rotation.x = Math.PI;
    // high side lock
    for (const side of [-1, 1]) {
      const lock = add(head, new THREE.CapsuleGeometry(0.02, 0.2, 4, 8), hairShade, side * 0.108, hc - 0.07, 0.02);
      lock.rotation.z = side * 0.1;
    }
  } else if (hs === "bob") {
    for (const side of [-1, 1]) {
      const curl = add(head, new THREE.CapsuleGeometry(0.038, 0.14, 4, 8), hairMat, side * 0.096, hc - 0.085, -0.012);
      curl.rotation.z = side * 0.12;
    }
  } else {
    // short: add a few lifted back strands for a spiky silhouette
    for (const [bx, bz, tilt] of [
      [-0.055, -0.085, -0.35],
      [0, -0.1, 0],
      [0.055, -0.085, 0.35],
    ] as [number, number, number][]) {
      const spike = add(head, new THREE.ConeGeometry(0.036, 0.12, 6), hairShade, bx, hc + 0.05, bz);
      spike.rotation.x = -0.75;
      spike.rotation.z = tilt;
      spike.scale.z = 0.7;
    }
  }

  // hair flower pin
  if (look.flower) {
    const fx = spec.slug === "ren" ? -0.085 : 0.082;
    const pin = pivot(head, fx, hc + 0.078, 0.062);
    pin.rotation.z = fx > 0 ? 0.35 : -0.35;
    const petalMat = spec.slug === "ren" ? accent : metalMat;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      add(pin, new THREE.SphereGeometry(0.018, 8, 6), petalMat, Math.cos(a) * 0.022, Math.sin(a) * 0.022, 0).scale.set(1, 1, 0.55);
    }
    add(pin, new THREE.SphereGeometry(0.011, 8, 6), accent, 0, 0, 0.008);
    const tassel = add(pin, new THREE.CapsuleGeometry(0.006, 0.07, 3, 6), accent, fx > 0 ? 0.02 : -0.02, -0.06, 0);
    addSway(tassel, 0.12, 2.1, 0.8);
  }

  // witch hat (Lilith)
  if (look.hat) {
    const hat = pivot(head, 0, hc + 0.105, -0.008);
    hat.rotation.z = 0.12;
    hat.rotation.x = -0.07;
    add(hat, new THREE.CylinderGeometry(0.31, 0.31, 0.022, 28), outfit, 0, 0, 0);
    const crown = add(hat, new THREE.ConeGeometry(0.168, 0.34, 22), outfit, 0, 0.17, 0);
    crown.rotation.z = -0.16;
    add(hat, new THREE.CylinderGeometry(0.152, 0.17, 0.06, 22), accent, 0, 0.036, 0);
    ring(hat, metalMat, 0.31, 0, 0.014, 0, 0.011);
    // violet flower on the brim
    const flower = pivot(hat, 0.2, 0.05, 0.11);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      add(flower, new THREE.SphereGeometry(0.026, 8, 6), std(0xc084fc, 0.4, 0.1, 0xa855f7, 0.6), Math.cos(a) * 0.032, Math.sin(a) * 0.032, 0).scale.set(1, 1, 0.5);
    }
    add(flower, new THREE.SphereGeometry(0.016, 8, 6), metalMat, 0, 0, 0.012);
    addSway(crown, 0.025, 1.1, 0.2);
  }

  // headset (Noa)
  if (look.headset) {
    const band = add(head, new THREE.TorusGeometry(0.128, 0.013, 8, 26, Math.PI), dark, 0, hc + 0.02, -0.002);
    band.rotation.x = 0.08;
    add(head, new THREE.TorusGeometry(0.122, 0.006, 6, 26, Math.PI), accent, 0, hc + 0.02, -0.008).rotation.x = 0.08;
    for (const side of [-1, 1]) {
      const cup = add(head, new THREE.CylinderGeometry(0.042, 0.042, 0.03, 16), dark, side * 0.118, hc + 0.012, 0);
      cup.rotation.z = Math.PI / 2;
      add(cup, new THREE.TorusGeometry(0.03, 0.008, 6, 16), accent, 0, 0.016, 0).rotation.x = Math.PI / 2;
    }
    const boom = add(head, new RoundedBoxGeometry(0.012, 0.012, 0.13, 2, 0.005), dark, 0.078, hc - 0.035, 0.075);
    boom.rotation.y = -0.55;
    boom.rotation.x = -0.18;
    add(head, new THREE.SphereGeometry(0.012, 8, 6), accent, 0.05, hc - 0.043, 0.122);
  }

  /* ---------- skirts / coats ---------- */
  if (look.coat === "long") {
    const back = add(hips, new RoundedBoxGeometry(0.27, 0.62, 0.045, 3, 0.02), outfit, 0, -0.32, -0.098);
    addSway(back, 0.03, 1.3, 0.4);
    for (const side of [-1, 1]) {
      const panel = add(hips, new RoundedBoxGeometry(0.135, 0.6, 0.04, 3, 0.02), outfit, side * 0.125, -0.31, -0.012);
      panel.rotation.z = side * 0.1;
      add(panel, new THREE.BoxGeometry(0.018, 0.56, 0.045), outfit2, side * -0.056, 0, 0.002);
      addSway(panel, 0.028, 1.35, 0.5 + side * 0.3);
    }
    // white hanging sash
    const sash = add(hips, new RoundedBoxGeometry(0.06, 0.5, 0.028, 2, 0.012), outfit2, 0.105, -0.24, 0.088);
    sash.rotation.z = 0.06;
    addSway(sash, 0.03, 1.5, 0.6);
    add(hips, new THREE.BoxGeometry(0.07, 0.05, 0.03), accent, 0.1, 0.0, 0.09);
  } else if (look.coat === "haori") {
    const back = add(hips, new RoundedBoxGeometry(0.35, 0.72, 0.045, 3, 0.02), outfit2, 0, -0.36, -0.105);
    addSway(back, 0.025, 1.2, 0.4);
    for (const side of [-1, 1]) {
      const panel = add(hips, new RoundedBoxGeometry(0.155, 0.7, 0.042, 3, 0.02), outfit2, side * 0.135, -0.35, -0.006);
      panel.rotation.z = side * 0.07;
      add(panel, new THREE.BoxGeometry(0.016, 0.66, 0.046), outfit, side * -0.068, 0, 0.002);
      add(panel, new THREE.BoxGeometry(0.02, 0.62, 0.014), accent, side * -0.052, 0, 0.026);
      addSway(panel, 0.022, 1.25, 0.5 + side * 0.3);
    }
  } else if (look.coat === "jacket") {
    add(hips, new RoundedBoxGeometry(hipW + 0.035, 0.15, 0.195, 3, 0.05), outfit, 0, -0.015, 0);
    add(hips, new THREE.BoxGeometry(0.03, 0.12, 0.014), accent, 0.06, -0.005, 0.1);
    ring(hips, accent, 0.062, 0.125, -0.005, 0.055, 0.008);
  } else {
    const gown = look.coat === "gown";
    const skirtH = gown ? 0.56 : 0.33;
    const hemR = gown ? 0.34 : 0.285;
    add(hips, new THREE.CylinderGeometry(0.15, hemR, skirtH, 24, 1, true), skirtMat, 0, 0.04 - skirtH / 2, 0);
    ring(hips, gown ? metalMat : outfit2, hemR - 0.004, 0, 0.045 - skirtH, 0, 0.014);
    if (spec.slug === "kaguya") {
      const panel = add(hips, new RoundedBoxGeometry(0.115, 0.54, 0.028, 2, 0.012), outfit2, 0, -0.25, 0.188);
      panel.rotation.x = -0.3;
      const sash2 = add(hips, new RoundedBoxGeometry(0.06, 0.42, 0.03, 2, 0.012), metalMat, -0.09, -0.2, 0.17);
      sash2.rotation.x = -0.28;
      sash2.rotation.z = -0.08;
      // gold shoulder trim
      for (const side of [-1, 1]) add(chest, new RoundedBoxGeometry(0.07, 0.022, 0.2, 2, 0.01), metalMat, side * 0.145, 0.185, 0);
    } else if (spec.slug === "lilith") {
      // white ruffle layer under the black dress
      const ruffle = std(spec.outfit2, 0.62, 0.04);
      ruffle.side = THREE.DoubleSide;
      add(hips, new THREE.CylinderGeometry(0.2, 0.3, 0.11, 24, 1, true), ruffle, 0, -0.275, 0);
      ring(hips, accent, 0.305, 0, -0.33, 0, 0.012);
      for (const side of [-1, 1]) {
        const bow = add(hips, new RoundedBoxGeometry(0.08, 0.07, 0.03, 2, 0.015), accent, side * 0.1, 0.05, -0.1);
        bow.rotation.z = side * 0.4;
      }
    } else if (spec.slug === "sumire") {
      for (const side of [-1, 1]) {
        const ribbon = add(hips, new RoundedBoxGeometry(0.045, 0.34, 0.028, 2, 0.012), outfit2, side * 0.165, -0.16, 0.12);
        ribbon.rotation.x = -0.26;
        ribbon.rotation.z = side * -0.12;
        addSway(ribbon, 0.04, 1.6, 0.5 + side);
      }
    } else if (spec.slug === "noa") {
      for (const side of [-1, 1]) {
        const frill = add(hips, new RoundedBoxGeometry(0.075, 0.06, 0.03, 2, 0.015), accent, side * 0.09, 0.085, 0.09);
        frill.rotation.z = side * 0.5;
      }
    }
  }

  /* ---------- arms ---------- */
  const sleeveMat =
    look.coat === "haori"
      ? outfit2
      : look.coat === "gown"
        ? outfit
        : look.sleeves === "detached"
          ? spec.slug === "sumire"
            ? outfit
            : outfit2
          : outfit;
  const bareArms = look.sleeves === "detached";
  const upperMat = bareArms ? skin : sleeveMat;
  const shoulderMat = bareArms ? skin : sleeveMat;
  const handMat = spec.slug === "ren" || spec.slug === "hayate" ? dark : skin;

  const buildArm = (side: -1 | 1) => {
    const arm = pivot(chest, side * (shoulderX + 0.042), 0.165, 0);
    arm.rotation.z = side * 0.09;
    add(arm, new THREE.SphereGeometry(0.063, 12, 10), shoulderMat, 0, 0, 0);
    if (bareArms) {
      // shoulder strap of the detached sleeve set
      add(arm, new THREE.TorusGeometry(0.046, 0.008, 6, 12), accent, 0, -0.03, 0).rotation.x = Math.PI / 2;
    } else if (look.coat === "haori" || look.coat === "gown") {
      ring(arm, accent, 0.062, 0, -0.02, 0, 0.008);
    }
    add(arm, new THREE.CapsuleGeometry(0.043, 0.2, 5, 10), upperMat, 0, -0.135, 0);
    if (!bareArms) ring(arm, accent, 0.045, 0, -0.235, 0, 0.008);
    const lower = pivot(arm, 0, -0.28, 0);
    if (look.sleeves === "haori" || look.sleeves === "wide") {
      const wideMat = std(look.coat === "haori" ? spec.outfit2 : spec.outfit, 0.62, 0.05);
      wideMat.side = THREE.DoubleSide;
      add(lower, new THREE.CylinderGeometry(0.05, 0.09, 0.3, 16, 1, true), wideMat, 0, -0.13, 0);
      ring(lower, accent, 0.088, 0, -0.275, 0, 0.01);
    } else if (bareArms) {
      add(lower, new THREE.CapsuleGeometry(0.047, 0.15, 5, 10), sleeveMat, 0, -0.1, 0);
      ring(lower, accent, 0.05, 0, -0.025, 0, 0.01);
      ring(lower, markMat(), 0.048, 0, -0.185, 0, 0.008);
    } else {
      add(lower, new THREE.CapsuleGeometry(0.037, 0.17, 5, 10), sleeveMat, 0, -0.1, 0);
      ring(lower, accent, 0.04, 0, -0.195, 0, 0.008);
    }
    add(lower, new THREE.SphereGeometry(0.043, 10, 8), handMat, 0, -0.275, 0);
    return { arm, lower };
  };
  function markMat() {
    return outfit;
  }
  const armL = buildArm(-1);
  const armR = buildArm(1);

  /* ---------- legs ---------- */
  const buildLeg = (side: -1 | 1) => {
    const leg = pivot(hips, side * (isF ? 0.075 : 0.088), -0.02, 0);
    const thighMat = look.legs === "pants" ? outfit : skin;
    add(leg, new THREE.CapsuleGeometry(0.06, 0.24, 5, 12), thighMat, 0, -0.17, 0);
    if (look.legs === "thighhighs" || look.legs === "stockings") {
      add(leg, new THREE.CylinderGeometry(0.065, 0.061, 0.2, 12), dark, 0, -0.265, 0);
      if (look.legs === "thighhighs") ring(leg, accent, 0.064, 0, -0.16, 0, 0.01);
    } else if (look.legs === "pants") {
      add(leg, new THREE.CylinderGeometry(0.05, 0.053, 0.08, 12), dark, 0, -0.4, 0);
    } else if (look.legs === "boots") {
      ring(leg, metalMat, 0.062, 0, -0.2, 0, 0.011);
    }
    const knee = pivot(leg, 0, -0.44, 0);
    const shinMat = look.legs === "pants" ? outfit : look.legs === "boots" ? outfit : dark;
    add(knee, new THREE.CapsuleGeometry(0.047, 0.24, 5, 12), shinMat, 0, -0.17, 0);
    ring(knee, look.legs === "boots" ? metalMat : accent, 0.05, 0, -0.02, 0, 0.009);
    const foot = pivot(knee, 0, -0.42, 0);
    const shoe = add(foot, new RoundedBoxGeometry(0.1, 0.075, 0.25, 3, 0.03), look.legs === "boots" ? outfit : dark, 0, -0.012, 0.058);
    shoe.rotation.x = 0.02;
    add(foot, new THREE.BoxGeometry(0.085, 0.012, 0.16), look.legs === "boots" ? metalMat : accent, 0, -0.054, 0.05);
    return { leg, knee, foot };
  };
  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  /* ---------- weapons ---------- */
  if (look.sword === "katana") {
    const katana = pivot(hips, -0.17, 0.03, -0.02);
    katana.rotation.x = 0.4;
    katana.rotation.z = -0.14;
    add(katana, new THREE.CylinderGeometry(0.021, 0.018, 0.74, 12), dark, 0, -0.31, 0);
    add(katana, new THREE.CylinderGeometry(0.023, 0.023, 0.03, 12), metalMat, 0, 0.055, 0);
    add(katana, new THREE.CylinderGeometry(0.02, 0.02, 0.02, 12), metalMat, 0, -0.67, 0);
    add(katana, new THREE.CylinderGeometry(0.047, 0.047, 0.014, 18), metalMat, 0, 0.075, 0);
    add(katana, new THREE.CylinderGeometry(0.018, 0.016, 0.2, 12), std(0x2a2d45, 0.6, 0.1), 0, 0.18, 0);
    for (let i = 0; i < 4; i++) ring(katana, accent, 0.019, 0, 0.11 + i * 0.045, 0, 0.006);
    const tassel = add(katana, new THREE.CapsuleGeometry(0.007, 0.1, 3, 6), accent, 0.02, 0.24, 0.02);
    tassel.rotation.z = -0.3;
    addSway(tassel, 0.14, 2.0, 0.5);
  } else if (look.sword === "twin") {
    for (const side of [-1, 1]) {
      const blade = add(hips, new RoundedBoxGeometry(0.036, 0.62, 0.022, 2, 0.01), dark, side * 0.07, -0.07, -0.118);
      blade.rotation.z = side * 0.55;
      blade.rotation.x = 0.12;
      const edge = add(blade, new THREE.BoxGeometry(0.009, 0.52, 0.026), accent, side * 0.014, 0, 0.002);
      edge.rotation.z = 0;
      const hilt = add(blade, new THREE.CylinderGeometry(0.022, 0.022, 0.03, 10), accent, 0, 0.33, 0);
      hilt.rotation.x = Math.PI / 2;
    }
  }

  /* ---------- skeleton map + idle ---------- */
  const boneMap: Record<string, THREE.Object3D> = {
    hips,
    spine,
    chest,
    neck,
    head,
    leftUpperArm: armL.arm,
    rightUpperArm: armR.arm,
    leftLowerArm: armL.lower,
    rightLowerArm: armR.lower,
    leftUpperLeg: legL.leg,
    rightUpperLeg: legR.leg,
    leftLowerLeg: legL.knee,
    rightLowerLeg: legR.knee,
    leftFoot: legL.foot,
    rightFoot: legR.foot,
  };
  const rest: Record<string, Rest> = {};
  for (const key of Object.keys(boneMap)) {
    const node = boneMap[key];
    rest[key] = { x: node.rotation.x, y: node.rotation.y, z: node.rotation.z };
  }
  const apply = (key: string, dx = 0, dy = 0, dz = 0) => {
    const node = boneMap[key];
    const base = rest[key];
    node.rotation.set(base.x + dx, base.y + dy, base.z + dz);
  };

  let clock = phase;
  let disposed = false;
  const update = (dt: number) => {
    clock += dt;
    for (const item of sway) {
      const w = Math.sin(clock * item.speed + item.phase);
      item.obj.rotation.x = item.baseX + Math.sin(clock * item.speed * 0.8 + item.phase) * item.amp * 0.6;
      item.obj.rotation.z = item.baseZ + w * item.amp;
    }
    if (!npc) return;
    // NPC idle: breathing, slow weight shift and a look around the street.
    const t = clock;
    const breathe = Math.sin(t * 1.5);
    hips.position.x = Math.sin(t * 0.45) * 0.012;
    hips.rotation.z = rest.hips.z + Math.sin(t * 0.5) * 0.028;
    apply("spine", breathe * 0.012, Math.sin(t * 0.4) * 0.07, 0);
    apply("chest", breathe * 0.02, Math.sin(t * 0.4 + 0.3) * 0.04, 0);
    apply("neck", 0, Math.sin(t * 0.32 + 1.1) * 0.26, 0);
    apply("head", Math.sin(t * 0.27) * 0.045, Math.sin(t * 0.3) * 0.12, 0);
    apply("leftUpperArm", Math.sin(t * 0.9) * 0.045, 0, 0);
    apply("rightUpperArm", -Math.sin(t * 0.9) * 0.045, 0, 0);
    apply("leftLowerArm", -0.14 - Math.sin(t * 0.8) * 0.04, 0, 0);
    apply("rightLowerArm", -0.14 - Math.sin(t * 0.8 + 0.6) * 0.04, 0, 0);
  };

  return {
    scene,
    update,
    humanoid: { getNormalizedBoneNode: (name: string) => boneMap[name] ?? null },
    expressionManager: {
      setValue(name: string, weight: number) {
        if (name !== "blink") return;
        const closed = Math.max(0.1, 1 - Math.max(0, Math.min(1, weight)) * 0.92);
        for (const eye of eyeGroups) eye.scale.y = closed;
      },
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          const m = mat as THREE.MeshStandardMaterial;
          m.map?.dispose();
          m.dispose();
        }
      });
    },
  };
}
