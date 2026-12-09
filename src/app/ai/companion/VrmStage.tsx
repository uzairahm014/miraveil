"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";

export type VrmExpression = "neutral" | "happy" | "sad" | "angry" | "relaxed" | "surprised";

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
  onError,
}: {
  url: string;
  expression: VrmExpression;
  blush: number;
  name: string;
  onError?: (message: string) => void;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const vrmRef = useRef<VrmCore | null>(null);
  const expressionRef = useRef(expression);
  const blushRef = useRef(blush);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  expressionRef.current = expression;
  blushRef.current = blush;

  useEffect(() => {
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

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(0.85, 64),
      new THREE.MeshStandardMaterial({ color: 0x0b0715, roughness: 0.72, metalness: 0.18 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.001;
    floor.receiveShadow = true;
    scene.add(floor);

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
        const leftArm = vrm.humanoid?.getNormalizedBoneNode("leftUpperArm");
        const rightArm = vrm.humanoid?.getNormalizedBoneNode("rightUpperArm");
        if (leftArm) leftArm.rotation.z = -1.12;
        if (rightArm) rightArm.rotation.z = 1.12;
        if (vrm.lookAt) vrm.lookAt.target = camera;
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
            setTimeout(() => manager.setValue("blink", 0), 105);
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
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerup", up);
    host.addEventListener("pointercancel", up);
    host.addEventListener("wheel", wheel, { passive: false });

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      host.removeEventListener("pointerdown", down);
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
