import * as THREE from "three";

/**
 * Real CC0 photo PBR textures (Poly Haven, 1k JPG, public/game/textures).
 * The same helper feeds Miraveil Worlds and Nightfall (Kisetsu Ward).
 * Textures stream in after first paint, so callers never block on a download.
 */

export type PbrName = "asphalt" | "concrete" | "brick" | "wood" | "tile" | "roof" | "metal" | "plaster";

const BASE = "/game/textures";
const SLOTS = { diff: "diff", nor: "nor", rough: "rough" } as const;

type Slot = keyof typeof SLOTS;

let manager: THREE.LoadingManager | null = null;
const loaderFor = () => {
  if (typeof window === "undefined") return null;
  if (!manager) manager = new THREE.LoadingManager();
  return new THREE.TextureLoader(manager);
};

const texCache = new Map<string, THREE.Texture>();

function slotTexture(name: PbrName, slot: Slot, srgb: boolean, repeatX: number, repeatY: number): THREE.Texture | null {
  const loader = loaderFor();
  if (!loader) return null;
  const key = `${name}|${slot}|${repeatX.toFixed(2)}x${repeatY.toFixed(2)}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const tex = loader.load(`${BASE}/${name}_${SLOTS[slot]}.jpg`);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, tex);
  return tex;
}

/** Texture set for a material: colour map, normal map and roughness map. */
export function pbrParams(name: PbrName, repeatX = 1, repeatY = 1): THREE.MeshStandardMaterialParameters {
  const map = slotTexture(name, "diff", true, repeatX, repeatY);
  const normalMap = slotTexture(name, "nor", false, repeatX, repeatY);
  const roughnessMap = slotTexture(name, "rough", false, repeatX, repeatY);
  if (!map) return {};
  const params: THREE.MeshStandardMaterialParameters = { map };
  if (normalMap) {
    params.normalMap = normalMap;
    params.normalScale = new THREE.Vector2(0.85, 0.85);
  }
  if (roughnessMap) params.roughnessMap = roughnessMap;
  return params;
}

/** A standard material with real photo textures already applied. */
export function pbrMaterial(
  name: PbrName,
  repeatX = 1,
  repeatY = 1,
  extra: THREE.MeshStandardMaterialParameters = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...pbrParams(name, repeatX, repeatY), ...extra });
}

/* ------------------------------------------------------------------ */
/* Canvas helpers: paint real photos into procedural canvas textures   */
/* ------------------------------------------------------------------ */

type PhotoEntry = { img: HTMLImageElement | null; waiters: (() => void)[] };
const photos = new Map<string, PhotoEntry>();

/** The loaded diffuse photo for a texture, or null while it is still loading. */
export function photoImage(name: PbrName, onReady: (img: HTMLImageElement) => void): HTMLImageElement | null {
  if (typeof window === "undefined") return null;
  let entry = photos.get(name);
  if (!entry) {
    entry = { img: null, waiters: [] };
    photos.set(name, entry);
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      const e = photos.get(name);
      if (!e) return;
      e.img = img;
      const waiters = e.waiters.splice(0);
      waiters.forEach((fn) => {
        try {
          fn();
        } catch {
          /* a listener failed; keep others running */
        }
      });
    };
    img.src = `${BASE}/${name}_diff.jpg`;
  }
  const e = entry;
  if (e.img) {
    onReady(e.img);
    return e.img;
  }
  e.waiters.push(() => {
    if (e.img) onReady(e.img);
  });
  return null;
}

/** Draw a photo tiled over a canvas rectangle (cover style: square tiles). */
export function drawPhotoTiled(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  tileW: number,
  tileH = tileW,
  offsetX = 0,
  offsetY = 0,
) {
  for (let y = -offsetY; y < h; y += tileH) {
    for (let x = -offsetX; x < w; x += tileW) {
      ctx.drawImage(img, x, y, tileW, tileH);
    }
  }
}
