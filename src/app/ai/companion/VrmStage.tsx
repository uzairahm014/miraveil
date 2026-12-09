"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";

export type VrmExpression = "neutral" | "happy" | "sad" | "angry" | "relaxed" | "surprised";

export type VrmAppearance = {
  hairColor?: string;
  eyeColor?: string;
  outfitColor?: string;
};

function tintAvatar(vrm: VrmCore, appearance: VrmAppearance) {
  vrm.scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      const name = material.name || "";
      const color = (material as THREE.MeshStandardMaterial).color;
      if (!(color instanceof THREE.Color)) continue;
      if (appearance.hairColor && /_HAIR/i.test(name)) color.set(appearance.hairColor);
      if (appearance.eyeColor && /EyeIris|EyeExtra/i.test(name)) color.set(appearance.eyeColor);
      if (appearance.outfitColor && /_CLOTH/i.test(name)) color.set(appearance.outfitColor);
    }
  });
}

type VrmCore = {
  scene: THREE.Group;
  update: (delta: number) => void;
  expressionManager?: {
    setValue: (name: string, value: number) => void;
    getExpression?: (name: string) => unknown;
  };
  humanoid?: {
    getNormalizedBoneNode: (name: string) => THREE.Object3D | null;
    update?: () => void;
  };
  lookAt?: { target?: THREE.Object3D | null };
};

const PRESET: Record<Exclude<VrmExpression, "neutral">, string> = {
  happy: "happy",
  sad: "sad",
  angry: "angry",
  relaxed: "relaxed",
  surprised: "surprised",
};

export default function VrmStage({
  url,
  expression,
  blush,
  name,
  appearance,
  onError,
}: {
  url: string;
  expression: VrmExpression;
  blush: number;
  name: string;
  appearance?: VrmAppearance;
  onError?: (message: string) => void;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const vrmRef = useRef<VrmCore | null>(null);
  const expressionRef = useRef(expression);
  const blushRef = useRef(blush);
  const appearanceRef = useRef(appearance);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  expressionRef.current = expression;
  blushRef.current = blush;
  appearanceRef.current = appearance;

  useEffect(() => {
    setReady(false);
    setFailed(null);
    const host = mount.current;
    if (!host) return;

    let disposed = false;
    let frame = 0;
    let blinkAt = performance.now() + 2500;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 30);
    camera.position.set(0, 1.15, 3.4);
    camera.lookAt(0, 0.9, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x1b1029, 1.7));
    const key = new THREE.DirectionalLight(0xfff1e0, 2.4);
    key.position.set(1.8, 3.2, 2.4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const rim = new THREE.PointLight(0x22d3ee, 7, 6);
    rim.position.set(-1.8, 1.6, -0.8);
    scene.add(rim);
    const fill = new THREE.PointLight(0xa855f7, 5, 5);
    fill.position.set(1.6, 0.7, 1.2);
    scene.add(fill);

    // The room is built from real textured geometry, so the avatar stands in a
    // place instead of floating on a flat backdrop. Every surface is original.
    const makeTexture = (
      width: number,
      height: number,
      draw: (context: CanvasRenderingContext2D, w: number, h: number) => void,
      repeatX = 1,
      repeatY = 1,
    ) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (context) draw(context, width, height);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(repeatX, repeatY);
      texture.anisotropy = 4;
      return texture;
    };

    const floorTexture = makeTexture(
      512,
      512,
      (context, width, height) => {
        context.fillStyle = "#120d1d";
        context.fillRect(0, 0, width, height);
        const plank = height / 8;
        for (let row = 0; row < 8; row++) {
          context.fillStyle = row % 2 ? "#1a1328" : "#160f22";
          context.fillRect(0, row * plank, width, plank - 2);
          context.strokeStyle = "rgba(0,0,0,0.45)";
          context.beginPath();
          context.moveTo(0, row * plank);
          context.lineTo(width, row * plank);
          context.stroke();
          for (let grain = 0; grain < 18; grain++) {
            context.strokeStyle = `rgba(255,255,255,${0.012 + Math.random() * 0.018})`;
            context.beginPath();
            const y = row * plank + Math.random() * plank;
            context.moveTo(0, y);
            context.bezierCurveTo(width * 0.3, y + 1, width * 0.7, y - 1, width, y);
            context.stroke();
          }
        }
      },
      2,
      2,
    );

    const wallTexture = makeTexture(256, 256, (context, width, height) => {
      const gradient = context.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, "#211a36");
      gradient.addColorStop(1, "#0d0a18");
      context.fillStyle = gradient;
      context.fillRect(0, 0, width, height);
      for (let dot = 0; dot < 400; dot++) {
        context.fillStyle = `rgba(255,255,255,${Math.random() * 0.025})`;
        context.fillRect(Math.random() * width, Math.random() * height, 1, 1);
      }
    }, 2, 1);

    const cityTexture = makeTexture(512, 512, (context, width, height) => {
      const sky = context.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, "#101a3f");
      sky.addColorStop(0.55, "#2b1a52");
      sky.addColorStop(1, "#06060f");
      context.fillStyle = sky;
      context.fillRect(0, 0, width, height);
      context.fillStyle = "rgba(255,255,255,0.7)";
      for (let star = 0; star < 70; star++) context.fillRect(Math.random() * width, Math.random() * height * 0.45, 1.5, 1.5);
      for (let building = 0; building < 22; building++) {
        const buildingWidth = 18 + Math.random() * 34;
        const buildingHeight = 90 + Math.random() * 210;
        const x = Math.random() * width;
        const y = height - buildingHeight;
        context.fillStyle = "rgba(4,5,12,0.94)";
        context.fillRect(x, y, buildingWidth, buildingHeight);
        for (let wy = y + 10; wy < height - 8; wy += 12) {
          for (let wx = x + 5; wx < x + buildingWidth - 5; wx += 9) {
            if (Math.random() > 0.45) {
              context.fillStyle = Math.random() > 0.5 ? "rgba(103,232,249,0.75)" : "rgba(251,191,36,0.65)";
              context.fillRect(wx, wy, 3, 4);
            }
          }
        }
      }
    });

    const rugTexture = makeTexture(256, 256, (context, width, height) => {
      const gradient = context.createRadialGradient(width / 2, height / 2, 8, width / 2, height / 2, width / 2);
      gradient.addColorStop(0, "#2a1b46");
      gradient.addColorStop(0.7, "#171025");
      gradient.addColorStop(1, "#0a0712");
      context.fillStyle = gradient;
      context.fillRect(0, 0, width, height);
      context.strokeStyle = "rgba(167,139,250,0.2)";
      for (let ring = 20; ring < 120; ring += 18) {
        context.beginPath();
        context.arc(width / 2, height / 2, ring, 0, Math.PI * 2);
        context.stroke();
      }
    });

    const room = new THREE.Group();
    scene.add(room);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 5),
      new THREE.MeshStandardMaterial({ map: floorTexture, roughness: 0.62, metalness: 0.08 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.001, -0.6);
    floor.receiveShadow = true;
    room.add(floor);

    const wallMaterial = new THREE.MeshStandardMaterial({ map: wallTexture, roughness: 0.94, metalness: 0.02 });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.2), wallMaterial);
    backWall.position.set(0, 1.6, -2.05);
    backWall.receiveShadow = true;
    room.add(backWall);

    const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(5, 3.2), wallMaterial);
    sideWall.rotation.y = Math.PI / 2;
    sideWall.position.set(-2.55, 1.6, -0.5);
    sideWall.receiveShadow = true;
    room.add(sideWall);

    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 1.5),
      new THREE.MeshStandardMaterial({ map: rugTexture, roughness: 0.98 }),
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.006, 0.15);
    rug.receiveShadow = true;
    room.add(rug);

    const frameMaterial = new THREE.MeshStandardMaterial({ color: 0x080710, roughness: 0.45, metalness: 0.5 });
    const windowFrame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.35, 0.1), frameMaterial);
    windowFrame.position.set(1.2, 1.62, -2.0);
    room.add(windowFrame);
    const city = new THREE.Mesh(
      new THREE.PlaneGeometry(1.55, 1.15),
      new THREE.MeshStandardMaterial({ map: cityTexture, emissive: 0xffffff, emissiveMap: cityTexture, emissiveIntensity: 0.85, roughness: 0.3 }),
    );
    city.position.set(1.2, 1.62, -1.94);
    room.add(city);
    const windowBarV = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.2, 0.04), frameMaterial);
    windowBarV.position.set(1.2, 1.62, -1.92);
    room.add(windowBarV);
    const windowBarH = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.035, 0.04), frameMaterial);
    windowBarH.position.set(1.2, 1.62, -1.92);
    room.add(windowBarH);
    const windowLight = new THREE.PointLight(0x67e8f9, 4.5, 5);
    windowLight.position.set(1.2, 1.55, -1.2);
    room.add(windowLight);

    const deskWood = new THREE.MeshStandardMaterial({ color: 0x2a1c33, roughness: 0.6, metalness: 0.1 });
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.06, 0.55), deskWood);
    desk.position.set(-1.35, 0.78, -1.5);
    desk.castShadow = true;
    room.add(desk);
    for (const x of [-0.6, 0.6]) {
      for (const z of [-0.22, 0.22]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.78, 0.05), frameMaterial);
        leg.position.set(-1.35 + x, 0.39, -1.5 + z);
        room.add(leg);
      }
    }
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.04), frameMaterial);
    monitor.position.set(-1.35, 1.06, -1.62);
    room.add(monitor);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.55, 0.31),
      new THREE.MeshStandardMaterial({ color: 0x101a30, emissive: 0x7c3aed, emissiveIntensity: 0.7, roughness: 0.25 }),
    );
    screen.position.set(-1.35, 1.06, -1.59);
    room.add(screen);

    const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.28, 1.9), frameMaterial);
    bedFrame.position.set(1.55, 0.16, -1.1);
    bedFrame.castShadow = true;
    room.add(bedFrame);
    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.2, 1.8),
      new THREE.MeshStandardMaterial({ color: 0x2b2440, roughness: 0.95 }),
    );
    mattress.position.set(1.55, 0.39, -1.1);
    mattress.castShadow = true;
    mattress.receiveShadow = true;
    room.add(mattress);
    const pillow = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.13, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x5b4a78, roughness: 0.9 }),
    );
    pillow.position.set(1.55, 0.53, -1.72);
    room.add(pillow);
    const blanket = new THREE.Mesh(
      new THREE.BoxGeometry(1.28, 0.08, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x3b2a5c, roughness: 0.98 }),
    );
    blanket.position.set(1.55, 0.52, -0.7);
    room.add(blanket);

    // Eye contact: a target in front of the avatar, moved by the pointer.
    const lookTarget = new THREE.Object3D();
    lookTarget.position.set(0, 1.3, 2.1);
    scene.add(lookTarget);

    // Cheek blush is drawn in the 3D scene, not at a fixed page position, so it
    // follows the head bone for every imported model.
    const MODEL_HEIGHT = 1.66;
    const blushCanvas = document.createElement("canvas");
    blushCanvas.width = 128;
    blushCanvas.height = 128;
    const blushContext = blushCanvas.getContext("2d");
    if (blushContext) {
      const gradient = blushContext.createRadialGradient(64, 64, 3, 64, 64, 62);
      gradient.addColorStop(0, "rgba(255, 128, 158, 0.95)");
      gradient.addColorStop(0.55, "rgba(255, 96, 140, 0.5)");
      gradient.addColorStop(1, "rgba(255, 96, 140, 0)");
      blushContext.fillStyle = gradient;
      blushContext.fillRect(0, 0, 128, 128);
    }
    const blushTexture = new THREE.CanvasTexture(blushCanvas);
    blushTexture.colorSpace = THREE.SRGBColorSpace;
    const blushMaterial = new THREE.SpriteMaterial({
      map: blushTexture,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
    });
    const blushSprites = [-1, 1].map(() => {
      const sprite = new THREE.Sprite(blushMaterial);
      sprite.renderOrder = 30;
      sprite.scale.setScalar(MODEL_HEIGHT * 0.032);
      sprite.visible = false;
      scene.add(sprite);
      return sprite;
    });

    let leftArmNode: THREE.Object3D | null = null;
    let rightArmNode: THREE.Object3D | null = null;
    let leftLowerNode: THREE.Object3D | null = null;
    let rightLowerNode: THREE.Object3D | null = null;
    let hipsNode: THREE.Object3D | null = null;
    let leftArmBase: { x: number; y: number; z: number } | null = null;
    let rightArmBase: { x: number; y: number; z: number } | null = null;
    let leftLowerBase: { x: number; y: number; z: number } | null = null;
    let rightLowerBase: { x: number; y: number; z: number } | null = null;
    let hipsBase: { x: number; y: number; z: number } | null = null;

    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));
    loader.load(
      url,
      (gltf) => {
        if (disposed) return;
        const vrm = gltf.userData.vrm as VrmCore | undefined;
        if (!vrm) {
          setFailed("This file is not a VRM avatar.");
          onError?.("This file has no VRM data.");
          return;
        }
        try {
          const utils = VRMUtils as unknown as {
            removeUnnecessaryVertices?: (object: THREE.Object3D) => void;
            removeUnnecessaryJoints?: (object: THREE.Object3D) => void;
            combineSkeletons?: (object: THREE.Object3D) => void;
          };
          utils.removeUnnecessaryVertices?.(gltf.scene);
          utils.removeUnnecessaryJoints?.(gltf.scene);
          utils.combineSkeletons?.(gltf.scene);
        } catch {
          /* Older VRM files can skip cleanup. */
        }

        vrm.scene.rotation.y = 0;
        // VRM 0.x uses the opposite forward axis. The helper applies the 180°
        // turn only when metaVersion is "0"; VRM 1 files are left as they are.
        VRMUtils.rotateVRM0(vrm as never);
        vrm.scene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(vrm.scene);
        const size = box.getSize(new THREE.Vector3());
        if (size.y > 0.01) {
          const scale = 1.66 / size.y;
          vrm.scene.scale.setScalar(scale);
          vrm.scene.updateMatrixWorld(true);
        }
        const framed = new THREE.Box3().setFromObject(vrm.scene);
        const centre = framed.getCenter(new THREE.Vector3());
        vrm.scene.position.x -= centre.x;
        vrm.scene.position.z -= centre.z;
        vrm.scene.position.y -= framed.min.y;
        vrm.scene.traverse((object) => {
          object.frustumCulled = false;
          if (object instanceof THREE.SkinnedMesh) {
            object.castShadow = true;
            object.receiveShadow = true;
          }
        });
        scene.add(vrm.scene);
        vrmRef.current = vrm;
        // Update the humanoid once before measuring the rest pose. Without this
        // the bone world matrices can still hold the pre-load values.
        vrm.update(0);
        vrm.scene.updateMatrixWorld(true);
        leftArmNode = vrm.humanoid?.getNormalizedBoneNode("leftUpperArm") ?? null;
        rightArmNode = vrm.humanoid?.getNormalizedBoneNode("rightUpperArm") ?? null;
        leftLowerNode = vrm.humanoid?.getNormalizedBoneNode("leftLowerArm") ?? null;
        rightLowerNode = vrm.humanoid?.getNormalizedBoneNode("rightLowerArm") ?? null;
        hipsNode = vrm.humanoid?.getNormalizedBoneNode("hips") ?? null;
        // Some VRM files rest in a T-pose, others already rest with their arms
        // down. Measure the rest pose, then test both rotation directions and
        // keep the one that actually lowers the hand. Bone roll differs between
        // VRM files, so a fixed sign can raise an A-pose character's arms.
        const lowerArm = (arm: THREE.Object3D | null, lower: THREE.Object3D | null) => {
          if (!arm) return null;
          const base = { x: arm.rotation.x, y: arm.rotation.y, z: arm.rotation.z };
          if (!lower) return base;
          const upperWorld = new THREE.Vector3();
          const lowerWorld = new THREE.Vector3();
          arm.getWorldPosition(upperWorld);
          lower.getWorldPosition(lowerWorld);
          if (upperWorld.y - lowerWorld.y > 0.08) return base;
          arm.rotation.z = base.z + 0.25;
          arm.updateWorldMatrix(true, true);
          lower.getWorldPosition(lowerWorld);
          const plusDrop = upperWorld.y - lowerWorld.y;
          arm.rotation.z = base.z - 0.25;
          arm.updateWorldMatrix(true, true);
          lower.getWorldPosition(lowerWorld);
          const minusDrop = upperWorld.y - lowerWorld.y;
          const sign = plusDrop > minusDrop ? 1 : -1;
          arm.rotation.z = base.z + sign * 1.15;
          return { x: base.x, y: base.y, z: arm.rotation.z };
        };
        leftArmBase = lowerArm(leftArmNode, leftLowerNode);
        rightArmBase = lowerArm(rightArmNode, rightLowerNode);
        if (leftLowerNode) leftLowerBase = { x: leftLowerNode.rotation.x, y: leftLowerNode.rotation.y, z: leftLowerNode.rotation.z };
        if (rightLowerNode) rightLowerBase = { x: rightLowerNode.rotation.x, y: rightLowerNode.rotation.y, z: rightLowerNode.rotation.z };
        if (hipsNode) hipsBase = { x: hipsNode.rotation.x, y: hipsNode.rotation.y, z: hipsNode.rotation.z };
        if (vrm.lookAt) vrm.lookAt.target = lookTarget;
        if (appearanceRef.current) tintAvatar(vrm, appearanceRef.current);
        setReady(true);
      },
      undefined,
      (error) => {
        if (disposed) return;
        const message = error instanceof Error ? error.message : "The VRM could not be loaded.";
        setFailed(message);
        onError?.(message);
      },
    );

    const head = () => vrmRef.current?.humanoid?.getNormalizedBoneNode("head") ?? null;
    const spine = () => vrmRef.current?.humanoid?.getNormalizedBoneNode("spine") ?? null;
    let headBase: { x: number; y: number; z: number } | null = null;
    let spineBase: { x: number; y: number; z: number } | null = null;

    const clock = new THREE.Clock();
    let lastExpression = "";
    const headWorld = new THREE.Vector3();
    const headQuaternion = new THREE.Quaternion();

    function animate() {
      frame = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const now = performance.now();
      const vrm = vrmRef.current;

      if (vrm) {
        const headNode = head();
        if (headNode && !headBase) headBase = { x: headNode.rotation.x, y: headNode.rotation.y, z: headNode.rotation.z };
        if (headNode && headBase) {
          headNode.rotation.y = headBase.y + Math.sin(now / 1900) * 0.055;
          headNode.rotation.z = headBase.z + Math.sin(now / 2600) * 0.02;
        }
        const spineNode = spine();
        if (spineNode && !spineBase) spineBase = { x: spineNode.rotation.x, y: spineNode.rotation.y, z: spineNode.rotation.z };
        if (spineNode && spineBase) {
          spineNode.rotation.z = spineBase.z + Math.sin(now / 3200) * 0.012;
          spineNode.rotation.x = spineBase.x + Math.sin(now / 2100) * 0.008;
        }

        // A soft idle cycle: shoulders breathe, arms swing a little and the hips
        // shift their weight. The avatar is never left in a frozen T-pose.
        if (leftArmNode && leftArmBase) {
          leftArmNode.rotation.z = leftArmBase.z + Math.sin(now / 2400) * 0.055;
          leftArmNode.rotation.x = leftArmBase.x + Math.sin(now / 3100) * 0.045;
        }
        if (rightArmNode && rightArmBase) {
          rightArmNode.rotation.z = rightArmBase.z - Math.sin(now / 2600) * 0.05;
          rightArmNode.rotation.x = rightArmBase.x + Math.sin(now / 2900 + 1.1) * 0.04;
        }
        if (leftLowerNode && leftLowerBase) {
          leftLowerNode.rotation.z = leftLowerBase.z + Math.sin(now / 2800) * 0.035;
        }
        if (rightLowerNode && rightLowerBase) {
          rightLowerNode.rotation.z = rightLowerBase.z - Math.sin(now / 3000 + 0.8) * 0.03;
        }
        if (hipsNode && hipsBase) {
          hipsNode.rotation.z = hipsBase.z + Math.sin(now / 3300) * 0.014;
          hipsNode.position.x = Math.sin(now / 3300) * 0.004;
        }

        const manager = vrm.expressionManager;
        if (manager) {
          const wanted = expressionRef.current;
          if (wanted !== lastExpression) {
            for (const preset of Object.values(PRESET)) manager.setValue(preset, 0);
            if (wanted !== "neutral") manager.setValue(PRESET[wanted], 0.82);
            lastExpression = wanted;
          }
          if (now >= blinkAt) {
            manager.setValue("blink", 1);
            setTimeout(() => {
              if (!disposed) manager.setValue("blink", 0);
            }, 105);
            blinkAt = now + 2600 + Math.random() * 3800;
          }
        }
        vrm.update(dt);

        const blushHead = head();
        if (blushHead) {
          blushHead.updateWorldMatrix(true, false);
          blushHead.getWorldPosition(headWorld);
          blushHead.getWorldQuaternion(headQuaternion);
          const right = new THREE.Vector3(1, 0, 0).applyQuaternion(headQuaternion);
          const up = new THREE.Vector3(0, 1, 0).applyQuaternion(headQuaternion);
          const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(headQuaternion);
          for (let index = 0; index < blushSprites.length; index++) {
            blushSprites[index].position
              .copy(headWorld)
              .addScaledVector(up, MODEL_HEIGHT * 0.04)
              .addScaledVector(forward, MODEL_HEIGHT * 0.055)
              .addScaledVector(right, (index === 0 ? -1 : 1) * MODEL_HEIGHT * 0.031);
          }
          const opacity = blushRef.current * 0.95;
          blushMaterial.opacity = opacity;
          for (const sprite of blushSprites) sprite.visible = opacity > 0.02;
        }
      }
      renderer.render(scene, camera);
    }
    animate();

    const resize = () => {
      const width = host.clientWidth || 1;
      const height = host.clientHeight || 1;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);

    const track = (event: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      const nx = ((event.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((event.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      lookTarget.position.x = THREE.MathUtils.clamp(nx * 1.1, -1.1, 1.1);
      lookTarget.position.y = THREE.MathUtils.clamp(1.3 - ny * 0.35, 0.95, 1.65);
    };

    let dragging = false;
    let lastX = 0;
    const down = (event: PointerEvent) => {
      dragging = true;
      lastX = event.clientX;
      host.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (!dragging || !vrmRef.current) return;
      const delta = (event.clientX - lastX) / 180;
      lastX = event.clientX;
      vrmRef.current.scene.rotation.y += delta;
    };
    const up = () => {
      dragging = false;
    };
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      camera.position.z = THREE.MathUtils.clamp(camera.position.z + event.deltaY * 0.0015, 1.4, 5.2);
      camera.lookAt(0, 0.9, 0);
    };
    host.addEventListener("pointerdown", down);
    host.addEventListener("pointermove", track);
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerup", up);
    host.addEventListener("pointercancel", up);
    host.addEventListener("wheel", wheel, { passive: false });

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      host.removeEventListener("pointerdown", down);
      host.removeEventListener("pointermove", track);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerup", up);
      host.removeEventListener("pointercancel", up);
      host.removeEventListener("wheel", wheel);
      vrmRef.current = null;
      blushMaterial.dispose();
      blushTexture.dispose();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry?.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) {
            for (const value of Object.values(material)) {
              if (value instanceof THREE.Texture) value.dispose();
            }
            material.dispose();
          }
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [url, onError]);

  useEffect(() => {
    if (vrmRef.current) tintAvatar(vrmRef.current, appearance ?? {});
  }, [appearance, ready]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-[20px] border border-white/[0.08] bg-[radial-gradient(circle_at_50%_12%,#1c1740_0%,#090812_58%,#05050a_100%)]">
      <div ref={mount} className="absolute inset-0 touch-none" aria-label={`${name} in 3D`} />
      {!ready && !failed && (
        <div className="absolute inset-0 grid place-items-center">
          <div className="flex flex-col items-center gap-3">
            <div className="eclipse-loader" />
            <p className="text-[0.68rem] text-[#8b8b9e]">Loading avatar</p>
          </div>
        </div>
      )}
      {failed && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center">
          <div>
            <p className="text-sm text-rose-200">This VRM did not load.</p>
            <p className="mt-1 text-[0.7rem] text-[#8b8b9e]">{failed}</p>
          </div>
        </div>
      )}
      {ready && <span className="absolute bottom-2 left-3 text-[0.58rem] uppercase tracking-[0.16em] text-white/25">VRM · local file</span>}
    </div>
  );
}
