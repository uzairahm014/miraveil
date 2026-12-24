import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { facadeTexture, glowTexture, neonSignTexture } from "./textures";
import { FURNITURE_SLOTS, furnitureById, normalizeFurniture, type FurniturePlacement } from "./furniture";
import type { CityBuildOpts, CityHandle, Collider, Poi, Shard } from "./city-types";

/**
 * Rooftop Loft (District 03): a sky-high private loft and terrace above the
 * city. The apartment walls, kitchen, wardrobe corner, pool, bar and skyline
 * are built from original primitives and canvas textures. Placed furniture is
 * rendered from the saved list, so the room is a real, persistent space.
 */

const DECK_MIN_Z = -40;
const DECK_MAX_Z = 40;
const LOFT_BACK_Z = -38;
const LOFT_FRONT_Z = -16;
const LOFT_HALF_X = 9.5;
const DOOR_HALF = 2.4;

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (ctx) draw(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function std(color: number, roughness = 0.8, metalness = 0, emissive = 0, emissiveIntensity = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });
}

function skyTexture(): THREE.CanvasTexture {
  return canvasTex(64, 512, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, "#03020c");
    g.addColorStop(0.28, "#090722");
    g.addColorStop(0.52, "#1b1245");
    g.addColorStop(0.7, "#3b2364");
    g.addColorStop(0.84, "#7a3d70");
    g.addColorStop(0.94, "#c46a72");
    g.addColorStop(1, "#f0a178");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 512);
  });
}

function plankTexture(tint = "#7b5638"): THREE.CanvasTexture {
  const rand = rng(7331);
  const tex = canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row++) {
      const y = row * 32;
      const offset = row % 2 ? 48 : 0;
      for (let col = -1; col < 4; col++) {
        const x = col * 96 + offset;
        const sh = rand();
        ctx.fillStyle = `rgba(${sh > 0.5 ? "255,214,170" : "25,14,8"},${0.05 + rand() * 0.1})`;
        ctx.fillRect(x + 1, y + 1, 94, 30);
        ctx.strokeStyle = "rgba(24,14,10,0.6)";
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, 96, 32);
      }
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = `rgba(40,24,14,${0.12 + rand() * 0.12})`;
        ctx.lineWidth = 1;
        const yy = y + 4 + rand() * 24;
        ctx.beginPath();
        ctx.moveTo(0, yy);
        ctx.bezierCurveTo(80, yy + rand() * 4 - 2, 170, yy - rand() * 4 + 2, 256, yy);
        ctx.stroke();
      }
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function waterTexture(): THREE.CanvasTexture {
  const rand = rng(9090);
  const tex = canvasTex(256, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 256, 256);
    g.addColorStop(0, "#0c3a5e");
    g.addColorStop(0.5, "#0f5f86");
    g.addColorStop(1, "#123a63");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 70; i++) {
      const y = rand() * 256;
      const w = 20 + rand() * 80;
      const x = rand() * 256;
      ctx.strokeStyle = `rgba(180,240,255,${0.07 + rand() * 0.13})`;
      ctx.lineWidth = 1 + rand() * 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + w * 0.3, y - 5, x + w * 0.6, y + 5, x + w, y);
      ctx.stroke();
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function posterTexture(title: string, sub: string, bg: string, fg: string): THREE.CanvasTexture {
  return canvasTex(256, 384, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 384);
    g.addColorStop(0, bg);
    g.addColorStop(1, "#08060f");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 384);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, 232, 360);
    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    ctx.font = "800 40px sans-serif";
    ctx.fillText(title, 128, 130);
    ctx.font = "600 18px sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.82)";
    ctx.fillText(sub, 128, 170);
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    ctx.beginPath();
    ctx.arc(128, 258, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(128, 258, 34, 0, Math.PI * 2);
    ctx.fill();
  });
}

/* ------------------------------------------------------------------ */
/* furniture meshes                                                    */
/* ------------------------------------------------------------------ */

function buildFurniture(itemId: string): THREE.Group {
  const def = furnitureById(itemId);
  const g = new THREE.Group();
  g.name = `furniture-${itemId}`;
  const color = new THREE.Color(def?.color ?? "#c4b5fd").getHex();
  const dark = 0x1c1730;
  const wood = 0x6b4a34;

  if (itemId === "sofa") {
    const velvet = std(0x5a3f9e, 0.92);
    const cushionA = std(0xf5c2e7, 0.95);
    const cushionB = std(0xc4b5fd, 0.95);
    const seat = new THREE.Mesh(new RoundedBoxGeometry(2.2, 0.42, 0.92, 4, 0.12), velvet);
    seat.position.y = 0.34;
    g.add(seat);
    const back = new THREE.Mesh(new RoundedBoxGeometry(2.2, 0.72, 0.26, 4, 0.1), velvet);
    back.position.set(0, 0.74, -0.4);
    g.add(back);
    for (const x of [-1.06, 1.06]) {
      const arm = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.58, 0.92, 3, 0.08), velvet);
      arm.position.set(x, 0.56, 0);
      g.add(arm);
    }
    for (const [x, mat] of [[-0.5, cushionA], [0.5, cushionB]] as [number, THREE.Material][]) {
      const cu = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.16, 0.74, 3, 0.07), mat);
      cu.position.set(x, 0.6, 0.04);
      g.add(cu);
    }
    const throwPillow = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.42, 0.16, 3, 0.07), std(0xfbbf24, 0.9));
    throwPillow.position.set(-0.72, 0.86, -0.14);
    throwPillow.rotation.z = 0.22;
    g.add(throwPillow);
  } else if (itemId === "rug") {
    const rug = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.035, 36), std(0x7c3aed, 0.95, 0, 0x4c1d95, 0.35));
    rug.position.y = 0.025;
    g.add(rug);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.16, 40), new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.9, side: THREE.DoubleSide, emissive: 0xbe185d, emissiveIntensity: 0.25 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.046;
    g.add(ring);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.6, 32), new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.95 }));
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.045;
    g.add(inner);
  } else if (itemId === "lamp" || itemId === "lantern") {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.08, 20), std(dark, 0.6, 0.3));
    base.position.y = 0.04;
    g.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, itemId === "lantern" ? 1.9 : 1.6, 12), std(0x3a2b22, 0.6));
    pole.position.y = itemId === "lantern" ? 0.98 : 0.82;
    g.add(pole);
    if (itemId === "lantern") {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.05), std(0x3a2b22, 0.6));
      arm.position.set(0.22, 1.9, 0);
      g.add(arm);
      const paper = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12), std(0xffe2a8, 0.55, 0, 0xffb347, 1.9));
      paper.scale.set(1, 1.32, 1);
      paper.position.set(0.42, 1.58, 0);
      g.add(paper);
      const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 12), std(dark, 0.6));
      capTop.position.set(0.42, 1.95, 0);
      g.add(capTop);
      const capBottom = capTop.clone();
      capBottom.position.y = 1.2;
      g.add(capBottom);
    } else {
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.44, 0.56, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xfff2cc, emissive: 0xffb84d, emissiveIntensity: 1.5, roughness: 0.8, side: THREE.DoubleSide }));
      shade.position.y = 1.62;
      g.add(shade);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.05, 20), std(0xffe2a8, 0.6, 0, 0xffb347, 1.1));
      cap.position.y = 1.9;
      g.add(cap);
    }
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffcf80, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.y = itemId === "lantern" ? 1.58 : 1.62;
    halo.position.x = itemId === "lantern" ? 0.42 : 0;
    g.add(halo);
  } else if (itemId === "kotatsu") {
    const quilt = new THREE.Mesh(new RoundedBoxGeometry(2.0, 0.16, 1.35, 3, 0.06), std(0xbe3455, 0.95));
    quilt.position.y = 0.36;
    g.add(quilt);
    const top = new THREE.Mesh(new RoundedBoxGeometry(1.55, 0.1, 0.98, 3, 0.03), std(wood, 0.55));
    top.position.y = 0.47;
    g.add(top);
    for (const x of [-0.74, 0.74]) {
      for (const z of [-0.46, 0.46]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 0.07), std(0x3a2b22, 0.7));
        leg.position.set(x, 0.15, z);
        g.add(leg);
      }
    }
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.3), std(0xf472b6, 0.6));
    tray.position.set(0.2, 0.54, 0.05);
    g.add(tray);
    for (const [x, z, c] of [[0.1, 0.02, 0xfff7ed], [0.3, 0.08, 0x86efac]] as [number, number, number][]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.1, 10), std(c, 0.5));
      cup.position.set(x, 0.61, z);
      g.add(cup);
    }
  } else if (itemId === "shelf") {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.3, 0.38), std(0x2a1e2c, 0.7));
    body.position.y = 1.15;
    g.add(body);
    const bookColours = [0xf472b6, 0x38bdf8, 0xfbbf24, 0x34d399, 0xc084fc, 0xfb7185, 0x93c5fd];
    for (let shelf = 0; shelf < 5; shelf++) {
      const y = 0.2 + shelf * 0.44;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 0.42), std(wood, 0.65));
      plank.position.set(0, y - 0.05, 0.02);
      g.add(plank);
      let x = -0.68;
      for (let b = 0; b < 8; b++) {
        const w = 0.06 + ((b * 7 + shelf * 3) % 4) * 0.015;
        const h = 0.26 + ((b + shelf) % 3) * 0.05;
        const book = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.24), std(bookColours[(b + shelf * 2) % bookColours.length], 0.85));
        book.position.set(x + w / 2, y + h / 2, 0.08 + (b % 2) * 0.03);
        g.add(book);
        x += w + 0.014;
      }
    }
    const topper = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.1, 0.44), std(wood, 0.6));
    topper.position.y = 2.32;
    g.add(topper);
    const figure = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 10), std(0xf9a8d4, 0.5, 0, 0xf472b6, 0.6));
    figure.position.set(-0.4, 2.53, 0);
    g.add(figure);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), std(0x67e8f9, 0.3, 0, 0x22d3ee, 1.4));
    orb.position.set(0.35, 2.52, 0);
    g.add(orb);
  } else if (itemId === "plant") {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.21, 0.44, 14), std(0xa85a3c, 0.9));
    pot.position.y = 0.22;
    g.add(pot);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.04, 14), std(0x2a1a12, 1));
    soil.position.y = 0.45;
    g.add(soil);
    const leafMat = std(0x2f9e6e, 0.8, 0, 0x115e42, 0.25);
    const leafMat2 = std(0x3fbb83, 0.8, 0, 0x115e42, 0.25);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.9 + (i % 3) * 0.22, 8), std(0x256b4c, 0.85));
      stem.position.set(Math.cos(a) * 0.12, 0.85 + (i % 3) * 0.1, Math.sin(a) * 0.12);
      stem.rotation.z = Math.cos(a) * 0.32;
      stem.rotation.x = Math.sin(a) * -0.32;
      g.add(stem);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), i % 2 ? leafMat : leafMat2);
      leaf.scale.set(1.25, 0.16, 0.85);
      leaf.position.set(Math.cos(a) * 0.46, 1.25 + (i % 4) * 0.2, Math.sin(a) * 0.46);
      leaf.rotation.y = a;
      leaf.rotation.z = 0.3;
      g.add(leaf);
    }
  } else if (itemId === "arcade") {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.94, 1.86, 0.82), std(0x241a44, 0.55, 0.2));
    body.position.y = 0.93;
    g.add(body);
    const screenTex = canvasTex(128, 96, (ctx) => {
      const grad = ctx.createLinearGradient(0, 0, 128, 96);
      grad.addColorStop(0, "#22d3ee");
      grad.addColorStop(1, "#a855f7");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 96);
      ctx.fillStyle = "#060614";
      ctx.fillRect(8, 8, 112, 80);
      ctx.fillStyle = "rgba(103,232,249,0.9)";
      for (let i = 0; i < 6; i++) ctx.fillRect(18 + i * 16, 68 - i * 8, 10, i * 8 + 8);
      ctx.fillStyle = "#f472b6";
      ctx.fillRect(18, 18, 42, 8);
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.54), new THREE.MeshBasicMaterial({ map: screenTex }));
    screen.position.set(0, 1.28, 0.416);
    g.add(screen);
    const marquee = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.18, 0.06), std(color, 0.4, 0, color, 1.7));
    marquee.position.set(0, 1.75, 0.42);
    g.add(marquee);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.1, 0.36), std(0x120d24, 0.5));
    deck.position.set(0, 0.9, 0.34);
    deck.rotation.x = -0.2;
    g.add(deck);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8), std(0xef4444, 0.4));
    stick.position.set(-0.22, 1.02, 0.42);
    g.add(stick);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), std(0xef4444, 0.3, 0, 0xef4444, 0.8));
    ball.position.set(-0.22, 1.11, 0.42);
    g.add(ball);
    for (const [x, c] of [[0.1, 0x67e8f9], [0.28, 0xfbbf24]] as [number, number][]) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 10), std(c, 0.4, 0, c, 1.2));
      btn.position.set(x, 0.98, 0.44);
      btn.rotation.x = 1.2;
      g.add(btn);
    }
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.86), std(0x0f0a1c, 0.6));
    base.position.y = 0.05;
    g.add(base);
  } else if (itemId === "cat") {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.9), std(0x3a2a2e, 0.9));
    base.position.y = 0.05;
    g.add(base);
    const postMat = std(0xc9a27a, 0.95);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 1.25, 12), postMat);
    post.position.y = 0.7;
    g.add(post);
    const mid = new THREE.Mesh(new RoundedBoxGeometry(0.82, 0.12, 0.72, 3, 0.05), std(0x53405a, 0.9));
    mid.position.set(0.16, 0.68, 0);
    g.add(mid);
    const top = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.12, 0.66, 3, 0.05), std(0x6a4f75, 0.9));
    top.position.set(-0.1, 1.32, 0.06);
    g.add(top);
    const house = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.4, 0.44), std(0xf472b6, 0.9));
    house.position.set(-0.16, 1.56, 0.08);
    g.add(house);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.26, 4), std(0xfbcfe8, 0.9));
    roof.position.set(-0.16, 1.88, 0.08);
    roof.rotation.y = Math.PI / 4;
    g.add(roof);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.11, 16), std(0x241624, 1));
    hole.position.set(0.06, 1.56, 0.305);
    g.add(hole);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), std(0xfbbf24, 0.5, 0, 0xfbbf24, 0.5));
    ball.position.set(0.48, 1.06, 0.2);
    g.add(ball);
    const string = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.24, 6), std(0xe5e7eb, 0.8));
    string.position.set(0.48, 1.2, 0.2);
    g.add(string);
  } else if (itemId === "record") {
    const stand = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.6, 0.62, 3, 0.05), std(0x5a3a2c, 0.75));
    stand.position.y = 0.62;
    g.add(stand);
    for (const x of [-0.46, 0.46]) {
      for (const z of [-0.24, 0.24]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, 0.07), std(0x3a251c, 0.8));
        leg.position.set(x, 0.17, z);
        g.add(leg);
      }
    }
    const deck = new THREE.Mesh(new RoundedBoxGeometry(1.16, 0.07, 0.68, 3, 0.02), std(0x2a1e2c, 0.6));
    deck.position.y = 0.94;
    g.add(deck);
    const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.025, 24), std(0x0d0d14, 0.4));
    platter.position.set(-0.2, 0.98, 0);
    g.add(platter);
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.028, 20), std(0xf472b6, 0.5, 0, 0xf472b6, 0.5));
    label.position.set(-0.2, 0.985, 0);
    g.add(label);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.34), std(0xd4d4d8, 0.4, 0.5));
    arm.position.set(0.16, 1.02, -0.04);
    arm.rotation.y = 0.5;
    g.add(arm);
    const speaker = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.3, 0.26, 2, 0.04), std(0x1f1a2e, 0.6));
    speaker.position.set(0.34, 1.12, 0.14);
    g.add(speaker);
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.018, 8, 20), std(0xf472b6, 0.4, 0, 0xf472b6, 1.8));
    glowRing.position.set(0.34, 1.12, 0.28);
    g.add(glowRing);
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.36), std(0x3a251c, 0.85));
    crate.position.set(0.72, 0.15, 0.12);
    g.add(crate);
    for (let i = 0; i < 4; i++) {
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.34), std([0x22d3ee, 0xfbbf24, 0xf472b6, 0xa78bfa][i], 0.8));
      sleeve.position.set(0.55 + i * 0.1, 0.38, 0.12);
      g.add(sleeve);
    }
  } else if (itemId === "bed") {
    const frame = new THREE.Mesh(new RoundedBoxGeometry(1.56, 0.34, 2.24, 4, 0.08), std(0x3d4f8f, 0.85));
    frame.position.y = 0.2;
    g.add(frame);
    const mattress = new THREE.Mesh(new RoundedBoxGeometry(1.44, 0.24, 2.08, 4, 0.08), std(0xf1f5ff, 0.95));
    mattress.position.y = 0.5;
    g.add(mattress);
    const blanket = new THREE.Mesh(new RoundedBoxGeometry(1.46, 0.14, 1.3, 4, 0.06), std(0x6d8fd8, 0.95));
    blanket.position.set(0, 0.66, 0.36);
    g.add(blanket);
    const fold = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.05, 0.2), std(0xfbcfe8, 0.95));
    fold.position.set(0, 0.74, -0.3);
    g.add(fold);
    const pillow = new THREE.Mesh(new RoundedBoxGeometry(0.74, 0.16, 0.44, 3, 0.07), std(0xffffff, 0.95));
    pillow.position.set(-0.32, 0.69, -0.78);
    g.add(pillow);
    const pillow2 = pillow.clone();
    pillow2.position.x = 0.32;
    g.add(pillow2);
    const head = new THREE.Mesh(new RoundedBoxGeometry(1.56, 0.86, 0.16, 3, 0.06), std(0x2f3d73, 0.85));
    head.position.set(0, 0.6, -1.12);
    g.add(head);
    const lightStrip = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.04, 0.05), std(0x93c5fd, 0.3, 0, 0x60a5fa, 1.8));
    lightStrip.position.set(0, 1.001, -1.12);
    g.add(lightStrip);
  } else if (itemId === "speaker") {
    for (const sx of [-0.48, 0.48]) {
      const cab = new THREE.Mesh(new RoundedBoxGeometry(0.44, 1.5, 0.46, 3, 0.05), std(0x171226, 0.7));
      cab.position.set(sx, 0.75, 0);
      g.add(cab);
      for (const [y, r, c] of [[0.46, 0.16, 0xe879f9], [0.98, 0.12, 0x22d3ee], [1.3, 0.06, 0xfbbf24]] as [number, number, number][]) {
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.03, 18), std(0x0b0814, 0.5));
        cone.rotation.x = Math.PI / 2;
        cone.position.set(sx, y, 0.235);
        g.add(cone);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.86, 0.016, 8, 20), std(c, 0.4, 0, c, 1.6));
        ring.position.set(sx, y, 0.252);
        g.add(ring);
      }
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.06, 0.4), std(0x2a2144, 0.6));
    bar.position.y = 0.03;
    g.add(bar);
  } else {
    const fallback = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), std(color, 0.8));
    fallback.position.y = 0.5;
    g.add(fallback);
  }
  g.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });
  return g;
}

/* ------------------------------------------------------------------ */
/* district scene                                                      */
/* ------------------------------------------------------------------ */

export function buildLoftCity(scene: THREE.Scene, opts: CityBuildOpts): CityHandle {
  const group = new THREE.Group();
  group.name = "rooftop-loft-city";
  scene.add(group);
  const colliders: Collider[] = [];
  const pois: Poi[] = [];
  const shards: Shard[] = [];
  const shardMeshes: THREE.Mesh[] = [];
  const animated: ((t: number, dt: number) => void)[] = [];
  const rand = rng(20261227);
  const glowTex = glowTexture("#ffffff");

  const addBox = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const addCollider = (minX: number, maxX: number, minZ: number, maxZ: number) => {
    colliders.push({ minX, maxX, minZ, maxZ });
  };
  const glowSprite = (color: number, x: number, y: number, z: number, size: number, opacity = 0.5) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    sprite.scale.setScalar(size);
    sprite.position.set(x, y, z);
    group.add(sprite);
    return sprite;
  };

  /* ---------------- lighting and sky ---------------- */
  const hemi = new THREE.HemisphereLight(0x9aa8ff, 0x2a1838, 1.05);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xc7d4ff, 1.5);
  moon.position.set(-24, 42, 26);
  moon.target.position.set(0, 0, -8);
  if (opts.shadows) {
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    moon.shadow.camera.near = 5;
    moon.shadow.camera.far = 120;
    moon.shadow.camera.left = -26;
    moon.shadow.camera.right = 26;
    moon.shadow.camera.top = 32;
    moon.shadow.camera.bottom = -32;
    moon.shadow.bias = -0.001;
  }
  scene.add(moon);
  scene.add(moon.target);

  const warmA = new THREE.PointLight(0xffb86b, 42, 24, 1.7);
  warmA.position.set(0, 3.6, -27);
  group.add(warmA);
  const warmB = new THREE.PointLight(0xffd2a1, 24, 18, 1.8);
  warmB.position.set(0, 2.9, 14);
  group.add(warmB);
  const poolLight = new THREE.PointLight(0x4ad8ff, 22, 16, 1.8);
  poolLight.position.set(-4.3, 1.2, 14.5);
  group.add(poolLight);

  const skyMat = new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, depthWrite: false, fog: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(330, 28, 18), skyMat);
  sky.frustumCulled = false;
  group.add(sky);

  // moon disc + halo
  const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicMaterial({ color: 0xfff5dc, fog: false }));
  moonDisc.position.set(-82, 108, -190);
  moonDisc.lookAt(0, 0, 0);
  group.add(moonDisc);
  const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xbcd2ff, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  moonHalo.scale.setScalar(78);
  moonHalo.position.copy(moonDisc.position);
  group.add(moonHalo);

  // stars
  const starCount = 760;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(0.12 + rand() * 0.88);
    const r = 300;
    starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPos[i * 3 + 1] = Math.cos(phi) * r;
    starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xe6ecff, size: 1.25, sizeAttenuation: false, transparent: true, opacity: 0.9, depthWrite: false, fog: false });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  group.add(stars);

  /* ---------------- distant skyline ---------------- */
  const facades = [
    facadeTexture("tower", 911),
    facadeTexture("office", 922),
    facadeTexture("hotel", 933),
    facadeTexture("industrial", 944),
  ];
  const towerMats = facades.map((tex) =>
    new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.55, color: 0x8f9bd0, roughness: 0.8 }),
  );
  const towerCapCols = [0x22d3ee, 0xf472b6, 0xfbbf24, 0xa78bfa];
  for (let i = 0; i < 46; i++) {
    const angle = (i / 46) * Math.PI * 2 + rand() * 0.12;
    const radius = 34 + rand() * 62;
    const w = 6 + rand() * 9;
    const d = 6 + rand() * 9;
    const h = 16 + rand() * 48 + (Math.abs(Math.sin(angle)) > 0.6 ? 10 : 0);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), towerMats[i % towerMats.length]);
    tower.position.set(x, -36 + h / 2, z);
    tower.rotation.y = (i % 4) * 0.18;
    group.add(tower);
    if (i % 3 === 0) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.35, d * 0.92), std(towerCapCols[i % 4], 0.4, 0, towerCapCols[i % 4], 2));
      cap.position.set(x, -36 + h + 0.2, z);
      cap.rotation.y = tower.rotation.y;
      group.add(cap);
      addBox(0.22, 5 + rand() * 6, 0.22, std(0x3b3f55, 0.7), x, -36 + h + 3, z);
    }
  }
  // city floor far below with street lights
  const cityFloor = new THREE.Mesh(new THREE.PlaneGeometry(640, 640), new THREE.MeshBasicMaterial({ color: 0x070614 }));
  cityFloor.rotation.x = -Math.PI / 2;
  cityFloor.position.y = -36;
  group.add(cityFloor);
  const lightCount = 520;
  const lightPos = new Float32Array(lightCount * 3);
  const lightCol = new Float32Array(lightCount * 3);
  const palette = [new THREE.Color(0xffc66b), new THREE.Color(0x67e8f9), new THREE.Color(0xf472b6), new THREE.Color(0xa78bfa)];
  for (let i = 0; i < lightCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = 16 + rand() * 120;
    lightPos[i * 3] = Math.cos(a) * r;
    lightPos[i * 3 + 1] = -35.6;
    lightPos[i * 3 + 2] = Math.sin(a) * r;
    const c = palette[Math.floor(rand() * palette.length)];
    lightCol[i * 3] = c.r;
    lightCol[i * 3 + 1] = c.g;
    lightCol[i * 3 + 2] = c.b;
  }
  const downGeo = new THREE.BufferGeometry();
  downGeo.setAttribute("position", new THREE.BufferAttribute(lightPos, 3));
  downGeo.setAttribute("color", new THREE.BufferAttribute(lightCol, 3));
  const downLights = new THREE.Points(downGeo, new THREE.PointsMaterial({ size: 1.05, map: glowTex, vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  group.add(downLights);

  /* ---------------- deck ---------------- */
  const deckMat = new THREE.MeshStandardMaterial({ map: plankTexture("#6f4c33"), roughness: 0.82 });
  deckMat.map!.repeat.set(8, 26);
  const deck = addBox(24, 0.5, DECK_MAX_Z - DECK_MIN_Z, deckMat, 0, -0.25, 0);
  deck.receiveShadow = true;
  const deckTrim = std(0x3b2a22, 0.6, 0.2);
  addBox(24.3, 0.16, 0.5, deckTrim, 0, 0.04, DECK_MAX_Z);
  addBox(24.3, 0.16, 0.5, deckTrim, 0, 0.04, DECK_MIN_Z);
  // glass perimeter railing
  const railMat = new THREE.MeshStandardMaterial({ color: 0xa9d8ff, transparent: true, opacity: 0.16, roughness: 0.12, metalness: 0.4, side: THREE.DoubleSide });
  const railPost = std(0x8d97b8, 0.35, 0.7);
  for (const sx of [-11.85, 11.85]) {
    addBox(0.08, 1.05, DECK_MAX_Z - DECK_MIN_Z - 1, railMat, sx, 0.56, 0);
    for (let z = DECK_MIN_Z + 2; z <= DECK_MAX_Z - 2; z += 5.2) addBox(0.1, 1.15, 0.1, railPost, sx, 0.58, z);
    addBox(0.12, 0.08, DECK_MAX_Z - DECK_MIN_Z, railPost, sx, 1.1, 0);
  }
  addBox(23.7, 1.05, 0.08, railMat, 0, 0.56, DECK_MAX_Z - 0.12);
  for (let x = -11; x <= 11; x += 4.4) addBox(0.1, 1.15, 0.1, railPost, x, 0.58, DECK_MAX_Z - 0.12);
  addBox(23.7, 0.08, 0.12, railPost, 0, 1.1, DECK_MAX_Z - 0.12);

  /* ---------------- loft shell ---------------- */
  const loftFloorMat = new THREE.MeshStandardMaterial({ map: plankTexture("#a06e48"), roughness: 0.78 });
  loftFloorMat.map!.repeat.set(7, 8);
  const loftFloor = addBox(LOFT_HALF_X * 2, 0.1, LOFT_BACK_Z - LOFT_FRONT_Z, loftFloorMat, 0, 0.03, (LOFT_BACK_Z + LOFT_FRONT_Z) / 2);
  loftFloor.receiveShadow = true;
  const wallMat = std(0x2b2547, 0.86);
  const wallWarm = std(0x3a3158, 0.86);
  const trimMat = std(0x14101f, 0.65);

  // back wall, left wall, right wall
  addBox(LOFT_HALF_X * 2 + 0.4, 5.0, 0.34, wallMat, 0, 2.5, LOFT_BACK_Z);
  addCollider(-LOFT_HALF_X - 0.3, LOFT_HALF_X + 0.3, LOFT_BACK_Z - 0.3, LOFT_BACK_Z + 0.3);
  addBox(0.34, 5.0, LOFT_FRONT_Z - LOFT_BACK_Z, wallWarm, -LOFT_HALF_X, 2.5, (LOFT_FRONT_Z + LOFT_BACK_Z) / 2);
  addCollider(-LOFT_HALF_X - 0.28, -LOFT_HALF_X + 0.28, LOFT_BACK_Z, LOFT_FRONT_Z);
  addBox(0.34, 5.0, LOFT_FRONT_Z - LOFT_BACK_Z, wallWarm, LOFT_HALF_X, 2.5, (LOFT_FRONT_Z + LOFT_BACK_Z) / 2);
  addCollider(LOFT_HALF_X - 0.28, LOFT_HALF_X + 0.28, LOFT_BACK_Z, LOFT_FRONT_Z);

  // front wall with a wide open doorway and glass panels either side
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x9bd8ff, transparent: true, opacity: 0.2, roughness: 0.1, metalness: 0.35, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const x0 = side * DOOR_HALF;
    const x1 = side * LOFT_HALF_X;
    const cx = (x0 + x1) / 2;
    const w = Math.abs(x1 - x0);
    addBox(w, 0.5, 0.3, wallWarm, cx, 0.25, LOFT_FRONT_Z);
    addBox(w, 0.55, 0.34, wallWarm, cx, 4.72, LOFT_FRONT_Z);
    addBox(w, 3.6, 0.06, glassMat, cx, 2.35, LOFT_FRONT_Z);
    for (let i = 0; i <= 3; i++) {
      addBox(0.1, 3.7, 0.16, trimMat, x0 + ((x1 - x0) * i) / 3, 2.35, LOFT_FRONT_Z);
    }
    addBox(w, 0.1, 0.16, trimMat, cx, 2.35, LOFT_FRONT_Z);
    addCollider(Math.min(x0, x1), Math.max(x0, x1), LOFT_FRONT_Z - 0.2, LOFT_FRONT_Z + 0.2);
  }
  // door frame posts
  for (const sx of [-1, 1]) addBox(0.22, 4.6, 0.34, trimMat, sx * DOOR_HALF, 2.3, LOFT_FRONT_Z);
  // loft side trim posts
  for (const sx of [-1, 1]) addBox(0.4, 5.1, 0.4, trimMat, sx * LOFT_HALF_X, 2.55, LOFT_FRONT_Z);

  // pergola beams (open ceiling so the camera can always see inside)
  const beamMat = std(0x3a2a22, 0.7);
  addBox(LOFT_HALF_X * 2 + 0.8, 0.26, 0.3, beamMat, 0, 5.1, LOFT_BACK_Z + 0.2);
  addBox(LOFT_HALF_X * 2 + 0.8, 0.26, 0.3, beamMat, 0, 5.1, LOFT_FRONT_Z - 0.2);
  for (let z = LOFT_BACK_Z + 3; z <= LOFT_FRONT_Z - 2; z += 3.1) {
    addBox(LOFT_HALF_X * 2 + 0.6, 0.16, 0.24, beamMat, 0, 5.08, z);
  }
  for (const z of [LOFT_BACK_Z + 4.5, LOFT_BACK_Z + 11, LOFT_BACK_Z + 17.5]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      pts.push(new THREE.Vector3(-9.4 + 18.8 * t, 4.86 - Math.sin(Math.PI * t) * 0.36, z));
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x2a2028 })));
    for (let i = 1; i < 11; i++) {
      const t = i / 11;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), std(0xffe2a8, 0.5, 0, 0xffb347, 2.2));
      bulb.position.set(-9.4 + 18.8 * t, 4.82 - Math.sin(Math.PI * t) * 0.36, z);
      group.add(bulb);
    }
  }

  // back wall feature: neon sign, posters, window frames
  const signTex = neonSignTexture("ROOFTOP LOFT", "pink", { sub: "屋上ロフト · DISTRICT 03", w: 640, h: 160 });
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.9, roughness: 0.6 });
  const loftSign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.6), signMat);
  loftSign.position.set(0, 3.55, LOFT_BACK_Z + 0.19);
  group.add(loftSign);
  // sign above the doorway facing the terrace
  const doorSignTex = neonSignTexture("LOFT 03", "cyan", { sub: "MIRAVEIL WORLDS", w: 512, h: 128 });
  const doorSign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), new THREE.MeshStandardMaterial({ map: doorSignTex, emissiveMap: doorSignTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.9, roughness: 0.6 }));
  doorSign.position.set(0, 4.25, LOFT_FRONT_Z + 0.2);
  group.add(doorSign);

  const posters: [string, string, string, string][] = [
    ["MIDNIGHT", "LO-FI RADIO", "#3b1d5e", "#f9a8d4"],
    ["AETHER", "BEYOND THE VEIL", "#0f2f4a", "#67e8f9"],
    ["NEON", "DOWNTOWN 01", "#3a1430", "#fbbf24"],
    ["SAKURA", "DISTRICT 02", "#4a1d2e", "#fbcfe8"],
  ];
  posters.forEach(([t, s, bg, fg], i) => {
    const side = i < 2 ? -1 : 1;
    const zPos = i % 2 === 0 ? -29 : -22.5;
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.2), new THREE.MeshStandardMaterial({ map: posterTexture(t, s, bg, fg), roughness: 0.85, emissive: new THREE.Color(fg), emissiveIntensity: 0.12 }));
    poster.position.set(side * (LOFT_HALF_X - 0.18), 3.3, zPos);
    poster.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(poster);
  });

  /* ---------------- loft kitchen (right wall) ---------------- */
  const counterMat = std(0x3b3358, 0.7);
  const counterTop = std(0xd8d2e8, 0.4, 0.1);
  addBox(1.75, 0.88, 7.6, counterMat, 8.35, 0.5, -32.1);
  addBox(1.9, 0.1, 7.9, counterTop, 8.35, 0.99, -32.1);
  addCollider(7.35, 9.3, -36.1, -28.0);
  // cabinet doors
  for (let z = -35.4; z <= -28.8; z += 1.1) addBox(0.05, 0.7, 0.92, std(0x2c2646, 0.6), 7.46, 0.52, z);
  // fridge
  addBox(1.25, 2.25, 1.15, std(0xcfd6ea, 0.35, 0.35), 8.62, 1.13, -36.3);
  addBox(0.08, 0.9, 0.08, std(0x8c93ad, 0.3, 0.6), 7.96, 1.5, -36.0);
  addCollider(7.9, 9.32, -37.0, -35.6);
  // sink, kettle, snack shelf
  addBox(0.9, 0.05, 0.62, std(0x20243a, 0.35, 0.6), 8.4, 1.05, -34.1);
  const tap = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 16, Math.PI), std(0xcbd5e1, 0.25, 0.8));
  tap.rotation.y = Math.PI / 2;
  tap.position.set(8.95, 1.16, -34.1);
  group.add(tap);
  const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.3, 16), std(0xe8e1cf, 0.4, 0.2));
  kettle.position.set(8.35, 1.2, -31.6);
  group.add(kettle);
  const kettleGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 8), std(0x22d3ee, 0.4, 0, 0x22d3ee, 2));
  kettleGlow.position.set(8.35, 1.37, -31.6);
  group.add(kettleGlow);
  const shelfBack = addBox(0.36, 1.6, 3.6, std(0x231d38, 0.8), 9.28, 2.35, -31.2);
  shelfBack.castShadow = false;
  for (let row = 0; row < 3; row++) {
    const y = 1.85 + row * 0.5;
    addBox(0.5, 0.05, 3.5, std(0x4a3a30, 0.7), 9.05, y, -31.2);
    for (let k = 0; k < 6; k++) {
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.24, 10), std([0xfbbf24, 0xf472b6, 0x86efac, 0x93c5fd, 0xfda4af, 0xc4b5fd][k], 0.5));
      jar.position.set(9.05, y + 0.15, -32.75 + k * 0.56);
      group.add(jar);
    }
  }
  // pendant lamps above the counter
  for (const z of [-34.4, -32.1, -29.8]) {
    const cord = addBox(0.025, 1.9, 0.025, std(0x1a1528, 0.6), 8.2, 3.6, z);
    cord.castShadow = false;
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.3, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb257, emissiveIntensity: 1.6, roughness: 0.6, side: THREE.DoubleSide }));
    shade.position.set(8.2, 2.62, z);
    group.add(shade);
    const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), std(0xfff1c9, 0.4, 0, 0xffb257, 2.4));
    lampBulb.position.set(8.2, 2.5, z);
    group.add(lampBulb);
    glowSprite(0xffb257, 8.2, 2.48, z, 1.2, 0.32);
  }

  /* ---------------- decor studio (left wall) ---------------- */
  addBox(1.05, 0.92, 4.6, std(0x41305c, 0.8), -8.72, 0.5, -27.2);
  addBox(1.15, 0.09, 4.8, std(0xe6d6c8, 0.5), -8.72, 0.99, -27.2);
  addCollider(-9.35, -8.1, -29.8, -24.6);
  // fabric rolls and swatch boards
  for (let i = 0; i < 6; i++) {
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.9, 12), std([0xf472b6, 0x8b5cf6, 0x22d3ee, 0xfbbf24, 0x34d399, 0xfb7185][i], 0.8));
    roll.rotation.z = Math.PI / 2;
    roll.position.set(-8.65, 1.14, -29.2 + i * 0.24);
    group.add(roll);
  }
  addBox(0.08, 1.9, 3.2, std(0x1f1936, 0.7), -9.28, 2.7, -27.2);
  for (let i = 0; i < 5; i++) {
    const swatch = addBox(0.06, 0.5, 0.5, std([0xf9a8d4, 0xc4b5fd, 0x7dd3fc, 0xfde68a, 0x86efac][i], 0.8), -9.22, 3.2, -28.4 + i * 0.6);
    swatch.castShadow = false;
  }
  const designLamp = addBox(0.03, 1.6, 0.03, std(0x111, 0.4, 0.5), -8.7, 2.8, -25.0);
  designLamp.castShadow = false;
  const designBulb = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.24, 14, 1, true), new THREE.MeshStandardMaterial({ color: 0xffe4ec, emissive: 0xf472b6, emissiveIntensity: 1.5, roughness: 0.5, side: THREE.DoubleSide }));
  designBulb.position.set(-8.7, 2.0, -25.0);
  group.add(designBulb);
  glowSprite(0xf472b6, -8.7, 1.94, -25.0, 1.1, 0.3);

  /* ---------------- wardrobe corner (left front) ---------------- */
  addBox(0.12, 2.1, 3.0, std(0x2a2038, 0.6, 0.2), -9.25, 1.25, -19.2);
  addBox(0.7, 0.08, 3.1, std(0x8d97b8, 0.3, 0.7), -8.95, 2.22, -19.2);
  addCollider(-9.35, -8.6, -20.9, -17.6);
  for (let i = 0; i < 5; i++) {
    const z = -20.4 + i * 0.56;
    const hanger = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.015, 6, 12, Math.PI * 1.5), std(0xcbd5e1, 0.3, 0.7));
    hanger.rotation.y = Math.PI / 2;
    hanger.position.set(-8.95, 2.08, z);
    group.add(hanger);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.25 - (i % 2) * 0.18, 0.42), std([0xf472b6, 0x8b5cf6, 0x22d3ee, 0xfbbf24, 0xfbcfe8][i], 0.9));
    cloth.position.set(-8.95, 1.36 - (i % 2) * 0.09, z);
    group.add(cloth);
  }
  const wardrobeMirror = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.0), new THREE.MeshStandardMaterial({ color: 0xbfe3ff, roughness: 0.08, metalness: 0.85, emissive: 0x1e3a5f, emissiveIntensity: 0.35 }));
  wardrobeMirror.rotation.y = Math.PI / 2;
  wardrobeMirror.position.set(-9.4, 1.45, -18.0);
  group.add(wardrobeMirror);

  /* ---------------- lounge rug (built-in) ---------------- */
  const loungeRug = new THREE.Mesh(new THREE.CircleGeometry(2.3, 40), new THREE.MeshStandardMaterial({ color: 0x4c2a6e, roughness: 0.95 }));
  loungeRug.rotation.x = -Math.PI / 2;
  loungeRug.position.set(0, 0.095, -34.6);
  group.add(loungeRug);
  const loungeRing = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.05, 40), new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.9, side: THREE.DoubleSide, emissive: 0xbe185d, emissiveIntensity: 0.25 }));
  loungeRing.rotation.x = -Math.PI / 2;
  loungeRing.position.set(0, 0.1, -34.6);
  group.add(loungeRing);

  /* ---------------- pool ---------------- */
  const poolMinX = -6.7;
  const poolMaxX = -1.9;
  const poolMinZ = 7.7;
  const poolMaxZ = 21.4;
  const poolCx = (poolMinX + poolMaxX) / 2;
  const poolCz = (poolMinZ + poolMaxZ) / 2;
  const poolBorder = std(0x4a4f6a, 0.6);
  addBox(poolMaxX - poolMinX + 0.5, 0.22, 0.3, poolBorder, poolCx, 0.11, poolMinZ - 0.1);
  addBox(poolMaxX - poolMinX + 0.5, 0.22, 0.3, poolBorder, poolCx, 0.11, poolMaxZ + 0.1);
  addBox(0.3, 0.22, poolMaxZ - poolMinZ + 0.5, poolBorder, poolMinX - 0.1, 0.11, poolCz);
  addBox(0.3, 0.22, poolMaxZ - poolMinZ + 0.5, poolBorder, poolMaxX + 0.1, 0.11, poolCz);
  addCollider(poolMinX - 0.3, poolMaxX + 0.3, poolMinZ - 0.3, poolMaxZ + 0.3);
  const waterTex = waterTexture();
  waterTex.repeat.set(2, 5);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(poolMaxX - poolMinX, poolMaxZ - poolMinZ), new THREE.MeshStandardMaterial({ map: waterTex, color: 0x7fdcff, roughness: 0.12, metalness: 0.5, emissive: 0x0b5c80, emissiveIntensity: 0.7, transparent: true, opacity: 0.92 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(poolCx, 0.16, poolCz);
  group.add(water);
  animated.push((t) => {
    waterTex.offset.y = (t * 0.035) % 1;
    waterTex.offset.x = Math.sin(t * 0.16) * 0.05;
  });
  // pool ladder
  for (const x of [-2.55, -2.2]) {
    const rail = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 8, 18, Math.PI), std(0xd7deef, 0.25, 0.8));
    rail.rotation.y = Math.PI / 2;
    rail.rotation.z = Math.PI / 2;
    rail.position.set(x, 0.52, poolMinZ + 3.2);
    group.add(rail);
  }
  // sun loungers
  const loungerMat = std(0x2a2440, 0.8);
  const cushionMat = std(0xfbcfe8, 0.88);
  for (const z of [10.4, 13.2, 16.0]) {
    const chair = new THREE.Group();
    chair.position.set(0.4, 0, z);
    chair.rotation.y = -0.1;
    addBox(0.8, 0.16, 1.9, loungerMat, 0, 0.3, 0, chair);
    addBox(0.74, 0.1, 1.0, cushionMat, 0, 0.42, 0.36, chair);
    const back = addBox(0.74, 0.1, 0.82, cushionMat, 0, 0.62, -0.74, chair);
    back.rotation.x = 0.72;
    for (const lx of [-0.34, 0.34]) {
      addBox(0.06, 0.24, 0.06, loungerMat, lx, 0.12, 0.8, chair);
      addBox(0.06, 0.24, 0.06, loungerMat, lx, 0.12, -0.8, chair);
    }
    group.add(chair);
    addCollider(0.4 - 0.46, 0.4 + 0.46, z - 0.98, z + 0.98);
  }
  // rolled towels
  for (const z of [10.6, 13.4]) {
    const towel = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 12), std(0xffffff, 0.95));
    towel.rotation.z = Math.PI / 2;
    towel.position.set(0.4, 0.5, z + 0.55);
    group.add(towel);
  }
  // floating ring in the pool
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.16, 10, 24), std(0xfb7185, 0.6, 0, 0xbe123c, 0.3));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(-4.6, 0.24, 12.6);
  group.add(ring);

  /* ---------------- poolside bar (right side) ---------------- */
  addBox(3.5, 1.05, 0.85, std(0x2b2848, 0.7), 8.2, 0.55, 23.1);
  addBox(3.8, 0.1, 1.1, std(0xe7e2f2, 0.4, 0.15), 8.2, 1.11, 23.1);
  addCollider(6.4, 10.0, 22.5, 23.7);
  for (let i = 0; i < 4; i++) {
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.1, 14), std(0xf472b6, 0.6));
    stool.position.set(6.8 + i * 0.86, 0.68, 22.0);
    group.add(stool);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.66, 8), std(0x8d97b8, 0.3, 0.7));
    stem.position.set(6.8 + i * 0.86, 0.34, 22.0);
    group.add(stem);
  }
  addBox(0.3, 2.4, 3.2, std(0x201a36, 0.7), 9.65, 2.1, 23.0);
  addCollider(9.4, 9.9, 21.3, 24.7);
  for (let row = 0; row < 3; row++) {
    const y = 1.35 + row * 0.62;
    addBox(0.45, 0.06, 3.0, std(0x4a3a30, 0.7), 9.42, y, 23.0);
    for (let k = 0; k < 7; k++) {
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.3, 10), std([0x22d3ee, 0xf472b6, 0xfbbf24, 0x86efac, 0xc4b5fd, 0xfb7185, 0x7dd3fc][(k + row) % 7], 0.35, 0.2));
      bottle.position.set(9.38, y + 0.2, 21.7 + k * 0.42);
      group.add(bottle);
    }
  }
  const barSignTex = neonSignTexture("POOL BAR", "cyan", { sub: "プールサイド", w: 512, h: 128 });
  const barSign = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.75), new THREE.MeshStandardMaterial({ map: barSignTex, emissiveMap: barSignTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.9, roughness: 0.6 }));
  barSign.position.set(9.46, 3.42, 23.0);
  barSign.rotation.y = -Math.PI / 2;
  group.add(barSign);
  glowSprite(0x22d3ee, 9.2, 3.4, 23.0, 2.4, 0.22);

  /* ---------------- telescope (south edge) ---------------- */
  const tele = new THREE.Group();
  tele.position.set(0, 0, 36.8);
  group.add(tele);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = addBox(0.06, 1.35, 0.06, std(0xbfc7dd, 0.3, 0.7), Math.cos(a) * 0.28, 0.66, Math.sin(a) * 0.28, tele);
    leg.rotation.z = Math.cos(a) * 0.2;
    leg.rotation.x = -Math.sin(a) * 0.2;
  }
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 1.9, 16), std(0x2d3352, 0.4, 0.5));
  tube.rotation.x = Math.PI / 2 - 0.5;
  tube.rotation.z = 0.25;
  tube.position.set(0, 1.62, -0.25);
  tele.add(tube);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), std(0x9be7ff, 0.1, 0.6, 0x22d3ee, 1.4));
  lens.position.set(0.22, 1.98, 0.56);
  lens.rotation.x = -0.5;
  lens.rotation.z = 0.25;
  tele.add(lens);
  addCollider(-0.5, 0.5, 36.2, 37.5);

  /* ---------------- fire pit lounge in the middle ---------------- */
  const fireX = 4.4;
  const fireZ = 4.0;
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.62, 0.42, 20), std(0x2f2c40, 0.7, 0.2));
  bowl.position.set(fireX, 0.26, fireZ);
  group.add(bowl);
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10), std(0xff9a4d, 0.4, 0, 0xff6b1a, 2.0));
  ember.scale.set(1, 0.4, 1);
  ember.position.set(fireX, 0.5, fireZ);
  group.add(ember);
  const flameMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffb257, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });
  const flames: THREE.Sprite[] = [];
  for (let i = 0; i < 4; i++) {
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: i % 2 ? 0xff7a2f : 0xffc36b, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    flame.position.set(fireX + (i - 1.5) * 0.16, 0.78, fireZ + ((i * 7) % 3 - 1) * 0.12);
    flame.scale.setScalar(0.8);
    group.add(flame);
    flames.push(flame);
  }
  animated.push((t) => {
    flames.forEach((f, i) => {
      const s = 0.65 + Math.sin(t * 6 + i * 1.7) * 0.16;
      f.scale.setScalar(s);
      f.material.opacity = 0.42 + Math.sin(t * 8 + i) * 0.14;
    });
    ember.material.emissiveIntensity = 1.7 + Math.sin(t * 5) * 0.4;
  });
  glowSprite(0xff9a4d, fireX, 0.8, fireZ, 4.2, 0.32);
  addCollider(fireX - 0.8, fireX + 0.8, fireZ - 0.8, fireZ + 0.8);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.85, 0.34, 0.85, 3, 0.12), std(i % 2 ? 0x5b3f8e : 0x3b4d8f, 0.92));
    seat.position.set(fireX + Math.cos(a) * 1.65, 0.25, fireZ + Math.sin(a) * 1.65);
    group.add(seat);
  }

  /* ---------------- string lights over the terrace ---------------- */
  const poleMat = std(0x2a2220, 0.7);
  const stringMat = new THREE.LineBasicMaterial({ color: 0x241c26 });
  const bulbMat = std(0xffe2a8, 0.5, 0, 0xffb347, 2.2);
  const poleZ = [1, 13.5, 26, 38.5];
  for (const z of poleZ) {
    for (const sx of [-10.9, 10.9]) {
      addBox(0.14, 4.3, 0.14, poleMat, sx, 2.15, z);
      addCollider(sx - 0.18, sx + 0.18, z - 0.18, z + 0.18);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), std(0xffd9a0, 0.5, 0, 0xffb257, 2));
      cap.position.set(sx, 4.38, z);
      group.add(cap);
    }
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      pts.push(new THREE.Vector3(-10.9 + 21.8 * t, 4.18 - Math.sin(Math.PI * t) * 0.75, z));
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), stringMat));
    for (let i = 1; i < 14; i++) {
      const t = i / 14;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), bulbMat);
      bulb.scale.set(1, 1.25, 1);
      bulb.position.set(-10.9 + 21.8 * t, 4.08 - Math.sin(Math.PI * t) * 0.75, z);
      group.add(bulb);
    }
  }
  // two lines running along the terrace
  for (const sx of [-10.9, 10.9]) {
    for (let z = 1; z < 38.5; z += 12.5) {
      const pts = [new THREE.Vector3(sx, 4.2, z), new THREE.Vector3(sx, 3.95 + (z % 2) * 0.04, z + 6.25), new THREE.Vector3(sx, 4.2, z + 12.5)];
      const curve = new THREE.QuadraticBezierCurve3(pts[0], pts[1], pts[2]);
      const linePts = curve.getPoints(20);
      linePts.forEach((p) => (p.y -= 0.12));
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(linePts), stringMat));
      for (let i = 1; i < 10; i++) {
        const p = curve.getPoint(i / 10);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), bulbMat);
        bulb.position.set(p.x, p.y - 0.18, p.z);
        group.add(bulb);
      }
    }
  }

  /* ---------------- planters and rooftop greenery ---------------- */
  const shrubMat = std(0x1f7a57, 0.85);
  const shrubMat2 = std(0x2c9a6e, 0.85);
  const planterMat = std(0x2f2a44, 0.85);
  const planters: [number, number, number, number][] = [
    [-10.2, 33.5, 2.4, 1.0],
    [10.2, 33.5, 2.4, 1.0],
    [-10.2, -11.5, 2.0, 1.0],
    [10.2, -11.5, 2.0, 1.0],
    [-10.2, -3.0, 1.8, 1.0],
    [10.2, -3.0, 1.8, 1.0],
  ];
  planters.forEach(([px, pz, pw, pd], idx) => {
    addBox(pw, 0.62, pd, planterMat, px, 0.31, pz);
    addCollider(px - pw / 2, px + pw / 2, pz - pd / 2, pz + pd / 2);
    for (let i = 0; i < 4; i++) {
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34 + rand() * 0.18, 1), i % 2 ? shrubMat : shrubMat2);
      bush.position.set(px + (rand() - 0.5) * (pw * 0.6), 0.72 + rand() * 0.22, pz + (rand() - 0.5) * (pd * 0.4));
      bush.scale.y = 0.8;
      group.add(bush);
    }
    if (idx < 2) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.5, 8), std(0x4a3528, 0.9));
      trunk.position.set(px, 1.3, pz);
      group.add(trunk);
      for (let i = 0; i < 3; i++) {
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62 - i * 0.1, 1), i % 2 ? shrubMat : shrubMat2);
        crown.position.set(px + (i - 1) * 0.3, 2.2 + i * 0.24, pz + (i % 2 ? 0.16 : -0.14));
        group.add(crown);
      }
    }
  });

  /* ---------------- furniture (from save) ---------------- */
  const furnitureGroup = new THREE.Group();
  furnitureGroup.name = "loft-furniture";
  group.add(furnitureGroup);
  let placed = normalizeFurniture(opts.furniture ?? []);
  const renderFurniture = () => {
    while (furnitureGroup.children.length) {
      const child = furnitureGroup.children.pop() as THREE.Object3D;
      child.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry?.dispose();
          const mat = mesh.material as THREE.Material | THREE.Material[];
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat?.dispose();
        }
      });
    }
    for (const item of placed) {
      const slot = FURNITURE_SLOTS[item.slot];
      if (!slot) continue;
      const piece = buildFurniture(item.itemId);
      piece.position.set(slot.x, 0.08, slot.z);
      piece.rotation.y = item.rot * (Math.PI / 2);
      furnitureGroup.add(piece);
    }
    // small accent light for the placed furniture area
  };
  renderFurniture();

  /* ---------------- collectibles: rooftop stars ---------------- */
  const shardMat = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffc857, emissiveIntensity: 2.1, roughness: 0.25, metalness: 0.2 });
  const shardGeo = new THREE.OctahedronGeometry(0.34, 0);
  const markerMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffd27a, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });
  const starSpots: [number, number, number][] = [
    [-7.6, 4.0, 1.25],
    [7.8, 9.0, 1.25],
    [-8.4, 28.0, 1.25],
    [7.4, -19.8, 1.25],
    [-6.6, -34.4, 1.25],
    [0.0, 29.5, 1.35],
  ];
  starSpots.forEach(([x, z, y], i) => {
    const s: Shard = { id: i, x, y, z };
    shards.push(s);
    const mesh = new THREE.Mesh(shardGeo, shardMat);
    mesh.scale.set(0.95, 1.45, 0.95);
    mesh.position.set(x, y, z);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd27a, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.setScalar(2.3);
    mesh.add(halo);
    const marker = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), markerMat);
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(x, 0.14, z);
    group.add(marker);
    group.add(mesh);
    shardMeshes.push(mesh);
    const phase = i * 1.31;
    animated.push((t) => {
      mesh.rotation.y = t * 1.4 + phase;
      mesh.rotation.x = Math.sin(t * 0.9 + phase) * 0.3;
      mesh.position.y = y + Math.sin(t * 2 + phase) * 0.14;
      marker.rotation.z = t * 0.5;
    });
  });

  /* ---------------- places of interest ---------------- */
  pois.push(
    { id: "loft", title: "The Loft Lounge", subtitle: "ラウンジ · hang out, rest, unwind", kind: "loft", x: 0, z: -35.0, color: "#fbbf24", radius: 2.6 },
    { id: "decor", title: "Decor Studio", subtitle: "家具 · place and arrange furniture", kind: "decor", x: -8.2, z: -27.0, color: "#f472b6", radius: 2.7 },
    { id: "kitchen", title: "Loft Kitchen", subtitle: "キッチン · late-night snacks", kind: "kitchen", x: 7.9, z: -32.4, color: "#86efac", radius: 2.9 },
    { id: "gallery", title: "Wardrobe Corner", subtitle: "衣装 · change avatar", kind: "gallery", x: -8.2, z: -19.2, color: "#c4b5fd", radius: 2.6 },
    { id: "bar", title: "Poolside Bar", subtitle: "プールサイド · cold drinks", kind: "chill", x: 7.8, z: 21.3, color: "#7dd3fc", radius: 2.9 },
    { id: "telescope", title: "Skyline Telescope", subtitle: "展望台 · photo and cinematic camera", kind: "viewpoint", x: 0, z: 35.4, color: "#fde68a", radius: 2.9 },
    { id: "atelier-enter", title: "Wardrobe Atelier", subtitle: "Step inside the dressing studio", kind: "enter", interior: "loft-atelier", x: -5.6, z: -17.6, color: "#c4b5fd", radius: 1.7 },
    { id: "lobby-enter", title: "Sky Lobby", subtitle: "Step inside the penthouse lobby", kind: "enter", interior: "loft-lobby", x: 5.6, z: 2.4, color: "#7dd3fc", radius: 1.8 },
  );

  /* ---------------- drifting fireflies / lantern glow ---------------- */
  const FLY_MAX = 240;
  const flyGeo = new THREE.BufferGeometry();
  const flyPos = new Float32Array(FLY_MAX * 3);
  const flyData: { x: number; y: number; z: number; phase: number; speed: number }[] = [];
  for (let i = 0; i < FLY_MAX; i++) {
    flyData.push({
      x: (rand() - 0.5) * 24,
      y: 0.5 + rand() * 5,
      z: -38 + rand() * 78,
      phase: rand() * 6.28,
      speed: 0.2 + rand() * 0.5,
    });
  }
  flyGeo.setAttribute("position", new THREE.BufferAttribute(flyPos, 3));
  const flyMat = new THREE.PointsMaterial({ color: 0xffe3a0, size: 0.2, map: glowTex, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
  const flies = new THREE.Points(flyGeo, flyMat);
  flies.frustumCulled = false;
  group.add(flies);
  let flyCount = 150;
  flyGeo.setDrawRange(0, flyCount);
  animated.push((t) => {
    for (let i = 0; i < flyCount; i++) {
      const f = flyData[i];
      flyPos[i * 3] = f.x + Math.sin(t * f.speed + f.phase) * 1.1;
      flyPos[i * 3 + 1] = f.y + Math.sin(t * f.speed * 1.7 + f.phase) * 0.36;
      flyPos[i * 3 + 2] = f.z + Math.cos(t * f.speed * 0.8 + f.phase) * 1.1;
    }
    (flyGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    flyMat.opacity = 0.7 + Math.sin(t * 1.8) * 0.14;
  });

  /* ---------------- handle ---------------- */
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
    setWeatherCount(count) {
      flyCount = Math.max(0, Math.min(FLY_MAX, Math.floor(count * 0.06)));
      flyGeo.setDrawRange(0, flyCount);
      flies.visible = flyCount > 0;
    },
    setFurniture(items: FurniturePlacement[]) {
      placed = normalizeFurniture(items);
      renderFurniture();
    },
    update(t, dt, cameraPos) {
      lastCam.copy(cameraPos);
      sky.position.set(cameraPos.x, 0, cameraPos.z);
      moonDisc.position.set(cameraPos.x - 82, 108, cameraPos.z - 190);
      moonDisc.lookAt(cameraPos.x, 0, cameraPos.z);
      moonHalo.position.copy(moonDisc.position);
      stars.position.set(cameraPos.x, 0, cameraPos.z);
      for (const fn of animated) fn(t, dt);
    },
    dispose() {
      scene.remove(group);
      group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh || (obj as THREE.Points).isPoints || (obj as THREE.Sprite).isSprite || (obj as THREE.Line).isLine) {
          mesh.geometry?.dispose();
          const mat = mesh.material as THREE.Material | THREE.Material[];
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat?.dispose();
        }
      });
      glowTex.dispose();
      skyMat.map?.dispose();
      skyMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      downGeo.dispose();
      waterTex.dispose();
      flyGeo.dispose();
      flyMat.dispose();
      facades.forEach((tex) => tex.dispose());
      towerMats.forEach((mat) => mat.dispose());
      scene.remove(hemi, moon, moon.target);
    },
  };
  return handle;
}
