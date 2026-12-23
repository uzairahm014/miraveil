import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { CharacterAppearance } from "./types";

export type Pose = "stand" | "sit" | "sleep";

export type CharacterRig = {
  group: THREE.Group;
  update: (time: number, speed: number, grounded: boolean, sprint: boolean, pose: Pose, dt: number) => void;
  dispose: () => void;
};

let gradient: THREE.DataTexture | null = null;

function toonGradient(): THREE.DataTexture {
  if (!gradient) {
    const data = new Uint8Array([32, 96, 170, 255]);
    const texture = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
    texture.minFilter = THREE.NearestFilter;
    texture.magFilter = THREE.NearestFilter;
    texture.needsUpdate = true;
    gradient = texture;
  }
  return gradient;
}

function toon(color: number, extra: Partial<THREE.MeshToonMaterialParameters> = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), ...extra });
}

function flat(color: number, extra: Partial<THREE.MeshBasicMaterialParameters> = {}) {
  return new THREE.MeshBasicMaterial({ color, ...extra });
}

function limbGeometry(radius: number, length: number): THREE.CapsuleGeometry {
  return new THREE.CapsuleGeometry(radius, length, 5, 10);
}

function shade(mesh: THREE.Mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  return mesh;
}

function outline(mesh: THREE.Mesh, thickness = 1.06) {
  const shell = new THREE.Mesh(mesh.geometry, flat(0x04050a, { side: THREE.BackSide }));
  shell.scale.setScalar(thickness);
  shell.castShadow = false;
  shell.receiveShadow = false;
  mesh.add(shell);
}

function part(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: [number, number, number],
  options: { rotation?: [number, number, number]; scale?: [number, number, number]; outline?: number } = {},
) {
  const mesh = shade(new THREE.Mesh(geometry, material));
  mesh.position.set(...position);
  if (options.rotation) mesh.rotation.set(...options.rotation);
  if (options.scale) mesh.scale.set(...options.scale);
  if (options.outline) outline(mesh, options.outline);
  parent.add(mesh);
  return mesh;
}

function faceFeature(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

export function buildCharacter(look: CharacterAppearance, outlineScale = 1.055): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.scale.setScalar(look.height / 1.75);

  const skin = toon(look.skin);
  const eyeMat = flat(look.eye ?? 0x2a2030);
  const hairMat = toon(look.hair);
  const jacketMat = toon(look.jacket);
  const pantsMat = toon(look.pants);
  const accentMat = toon(look.accent);
  const darkMat = toon(0x14151d);
  const whiteMat = toon(0xf3f3fa);
  const shoeMat = toon(0x11121a);

  // hips and coat
  part(body, new RoundedBoxGeometry(0.36, 0.2, 0.24, 3, 0.05), pantsMat, [0, 0.95, 0], { outline: outlineScale });
  part(body, new THREE.CylinderGeometry(0.2, 0.32, 0.32, 14, 1, true), jacketMat, [0, 0.84, 0], {
    outline: outlineScale,
  });

  const torso = new THREE.Group();
  torso.position.y = 1.16;
  body.add(torso);
  part(torso, new RoundedBoxGeometry(0.44, 0.5, 0.26, 4, 0.07), jacketMat, [0, 0, 0], { outline: outlineScale });
  part(torso, new THREE.BoxGeometry(0.022, 0.42, 0.012), accentMat, [0, -0.01, 0.133]);
  part(torso, new THREE.BoxGeometry(0.15, 0.03, 0.012), flat(look.accent), [0.06, 0.17, 0.136]);
  part(torso, new RoundedBoxGeometry(0.46, 0.06, 0.28, 3, 0.02), darkMat, [0, -0.27, 0]);

  // collar
  part(torso, new THREE.BoxGeometry(0.16, 0.06, 0.1), jacketMat, [-0.11, 0.25, 0.04], {
    rotation: [0, 0, 0.3],
    outline: outlineScale,
  });
  part(torso, new THREE.BoxGeometry(0.16, 0.06, 0.1), jacketMat, [0.11, 0.25, 0.04], {
    rotation: [0, 0, -0.3],
    outline: outlineScale,
  });

  if (look.apron) {
    part(torso, new THREE.BoxGeometry(0.34, 0.38, 0.016), toon(0x2e2a34), [0, -0.08, 0.14], { outline: outlineScale });
    part(torso, new THREE.BoxGeometry(0.2, 0.1, 0.02), toon(0x2e2a34), [0, -0.28, 0.15]);
  }

  if (look.headphones) {
    part(torso, new THREE.TorusGeometry(0.18, 0.016, 8, 24, Math.PI), flat(0x1c1f2c), [0, 0.34, -0.01], {
      rotation: [0.1, 0, 0],
    });
    part(torso, new THREE.CylinderGeometry(0.05, 0.05, 0.035, 12), flat(0x272b3a), [-0.175, 0.16, 0], {
      rotation: [0, 0, Math.PI / 2],
    });
    part(torso, new THREE.CylinderGeometry(0.05, 0.05, 0.035, 12), flat(0x272b3a), [0.175, 0.16, 0], {
      rotation: [0, 0, Math.PI / 2],
    });
  }

  // backpack
  part(torso, new RoundedBoxGeometry(0.3, 0.36, 0.16, 3, 0.04), toon(0x222539), [0, -0.02, -0.2], {
    outline: outlineScale,
  });
  part(torso, new THREE.BoxGeometry(0.05, 0.34, 0.02), accentMat, [0.1, -0.02, -0.285]);

  // neck + head
  part(torso, new THREE.CylinderGeometry(0.055, 0.06, 0.09, 10), skin, [0, 0.28, 0]);
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.34, 0);
  torso.add(headPivot);
  const head = new THREE.Group();
  headPivot.add(head);

  part(head, new THREE.SphereGeometry(0.172, 24, 18), skin, [0, 0.09, 0], {
    scale: [0.98, 1.05, 0.95],
    outline: outlineScale,
  });
  part(head, new THREE.ConeGeometry(0.045, 0.09, 8), skin, [0, 0.02, 0.02], { rotation: [Math.PI, 0, 0] });
  part(head, new THREE.SphereGeometry(0.026, 10, 8), skin, [-0.17, 0.1, 0], { scale: [0.6, 1, 0.7] });
  part(head, new THREE.SphereGeometry(0.026, 10, 8), skin, [0.17, 0.1, 0], { scale: [0.6, 1, 0.7] });

  // face
  const eyeGroup = new THREE.Group();
  head.add(eyeGroup);
  for (const side of [-1, 1]) {
    faceFeature(eyeGroup, new THREE.SphereGeometry(0.03, 12, 10), whiteMat, [side * 0.062, 0.112, 0.148]);
    faceFeature(eyeGroup, new THREE.SphereGeometry(0.016, 12, 10), eyeMat, [side * 0.062, 0.11, 0.17]);
    faceFeature(eyeGroup, new THREE.SphereGeometry(0.0075, 10, 8), flat(0x0a0812), [side * 0.062, 0.109, 0.181]);
    faceFeature(eyeGroup, new THREE.SphereGeometry(0.006, 8, 8), flat(0xffffff), [side * 0.057, 0.119, 0.181]);
    part(head, new THREE.BoxGeometry(0.055, 0.008, 0.01), hairMat, [side * 0.062, 0.152, 0.158], {
      rotation: [0, 0, side * 0.1],
    });
    faceFeature(head, new THREE.CircleGeometry(0.021, 10), new THREE.MeshBasicMaterial({ color: 0xe98c9a, transparent: true, opacity: 0.35 }), [side * 0.105, 0.072, 0.136]);
  }
  faceFeature(head, new THREE.ConeGeometry(0.011, 0.032, 6), skin, [0, 0.088, 0.171]);
  faceFeature(head, new THREE.BoxGeometry(0.045, 0.008, 0.006), flat(0xa86970), [0, 0.045, 0.163]);

  // hair
  const hair = new THREE.Group();
  head.add(hair);
  part(hair, new THREE.SphereGeometry(0.181, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.47), hairMat, [0, 0.095, -0.008], {
    scale: [1.02, 1.02, 1.03],
    outline: outlineScale,
  });
  part(hair, new THREE.SphereGeometry(0.16, 18, 14), hairMat, [0, 0.12, -0.055], { scale: [1.02, 0.95, 0.9] });

  const bangs: [number, number, number, number, number][] = [
    [-0.12, 0.17, 0.13, 0.19, -0.25],
    [-0.06, 0.18, 0.148, 0.2, 0.1],
    [0.01, 0.185, 0.152, 0.18, -0.06],
    [0.08, 0.18, 0.145, 0.2, 0.2],
    [0.13, 0.17, 0.125, 0.16, 0.35],
  ];
  for (const [x, y, z, len, rot] of bangs) {
    part(hair, new THREE.ConeGeometry(0.036, len, 6), hairMat, [x, y - len * 0.22, z], {
      rotation: [0.55, 0, rot],
      scale: [1, 1, 0.55],
    });
  }

  let hairTail: THREE.Group | null = null;
  if (look.hairStyle === "bob" || look.hairStyle === "long" || look.hairStyle === "ponytail") {
    const length = look.hairStyle === "bob" ? 0.2 : look.hairStyle === "long" ? 0.44 : 0.28;
    part(hair, new RoundedBoxGeometry(0.29, length, 0.13, 3, 0.05), hairMat, [0, 0.04 - length * 0.4, -0.12], {
      outline: outlineScale,
    });
    part(hair, new THREE.BoxGeometry(0.075, length * 0.9, 0.09), hairMat, [-0.154, 0.06 - length * 0.28, -0.01]);
    part(hair, new THREE.BoxGeometry(0.075, length * 0.9, 0.09), hairMat, [0.154, 0.06 - length * 0.28, -0.01]);
  }
  if (look.hairStyle === "ponytail") {
    hairTail = new THREE.Group();
    hairTail.position.set(0, 0.17, -0.16);
    hair.add(hairTail);
    part(hairTail, new THREE.CapsuleGeometry(0.045, 0.26, 4, 8), hairMat, [0, -0.16, -0.04], {
      rotation: [0.25, 0, 0],
      outline: outlineScale,
    });
    part(hairTail, new THREE.SphereGeometry(0.055, 10, 8), accentMat, [0, 0.01, 0]);
  }
  if (look.hairStyle === "bun") {
    part(hair, new THREE.SphereGeometry(0.075, 12, 10), hairMat, [0, 0.25, -0.11], { outline: outlineScale });
    part(hair, new THREE.TorusGeometry(0.055, 0.01, 6, 14), accentMat, [0, 0.23, -0.11], {
      rotation: [Math.PI / 2, 0, 0],
    });
  }
  if (look.hairStyle === "spiky") {
    for (let i = 0; i < 7; i++) {
      const angle = -0.9 + i * 0.3;
      part(hair, new THREE.ConeGeometry(0.035, 0.18, 5), hairMat, [Math.sin(angle) * 0.13, 0.22, Math.cos(angle) * 0.09 - 0.03], {
        rotation: [0.9, 0, angle * 0.7],
      });
    }
  }
  if (look.hairStyle === "twin") {
    hairTail = new THREE.Group();
    hairTail.position.set(0, 0.2, -0.1);
    hair.add(hairTail);
    for (const side of [-1, 1]) {
      part(hair, new RoundedBoxGeometry(0.075, 0.36, 0.085, 3, 0.03), hairMat, [side * 0.17, -0.06, -0.07], {
        rotation: [0.12, 0, side * 0.16],
        outline: outlineScale,
      });
      part(hairTail, new THREE.SphereGeometry(0.042, 10, 8), accentMat, [side * 0.17, 0.015, -0.06]);
    }
  }
  if (look.hairStyle === "wolf") {
    part(hair, new RoundedBoxGeometry(0.3, 0.3, 0.12, 3, 0.05), hairMat, [0, 0.0, -0.13], { outline: outlineScale });
    for (const side of [-1, 1]) {
      part(hair, new RoundedBoxGeometry(0.07, 0.3, 0.09, 3, 0.03), hairMat, [side * 0.152, -0.02, 0.01], {
        rotation: [0, 0, side * -0.08],
      });
      part(hair, new THREE.ConeGeometry(0.04, 0.16, 5), hairMat, [side * 0.13, 0.235, -0.02], {
        rotation: [0.3, 0, side * 0.55],
      });
    }
  }

  if (look.glasses) {
    const glassMat = flat(0x1b1e2a);
    part(head, new THREE.BoxGeometry(0.07, 0.05, 0.008), glassMat, [-0.062, 0.112, 0.17]);
    part(head, new THREE.BoxGeometry(0.07, 0.05, 0.008), glassMat, [0.062, 0.112, 0.17]);
    part(head, new THREE.BoxGeometry(0.05, 0.006, 0.008), glassMat, [0, 0.112, 0.17]);
  }
  if (look.cap) {
    part(hair, new THREE.CylinderGeometry(0.15, 0.16, 0.1, 14), accentMat, [0, 0.22, -0.01], { outline: outlineScale });
    part(hair, new THREE.BoxGeometry(0.24, 0.02, 0.15), accentMat, [0, 0.19, 0.14], { rotation: [-0.12, 0, 0] });
  }

  if (look.scarf) {
    part(torso, new THREE.TorusGeometry(0.105, 0.042, 8, 20), accentMat, [0, 0.27, 0.01], {
      rotation: [Math.PI / 2, 0, 0],
    });
    part(torso, new RoundedBoxGeometry(0.11, 0.34, 0.05, 3, 0.02), toon(look.accent), [-0.09, 0.06, 0.15], {
      rotation: [0, 0, 0.12],
      outline: outlineScale,
    });
  }

  // arms
  const arms: Record<string, THREE.Group> = {};
  for (const side of [-1, 1] as const) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.275, 0.19, 0);
    torso.add(shoulder);
    arms[side === -1 ? "left" : "right"] = shoulder;
    part(shoulder, new THREE.SphereGeometry(0.085, 12, 10), jacketMat, [0, 0, 0], { outline: outlineScale });
    part(shoulder, limbGeometry(0.062, 0.2), jacketMat, [0, -0.15, 0], { outline: outlineScale });
    const elbow = new THREE.Group();
    elbow.position.y = -0.29;
    shoulder.add(elbow);
    part(elbow, limbGeometry(0.052, 0.18), jacketMat, [0, -0.12, 0]);
    part(elbow, new THREE.CylinderGeometry(0.055, 0.05, 0.04, 10), accentMat, [0, -0.22, 0]);
    part(elbow, new THREE.SphereGeometry(0.05, 10, 8), skin, [0, -0.26, 0.01]);
    part(elbow, new THREE.CapsuleGeometry(0.016, 0.035, 3, 6), skin, [side * 0.04, -0.25, 0.03], {
      rotation: [0, 0, side * 0.7],
    });
    (shoulder as THREE.Group & { elbow?: THREE.Group }).elbow = elbow;
  }

  // legs
  const legs: Record<string, THREE.Group> = {};
  for (const side of [-1, 1] as const) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.115, 0.9, 0);
    body.add(hip);
    legs[side === -1 ? "left" : "right"] = hip;
    part(hip, limbGeometry(0.082, 0.24), pantsMat, [0, -0.17, 0], { outline: outlineScale });
    const knee = new THREE.Group();
    knee.position.y = -0.34;
    hip.add(knee);
    part(knee, limbGeometry(0.064, 0.22), pantsMat, [0, -0.14, 0]);
    part(knee, new RoundedBoxGeometry(0.13, 0.09, 0.25, 3, 0.03), shoeMat, [0, -0.32, 0.045], {
      outline: outlineScale,
    });
    part(knee, new THREE.BoxGeometry(0.135, 0.025, 0.26), outlineScale > 1.05 ? darkMat : accentMat, [0, -0.365, 0.045]);
    (hip as THREE.Group & { knee?: THREE.Group }).knee = knee;
  }

  const eyes = eyeGroup;
  const headState = { blink: 0 };
  const smooth = (current: number, target: number, rate: number, dt: number) =>
    current + (target - current) * Math.min(1, rate * dt);

  function update(time: number, speed: number, grounded: boolean, sprint: boolean, pose: Pose, dt: number) {
    const move = Math.min(1, speed / 3.2);
    const stride = time * (sprint ? 10.5 : 6.6);
    const swing = Math.sin(stride) * (0.42 + (sprint ? 0.3 : 0)) * move;
    const bob = Math.abs(Math.sin(stride * 2)) * 0.035 * move;
    const breathe = Math.sin(time * 1.7) * 0.008;
    const rate = 12;

    body.position.y = smooth(body.position.y, pose === "stand" ? bob + breathe : -0.32, 8, dt);
    torso.rotation.x = smooth(torso.rotation.x, pose === "sleep" ? 0.25 : 0, 6, dt);
    headPivot.rotation.x = smooth(headPivot.rotation.x, pose === "sleep" ? 0.55 : 0, 6, dt);
    headPivot.rotation.z = smooth(headPivot.rotation.z, pose === "sleep" ? 0.25 : 0, 6, dt);

    const leftHip = legs.left;
    const rightHip = legs.right;
    const leftKnee = (leftHip as THREE.Group & { knee?: THREE.Group }).knee!;
    const rightKnee = (rightHip as THREE.Group & { knee?: THREE.Group }).knee!;
    const leftShoulder = arms.left;
    const rightShoulder = arms.right;
    const leftElbow = (leftShoulder as THREE.Group & { elbow?: THREE.Group }).elbow!;
    const rightElbow = (rightShoulder as THREE.Group & { elbow?: THREE.Group }).elbow!;

    if (pose !== "stand") {
      leftHip.rotation.x = smooth(leftHip.rotation.x, -1.35, 6, dt);
      rightHip.rotation.x = smooth(rightHip.rotation.x, -1.35, 6, dt);
      leftKnee.rotation.x = smooth(leftKnee.rotation.x, 1.3, 6, dt);
      rightKnee.rotation.x = smooth(rightKnee.rotation.x, 1.3, 6, dt);
      leftShoulder.rotation.x = smooth(leftShoulder.rotation.x, -0.3, 6, dt);
      rightShoulder.rotation.x = smooth(rightShoulder.rotation.x, -0.3, 6, dt);
      leftShoulder.rotation.z = smooth(leftShoulder.rotation.z, 0.15, 6, dt);
      rightShoulder.rotation.z = smooth(rightShoulder.rotation.z, -0.15, 6, dt);
      leftElbow.rotation.x = smooth(leftElbow.rotation.x, -0.4, 6, dt);
      rightElbow.rotation.x = smooth(rightElbow.rotation.x, -0.4, 6, dt);
    } else if (!grounded) {
      leftHip.rotation.x = smooth(leftHip.rotation.x, 0.55, 8, dt);
      rightHip.rotation.x = smooth(rightHip.rotation.x, 0.3, 8, dt);
      leftKnee.rotation.x = smooth(leftKnee.rotation.x, 0.9, 8, dt);
      rightKnee.rotation.x = smooth(rightKnee.rotation.x, 0.7, 8, dt);
      leftShoulder.rotation.x = smooth(leftShoulder.rotation.x, -1.1, 8, dt);
      rightShoulder.rotation.x = smooth(rightShoulder.rotation.x, -1.1, 8, dt);
      leftShoulder.rotation.z = smooth(leftShoulder.rotation.z, 0.45, 8, dt);
      rightShoulder.rotation.z = smooth(rightShoulder.rotation.z, -0.45, 8, dt);
    } else {
      leftHip.rotation.x = smooth(leftHip.rotation.x, swing, rate, dt);
      rightHip.rotation.x = smooth(rightHip.rotation.x, -swing, rate, dt);
      leftKnee.rotation.x = smooth(leftKnee.rotation.x, Math.max(0, -Math.sin(stride + 0.4)) * 0.7 * move, rate, dt);
      rightKnee.rotation.x = smooth(rightKnee.rotation.x, Math.max(0, Math.sin(stride + 0.4)) * 0.7 * move, rate, dt);
      leftShoulder.rotation.x = smooth(leftShoulder.rotation.x, -swing * 0.9, rate, dt);
      rightShoulder.rotation.x = smooth(rightShoulder.rotation.x, swing * 0.9, rate, dt);
      leftShoulder.rotation.z = smooth(leftShoulder.rotation.z, 0.08 + breathe, rate, dt);
      rightShoulder.rotation.z = smooth(rightShoulder.rotation.z, -0.08 - breathe, rate, dt);
      leftElbow.rotation.x = smooth(leftElbow.rotation.x, -0.15 - Math.max(0, swing) * 0.3, rate, dt);
      rightElbow.rotation.x = smooth(rightElbow.rotation.x, -0.15 - Math.max(0, -swing) * 0.3, rate, dt);
    }

    if (hairTail) hairTail.rotation.x = Math.sin(time * 2.2) * 0.06 + move * 0.08;

    // blink
    headState.blink = (time + String(look.hair).length) % 4.6 < 0.09 ? 0.12 : 1;
    eyes.scale.y = smooth(eyes.scale.y, pose === "sleep" ? 0.1 : headState.blink, 18, dt);
  }

  function dispose() {
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else if (material) material.dispose();
      }
    });
  }

  return { group: root, update, dispose };
}

export type CatRig = {
  group: THREE.Group;
  update: (time: number, moving: boolean, dt: number) => void;
  dispose: () => void;
};

export function buildCat(): CatRig {
  const group = new THREE.Group();
  const fur = toon(0x3a4050);
  const pale = toon(0xd9d6cf);
  const dark = toon(0x1b1f28);
  const green = flat(0xb9f26b);

  part(group, new THREE.SphereGeometry(0.16, 14, 10), fur, [0, 0.28, 0], { scale: [0.9, 0.85, 1.35], outline: 1.07 });
  const head = new THREE.Group();
  head.position.set(0, 0.4, 0.24);
  group.add(head);
  part(head, new THREE.SphereGeometry(0.13, 16, 12), fur, [0, 0, 0], { scale: [1, 0.95, 0.95], outline: 1.07 });
  part(head, new THREE.SphereGeometry(0.075, 12, 10), pale, [0, -0.035, 0.08], { scale: [1, 0.7, 0.7] });
  part(head, new THREE.ConeGeometry(0.045, 0.075, 5), fur, [-0.08, 0.11, 0], { rotation: [0, 0, 0.2] });
  part(head, new THREE.ConeGeometry(0.045, 0.075, 5), fur, [0.08, 0.11, 0], { rotation: [0, 0, -0.2] });
  part(head, new THREE.ConeGeometry(0.026, 0.05, 5), toon(0xe7a3b3), [-0.08, 0.105, 0.015], { rotation: [0, 0, 0.2] });
  part(head, new THREE.ConeGeometry(0.026, 0.05, 5), toon(0xe7a3b3), [0.08, 0.105, 0.015], { rotation: [0, 0, -0.2] });
  for (const side of [-1, 1]) {
    faceFeature(head, new THREE.SphereGeometry(0.026, 10, 8), green, [side * 0.052, 0.015, 0.105]);
    faceFeature(head, new THREE.SphereGeometry(0.009, 6, 6), flat(0x0a0b0f), [side * 0.052, 0.017, 0.128]);
    part(head, new THREE.CylinderGeometry(0.002, 0.002, 0.09, 4), pale, [side * 0.09, 0.02, 0.1], {
      rotation: [0, 0, side * 1.1],
    });
  }
  part(head, new THREE.ConeGeometry(0.014, 0.025, 5), toon(0xe7a3b3), [0, -0.02, 0.14], { rotation: [1.2, 0, 0] });

  for (const [x, z] of [
    [-0.09, 0.15],
    [0.09, 0.15],
    [-0.09, -0.15],
    [0.09, -0.15],
  ]) {
    part(group, new THREE.CylinderGeometry(0.035, 0.03, 0.2, 8), dark, [x, 0.12, z]);
    part(group, new THREE.SphereGeometry(0.038, 8, 6), pale, [x, 0.025, z + 0.01]);
  }

  const tail = new THREE.Group();
  tail.position.set(0, 0.32, -0.22);
  group.add(tail);
  part(tail, new THREE.CapsuleGeometry(0.028, 0.24, 4, 8), fur, [0, 0.08, -0.05], {
    rotation: [0.9, 0, 0],
    outline: 1.08,
  });
  part(tail, new THREE.SphereGeometry(0.035, 8, 6), pale, [0, 0.16, -0.16]);

  function update(time: number, moving: boolean, dt: number) {
    const bob = moving ? Math.abs(Math.sin(time * 9)) * 0.025 : Math.sin(time * 1.5) * 0.006;
    group.position.y = bob;
    tail.rotation.z = Math.sin(time * (moving ? 5 : 1.6)) * 0.45;
    tail.rotation.x = Math.sin(time * 2.1) * 0.12;
    head.rotation.y = Math.sin(time * 0.7) * 0.18;
    head.rotation.x = Math.sin(time * 1.2) * 0.04;
    void dt;
  }

  function dispose() {
    group.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
        else mesh.material?.dispose();
      }
    });
  }

  return { group, update, dispose };
}

export function makeQuestMarker(): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 160;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, 128, 160);
  ctx.shadowColor = "#a78bfa";
  ctx.shadowBlur = 24;
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 108px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("!", 64, 76);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.45, 0.56, 1);
  return sprite;
}
