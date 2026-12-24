import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import type { CharacterRig, Pose } from "./character";

type VrmLike = {
  scene: THREE.Group;
  humanoid?: { getNormalizedBoneNode: (name: string) => THREE.Object3D | null };
  expressionManager?: { setValue: (name: string, value: number) => void } | null;
  update: (dt: number) => void;
};

type BoneKey =
  | "hips"
  | "spine"
  | "chest"
  | "neck"
  | "head"
  | "leftUpperArm"
  | "rightUpperArm"
  | "leftLowerArm"
  | "rightLowerArm"
  | "leftUpperLeg"
  | "rightUpperLeg"
  | "leftLowerLeg"
  | "rightLowerLeg"
  | "leftFoot"
  | "rightFoot";
type Bones = Partial<Record<BoneKey, THREE.Object3D | null>>;
type Rot = { x: number; y: number; z: number };

/**
 * A playable Miraveil Worlds avatar for Nightfall. Streams a CC0 VRM model,
 * drops the arms out of the T-pose and drives the humanoid bones with a light
 * procedural idle / walk / run / jump cycle, so no animation clips are needed.
 * `group.scale` is left to the caller (Nightfall scales the wrapper for character height),
 * so the model inside is always the same 1.66 m tall. Height is applied in one place only.
 */
export function buildVrmRig(file: string, onReady: (ok: boolean) => void): CharacterRig {
  const group = new THREE.Group();
  let vrm: VrmLike | null = null;
  let bones: Bones | null = null;
  let base: Partial<Record<BoneKey, Rot>> = {};
  let disposed = false;
  let walkPhase = 0;
  let blend = 0;
  let blinkTimer = 2.4;
  let blinkValue = 0;
  let restHipY: number | null = null;

  const captureBones = () => {
    if (!vrm?.humanoid) return;
    const get = (name: string) => vrm?.humanoid?.getNormalizedBoneNode(name) ?? null;
    const set: Bones = {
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
    const captured: Partial<Record<BoneKey, Rot>> = {};
    (Object.keys(set) as BoneKey[]).forEach((key) => {
      const node = set[key];
      if (node) captured[key] = { x: node.rotation.x, y: node.rotation.y, z: node.rotation.z };
    });
    // Lower the arms out of the T-pose. The same measured approach as the Worlds
    // player works for any VRM bone roll because it compares world drop distances.
    const lowerArm = (armKey: "leftUpperArm" | "rightUpperArm", lowerKey: "leftLowerArm" | "rightLowerArm") => {
      const arm = set[armKey];
      const lower = set[lowerKey];
      const b = captured[armKey];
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
    bones = set;
    base = captured;
  };

  (async () => {
    try {
      const loader = new GLTFLoader();
      loader.register((parser) => new VRMLoaderPlugin(parser));
      const gltf = await loader.loadAsync(file);
      if (disposed) return;
      const loaded = gltf.userData.vrm as VrmLike | undefined;
      if (!loaded) throw new Error("This file is not a VRM avatar.");
      const utils = VRMUtils as unknown as {
        removeUnnecessaryVertices?: (o: THREE.Object3D) => void;
        combineSkeletons?: (o: THREE.Object3D) => void;
      };
      try {
        utils.removeUnnecessaryVertices?.(gltf.scene);
        utils.combineSkeletons?.(gltf.scene);
      } catch {
        /* optional cleanup */
      }
      loaded.scene.rotation.y = 0;
      VRMUtils.rotateVRM0(loaded as never);
      loaded.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(loaded.scene);
      const size = box.getSize(new THREE.Vector3());
      const targetHeight = 1.66;
      if (size.y > 0.01) loaded.scene.scale.setScalar(targetHeight / size.y);
      loaded.scene.updateMatrixWorld(true);
      const framed = new THREE.Box3().setFromObject(loaded.scene);
      const centre = framed.getCenter(new THREE.Vector3());
      loaded.scene.position.x -= centre.x;
      loaded.scene.position.z -= centre.z;
      loaded.scene.position.y -= framed.min.y;
      loaded.scene.traverse((obj) => {
        obj.frustumCulled = false;
        if (obj instanceof THREE.SkinnedMesh) {
          obj.castShadow = true;
          obj.receiveShadow = false;
        }
      });
      loaded.update(0);
      vrm = loaded;
      group.add(loaded.scene);
      captureBones();
      if (!disposed) onReady(true);
    } catch {
      if (!disposed) onReady(false);
    }
  })();

  const update = (time: number, speed: number, grounded: boolean, sprint: boolean, pose: Pose, dt: number) => {
    if (!vrm || disposed) return;
    const step = Math.max(0, dt);
    if (speed > 0.2) walkPhase += step * speed * (sprint ? 1.95 : 2.2);
    blend += (Math.min(1, speed / 2.4) - blend) * Math.min(1, step * 9);
    const set = (key: BoneKey, dx = 0, dy = 0, dz = 0) => {
      const node = bones?.[key];
      const r = base[key];
      if (!node || !r) return;
      node.rotation.set(r.x + dx, r.y + dy, r.z + dz);
    };
    const seated = pose === "sit" || pose === "sleep";
    if (seated) {
      // Rest on a seat instead of standing through it: bent legs, relaxed arms, low hips.
      set("leftUpperLeg", -1.32);
      set("rightUpperLeg", -1.32);
      set("leftLowerLeg", 1.48);
      set("rightLowerLeg", 1.48);
      set("leftFoot", 0.12);
      set("rightFoot", 0.12);
      set("leftUpperArm", -0.3);
      set("rightUpperArm", -0.3);
      set("leftLowerArm", -0.62);
      set("rightLowerArm", -0.62);
      set("spine", 0.07 + Math.sin(time * 0.8) * 0.012);
      set("chest", Math.sin(time * 0.8) * 0.01);
      set("neck", 0.02);
      set("head", pose === "sleep" ? 0.3 : Math.sin(time * 0.32) * 0.09);
      const hipsSit = bones?.hips;
      if (hipsSit && base.hips) {
        if (restHipY === null) restHipY = hipsSit.position.y;
        hipsSit.position.y = restHipY - 0.4;
      }
      blinkTimer -= step;
      if (blinkTimer <= 0) {
        blinkValue = 1;
        blinkTimer = 2.4 + Math.random() * 3.2;
      }
      blinkValue = Math.max(0, blinkValue - step * 7);
      try {
        vrm.expressionManager?.setValue("blink", pose === "sleep" ? 1 : Math.min(1, Math.max(0, blinkValue)));
      } catch {
        /* model has no blink expression */
      }
      vrm.update(step);
      return;
    }
    const air = !grounded;
    const stride = Math.sin(walkPhase);
    const stride2 = Math.sin(walkPhase + Math.PI);
    const runK = sprint ? 1.12 : 0.88;

    // legs
    const legSwing = (air ? 0.3 : stride * 0.62 * runK) * blend;
    set("leftUpperLeg", air ? -0.42 : legSwing);
    set("rightUpperLeg", air ? -0.16 : -legSwing);
    set("leftLowerLeg", air ? 0.85 : Math.max(0, -Math.sin(walkPhase - 0.5)) * 0.92 * runK * blend);
    set("rightLowerLeg", air ? 0.5 : Math.max(0, -Math.sin(walkPhase + Math.PI - 0.5)) * 0.92 * runK * blend);
    set("leftFoot", air ? 0.2 : Math.max(0, stride) * 0.24 * blend);
    set("rightFoot", air ? 0.2 : Math.max(0, stride2) * 0.24 * blend);

    // arms swing opposite to the legs
    const armSwing = (air ? 0.32 : stride2 * 0.4 * runK) * blend;
    set("leftUpperArm", armSwing - 0.06 * blend, 0, Math.sin(time * 1.6) * 0.018);
    set("rightUpperArm", -armSwing - 0.06 * blend, 0, -Math.sin(time * 1.6) * 0.018);
    set("leftLowerArm", -0.2 - Math.max(0, stride2) * 0.34 * blend - (air ? 0.5 : 0));
    set("rightLowerArm", -0.2 - Math.max(0, stride) * 0.34 * blend - (air ? 0.5 : 0));

    // torso, head and idle breathing
    const breathe = Math.sin(time * 1.5) * 0.012;
    set("hips", 0.03 + blend * 0.09, Math.sin(walkPhase) * 0.05 * blend, 0);
    set("spine", 0.02 + breathe, Math.sin(walkPhase) * -0.045 * blend, 0);
    set("chest", breathe * 0.8, Math.sin(walkPhase) * 0.035 * blend, 0);
    set("neck", 0.01, Math.sin(time * 0.5) * 0.05 * (1 - blend * 0.5), 0);
    set("head", air ? -0.08 : -0.02, Math.sin(time * 0.42) * 0.1 * (1 - blend * 0.6), 0);

    const hips = bones?.hips;
    if (hips && base.hips) {
      if (restHipY === null) restHipY = hips.position.y;
      hips.position.y = restHipY + (air ? 0 : Math.abs(Math.sin(walkPhase)) * 0.032 * blend);
    }

    // blink
    blinkTimer -= step;
    if (blinkTimer <= 0) {
      blinkValue = 1;
      blinkTimer = 2.4 + Math.random() * 3.2;
    }
    blinkValue = Math.max(0, blinkValue - step * 7);
    try {
      vrm.expressionManager?.setValue("blink", Math.min(1, Math.max(0, blinkValue)));
    } catch {
      /* model has no blink expression */
    }
    vrm.update(step);
  };

  const dispose = () => {
    disposed = true;
    if (!vrm) return;
    group.remove(vrm.scene);
    vrm.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const mat = m as THREE.MeshStandardMaterial | undefined;
          mat?.map?.dispose();
          mat?.dispose();
        });
      }
    });
    vrm = null;
    bones = null;
    base = {};
  };

  return { group, update, dispose };
}
