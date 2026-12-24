import * as THREE from "three";
import { drawPhotoTiled, photoImage, type PbrName } from "@/lib/pbr-textures";

/* ------------------------------------------------------------------ */
/* small canvas helpers                                                */
/* ------------------------------------------------------------------ */

export function canvas2d(w: number, h: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  return { c, ctx };
}

function tex(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const JP_FONT = `"Yu Gothic UI", "Yu Gothic", "Meiryo", "MS Gothic", "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif`;
const LATIN_FONT = `"Arial Black", "Arial Bold", Impact, "Segoe UI", sans-serif`;

/* ------------------------------------------------------------------ */
/* facade (building wall) textures                                     */
/* ------------------------------------------------------------------ */

export type FacadeStyle = "tower" | "office" | "hotel" | "industrial";

const FACADE_BASE: Record<FacadeStyle, [string, string]> = {
  tower: ["#10122a", "#070815"],
  office: ["#141225", "#090714"],
  hotel: ["#1a1224", "#0a0714"],
  industrial: ["#101720", "#070a10"],
};

const WINDOW_PALETTE = [
  [255, 214, 150],
  [255, 190, 110],
  [150, 225, 255],
  [200, 170, 255],
  [255, 150, 220],
  [220, 240, 255],
];

export function facadeTexture(style: FacadeStyle, seed: number, size: { cw?: number; ch?: number } = {}): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const cw = size.cw ?? 6;
  const ch = size.ch ?? 14;
  const { c, ctx } = canvas2d(W, H);
  let rand = rng(seed);
  const [top, bottom] = FACADE_BASE[style];
  const paint = (photo: HTMLImageElement | null) => {
    rand = rng(seed);
    ctx.clearRect(0, 0, W, H);
    if (photo) {
      // Real CC0 wall photo (steel panels / plaster / brick / concrete) as the building surface.
      drawPhotoTiled(ctx, photo, W, H, 128, 128);
      const grade = ctx.createLinearGradient(0, 0, 0, H);
      grade.addColorStop(0, "rgba(8, 10, 24, 0.5)");
      grade.addColorStop(1, "rgba(4, 5, 14, 0.68)");
      ctx.fillStyle = grade;
      ctx.fillRect(0, 0, W, H);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, top);
      g.addColorStop(1, bottom);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

  // subtle vertical panel seams and grime
  ctx.globalAlpha = 0.16;
  for (let i = 0; i < 46; i++) {
    const x = rand() * W;
    ctx.fillStyle = rand() > 0.5 ? "#000" : "#9aa7ff";
    ctx.fillRect(x, 0, 1 + rand() * 2, H);
  }
  ctx.globalAlpha = 1;

  const mx = 14;
  const my = 16;
  const gap = style === "tower" ? 5 : 7;
  const cellW = (W - mx * 2 - gap * (cw - 1)) / cw;
  const cellH = (H - my * 2 - gap * (ch - 1)) / ch;
  const litRatio = style === "industrial" ? 0.36 : style === "hotel" ? 0.5 : 0.46;

  for (let row = 0; row < ch; row++) {
    // floor slab band
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.fillRect(0, my + row * (cellH + gap) - gap * 0.55, W, 2);
    for (let col = 0; col < cw; col++) {
      const x = mx + col * (cellW + gap);
      const y = my + row * (cellH + gap);
      const w = cellW;
      const h = cellH;
      const lit = rand() < litRatio;
      // recessed frame
      ctx.fillStyle = "rgba(3,4,10,0.9)";
      ctx.fillRect(x - 1.5, y - 1.5, w + 3, h + 3);
      if (lit) {
        const colPick = WINDOW_PALETTE[Math.floor(rand() * WINDOW_PALETTE.length)];
        const dim = 0.55 + rand() * 0.45;
        const wg = ctx.createLinearGradient(x, y, x, y + h);
        wg.addColorStop(0, `rgba(${colPick[0]},${colPick[1]},${colPick[2]},${0.95 * dim})`);
        wg.addColorStop(1, `rgba(${Math.round(colPick[0] * 0.62)},${Math.round(colPick[1] * 0.62)},${Math.round(colPick[2] * 0.7)},${0.72 * dim})`);
        ctx.fillStyle = wg;
        ctx.fillRect(x, y, w, h);
        // blinds / furniture silhouettes
        if (rand() > 0.55) {
          ctx.fillStyle = "rgba(10,8,18,0.42)";
          const blind = h * (0.2 + rand() * 0.5);
          ctx.fillRect(x, y, w, blind);
          ctx.fillStyle = "rgba(255,255,255,0.08)";
          for (let b = 0; b < blind; b += 4) ctx.fillRect(x, y + b, w, 1);
        }
        if (rand() > 0.68) {
          ctx.fillStyle = "rgba(8,7,16,0.6)";
          const fw = w * (0.18 + rand() * 0.2);
          ctx.fillRect(x + rand() * (w - fw), y + h * 0.45, fw, h * 0.55);
        }
        // mullion
        ctx.fillStyle = "rgba(8,8,16,0.65)";
        ctx.fillRect(x + w * 0.5 - 1, y, 2, h);
      } else {
        const wg = ctx.createLinearGradient(x, y, x + w, y + h);
        wg.addColorStop(0, "rgba(28,32,64,0.95)");
        wg.addColorStop(0.5, "rgba(10,12,28,0.95)");
        wg.addColorStop(1, "rgba(36,24,64,0.85)");
        ctx.fillStyle = wg;
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = "rgba(120,130,200,0.18)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 2, y + h - 3);
        ctx.lineTo(x + w - 2, y + 3);
        ctx.stroke();
        ctx.fillStyle = "rgba(8,8,16,0.65)";
        ctx.fillRect(x + w * 0.5 - 1, y, 2, h);
      }
    }
  }

  // roof parapet and bottom shadow
  ctx.fillStyle = "rgba(3,3,8,0.85)";
  ctx.fillRect(0, 0, W, 9);
  ctx.fillRect(0, H - 12, W, 12);
  ctx.fillStyle = "rgba(160,170,255,0.14)";
  ctx.fillRect(0, 9, W, 2);
  };
  paint(null);
  const out = tex(c);
  const wall: PbrName = style === "tower" ? "metal" : style === "hotel" ? "brick" : style === "industrial" ? "concrete" : "plaster";
  photoImage(wall, (img) => {
    paint(img);
    out.needsUpdate = true;
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* storefront textures (ground floor)                                  */
/* ------------------------------------------------------------------ */

export type ShopStyle = "ramen" | "arcade" | "konbini" | "cafe";

export function shopfrontTexture(style: ShopStyle, seed: number): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const { c, ctx } = canvas2d(W, H);
  const rand = rng(seed);
  const themes: Record<ShopStyle, { a: string; b: string; glow: string; ink: string; label: string }> = {
    ramen: { a: "#ff9a3c", b: "#c2410c", glow: "#ffe1a8", ink: "#3b1206", label: "深夜ラーメン" },
    arcade: { a: "#22d3ee", b: "#a21caf", glow: "#c4b5fd", ink: "#0a0420", label: "NEON ARCADE" },
    konbini: { a: "#c7f9ff", b: "#0ea5e9", glow: "#f0fdff", ink: "#07202b", label: "24H MART" },
    cafe: { a: "#ffd27a", b: "#7c2d12", glow: "#fff0cf", ink: "#2a1508", label: "CAFE NOIR" },
  };
  const t = themes[style];
  // interior wall
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, t.glow);
  g.addColorStop(0.55, t.a);
  g.addColorStop(1, t.b);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // interior silhouettes: shelves, counter, people
  if (style === "ramen") {
    ctx.fillStyle = "rgba(60,20,8,0.72)";
    ctx.fillRect(0, H * 0.62, W, H * 0.38);
    ctx.fillStyle = "rgba(40,12,4,0.8)";
    for (let i = 0; i < 5; i++) ctx.fillRect(36 + i * 98, H * 0.7, 60, 46);
    // noren curtains
    ctx.fillStyle = "rgba(127,29,29,0.92)";
    for (let i = 0; i < 6; i++) ctx.fillRect(10 + i * 84, 12, 74, 54);
    ctx.fillStyle = "#fde68a";
    ctx.font = `700 26px ${JP_FONT}`;
    ctx.textAlign = "center";
    ["ら", "ー", "め", "ん", "夜", "食"].forEach((ch, i) => ctx.fillText(ch, 47 + i * 84, 48));
    // lanterns
    for (let i = 0; i < 4; i++) {
      const lx = 70 + i * 124;
      const rg = ctx.createRadialGradient(lx, 96, 2, lx, 96, 26);
      rg.addColorStop(0, "rgba(255,236,170,0.95)");
      rg.addColorStop(1, "rgba(255,120,40,0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(lx, 96, 26, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === "arcade") {
    ctx.fillStyle = "rgba(8,4,24,0.72)";
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 9; i++) {
      const x = 18 + i * 55;
      const h = 70 + rand() * 70;
      const hue = rand() > 0.5 ? "#22d3ee" : rand() > 0.5 ? "#e879f9" : "#a78bfa";
      ctx.fillStyle = hue;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x, H * 0.56 - h * 0.35, 42, 52);
      ctx.globalAlpha = 0.28;
      ctx.fillRect(x, H * 0.62, 42, 70);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = "#fdf4ff";
    ctx.font = `900 52px ${LATIN_FONT}`;
    ctx.textAlign = "center";
    ctx.shadowColor = "#e879f9";
    ctx.shadowBlur = 22;
    ctx.fillText("ARCADE", W / 2, 74);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#a5f3fc";
    ctx.font = `700 22px ${JP_FONT}`;
    ctx.fillText("ゲームセンター", W / 2, 108);
  } else if (style === "konbini") {
    // Soft lit interior: keep the base gradient so the shop reads as a room, not a white wall.
    ctx.fillStyle = "rgba(210,244,255,0.22)";
    ctx.fillRect(0, 0, W, H);
    const kg = ctx.createLinearGradient(0, 0, 0, H);
    kg.addColorStop(0, "rgba(10,40,60,0.1)");
    kg.addColorStop(1, "rgba(6,30,52,0.62)");
    ctx.fillStyle = kg;
    ctx.fillRect(0, 0, W, H);
    for (let row = 0; row < 4; row++) {
      ctx.fillStyle = "rgba(14,116,144,0.25)";
      ctx.fillRect(20, 70 + row * 42, W - 40, 4);
      for (let i = 0; i < 26; i++) {
        const cols = ["#f87171", "#fbbf24", "#34d399", "#60a5fa", "#f472b6", "#a78bfa"];
        ctx.fillStyle = cols[Math.floor(rand() * cols.length)];
        ctx.globalAlpha = 0.88;
        ctx.fillRect(24 + i * 18, 38 + row * 42, 11, 30);
        ctx.globalAlpha = 1;
      }
    }
    ctx.fillStyle = "#083344";
    ctx.fillRect(0, 0, W, 32);
    ctx.fillStyle = "#ecfeff";
    ctx.font = `900 22px ${LATIN_FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("MIRAVEIL 24H MART", W / 2, 23);
  } else {
    ctx.fillStyle = "rgba(30,14,8,0.78)";
    ctx.fillRect(0, H * 0.58, W, H * 0.42);
    // hanging plant lights
    for (let i = 0; i < 7; i++) {
      const lx = 44 + i * 70;
      const lg = ctx.createRadialGradient(lx, 58 + (i % 2) * 16, 2, lx, 58 + (i % 2) * 16, 30);
      lg.addColorStop(0, "rgba(255,240,200,1)");
      lg.addColorStop(1, "rgba(255,180,80,0)");
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lx, 58 + (i % 2) * 16, 30, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#fde68a";
    ctx.font = `700 34px ${LATIN_FONT}`;
    ctx.textAlign = "center";
    ctx.shadowColor = "#ffb347";
    ctx.shadowBlur = 16;
    ctx.fillText("CAFE NOIR", W / 2, 112);
    ctx.shadowBlur = 0;
  }

  // glass mullions + frame
  ctx.fillStyle = "rgba(4,4,10,0.85)";
  ctx.fillRect(0, 0, 12, H);
  ctx.fillRect(W - 12, 0, 12, H);
  for (let x = 0; x <= W; x += 102) ctx.fillRect(x - 3, 0, 6, H);
  ctx.fillRect(0, H - 10, W, 10);
  return tex(c);
}

/* ------------------------------------------------------------------ */
/* neon signs                                                          */
/* ------------------------------------------------------------------ */

const NEON_COLOURS: Record<string, [string, string]> = {
  pink: ["#ff4fd8", "#ffe3fb"],
  cyan: ["#2ee6ff", "#e0fdff"],
  violet: ["#a78bfa", "#f1ebff"],
  amber: ["#ffb347", "#fff1d6"],
  red: ["#ff4d5e", "#ffe1e4"],
  green: ["#4ade80", "#e3ffe9"],
};

export function neonSignTexture(
  text: string,
  colour: keyof typeof NEON_COLOURS = "pink",
  opts: { vertical?: boolean; sub?: string; w?: number; h?: number; seed?: number } = {},
): THREE.CanvasTexture {
  const vertical = Boolean(opts.vertical);
  const W = opts.w ?? (vertical ? 128 : 512);
  const H = opts.h ?? (vertical ? 512 : 144);
  const { c, ctx } = canvas2d(W, H);
  const [main, core] = NEON_COLOURS[colour] ?? NEON_COLOURS.pink;
  // backing panel
  ctx.fillStyle = "rgba(5,4,14,0.94)";
  ctx.fillRect(0, 0, W, H);
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "rgba(20,14,42,0.95)");
  bg.addColorStop(1, "rgba(6,5,16,0.95)");
  ctx.fillStyle = bg;
  ctx.fillRect(4, 4, W - 8, H - 8);

  // border tube
  ctx.strokeStyle = main;
  ctx.lineWidth = 5;
  ctx.shadowColor = main;
  ctx.shadowBlur = 18;
  ctx.strokeRect(9, 9, W - 18, H - 18);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = core;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(9, 9, W - 18, H - 18);

  const drawGlowText = (value: string, x: number, y: number, size: number, font: string) => {
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = main;
    ctx.shadowBlur = 26;
    ctx.fillStyle = main;
    ctx.fillText(value, x, y);
    ctx.shadowBlur = 10;
    ctx.fillText(value, x, y);
    ctx.shadowBlur = 0;
    ctx.fillStyle = core;
    ctx.fillText(value, x, y);
  };

  const chars = Array.from(text);
  const isCjk = /[\u3000-\u9fff\uff00-\uffef]/.test(text);
  if (vertical) {
    const step = (H - 60) / Math.max(1, chars.length);
    const size = Math.min(88, step * 0.82);
    const font = `900 ${Math.round(size)}px ${isCjk ? JP_FONT : LATIN_FONT}`;
    chars.forEach((ch, i) => drawGlowText(ch, W / 2, 38 + step * (i + 0.5), size, font));
  } else {
    const size = Math.min(opts.sub ? 64 : 82, (W - 56) / Math.max(1, chars.length * (isCjk ? 1.02 : 0.64)));
    const font = `900 ${Math.round(size)}px ${isCjk ? JP_FONT : LATIN_FONT}`;
    drawGlowText(text, W / 2, opts.sub ? H * 0.42 : H * 0.52, size, font);
    if (opts.sub) {
      ctx.font = `700 ${Math.round(H * 0.17)}px ${LATIN_FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = main;
      ctx.shadowBlur = 10;
      ctx.fillStyle = core;
      ctx.fillText(opts.sub, W / 2, H * 0.76);
      ctx.shadowBlur = 0;
    }
  }
  const t = tex(c);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/* ------------------------------------------------------------------ */
/* billboard + animated screen                                         */
/* ------------------------------------------------------------------ */

export function billboardTexture(variant: number): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const { c, ctx } = canvas2d(W, H);
  if (variant % 3 === 0) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#3b0764");
    g.addColorStop(0.5, "#1e1b4b");
    g.addColorStop(1, "#0e7490");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // rising sun bands
    ctx.fillStyle = "rgba(255,79,216,0.55)";
    for (let i = 0; i < 7; i++) ctx.fillRect(60, 300 + i * 24, 380 - i * 34, 9);
    ctx.strokeStyle = "rgba(46,230,255,0.8)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(250, 300, 150, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 128px ${LATIN_FONT}`;
    ctx.textAlign = "left";
    ctx.shadowColor = "#22d3ee";
    ctx.shadowBlur = 28;
    ctx.fillText("MIRAVEIL", 490, 220);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#f0abfc";
    ctx.font = `900 76px ${LATIN_FONT}`;
    ctx.fillText("WORLDS", 494, 312);
    ctx.fillStyle = "#a5f3fc";
    ctx.font = `700 34px ${LATIN_FONT}`;
    ctx.fillText("NEON DOWNTOWN · OPEN ALL NIGHT", 496, 380);
  } else if (variant % 3 === 1) {
    ctx.fillStyle = "#07030f";
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 18; i++) {
      const x = 40 + i * 56;
      const h = 80 + ((i * 73) % 280);
      const g = ctx.createLinearGradient(0, H, 0, H - h);
      g.addColorStop(0, "#22d3ee");
      g.addColorStop(1, "#e879f9");
      ctx.fillStyle = g;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x, H - h, 34, h);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 110px ${LATIN_FONT}`;
    ctx.textAlign = "center";
    ctx.shadowColor = "#e879f9";
    ctx.shadowBlur = 30;
    ctx.fillText("NIGHT SIGNAL", W / 2, 150);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#fbcfe8";
    ctx.font = `700 42px ${JP_FONT}`;
    ctx.fillText("夜の街へようこそ", W / 2, 226);
  } else {
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, "#f97316");
    g.addColorStop(0.5, "#ec4899");
    g.addColorStop(1, "#8b5cf6");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(6,4,16,0.86)";
    ctx.fillRect(26, 26, W - 52, H - 52);
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 5;
    ctx.strokeRect(26, 26, W - 52, H - 52);
    // ramen bowl icon
    ctx.strokeStyle = "#fde68a";
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(200, 290, 110, 0, Math.PI);
    ctx.stroke();
    ctx.strokeStyle = "#fb923c";
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(150 + i * 46, 270);
      ctx.quadraticCurveTo(165 + i * 46, 230, 148 + i * 46, 190);
      ctx.stroke();
    }
    ctx.fillStyle = "#fff7ed";
    ctx.font = `900 112px ${LATIN_FONT}`;
    ctx.textAlign = "left";
    ctx.fillText("RAMEN", 360, 250);
    ctx.fillStyle = "#fde68a";
    ctx.font = `700 58px ${LATIN_FONT}`;
    ctx.fillText("OPEN UNTIL 5AM", 364, 330);
    ctx.fillStyle = "#fdba74";
    ctx.font = `700 46px ${JP_FONT}`;
    ctx.fillText("深夜ラーメン", 364, 406);
  }
  // subtle scanlines + vignette
  ctx.fillStyle = "rgba(0,0,0,0.12)";
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1.5);
  const t = tex(c);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Animated big screen: redraws a small canvas ~6 times per second. */
export function makeAnimatedScreen() {
  const W = 512;
  const H = 256;
  const { c, ctx } = canvas2d(W, H);
  const texture = tex(c);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  const draw = (t: number) => {
    const cycle = (t * 0.08) % 3;
    ctx.fillStyle = "#05020e";
    ctx.fillRect(0, 0, W, H);
    if (cycle < 1) {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#1e1b4b");
      g.addColorStop(1, "#0e7490");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#22d3ee";
      for (let i = 0; i < 12; i++) {
        const h = 20 + ((i * 51 + Math.floor(t * 3) * 13) % 130);
        ctx.fillRect(30 + i * 38, H - h - 20, 22, h);
      }
      ctx.fillStyle = "#fff";
      ctx.font = `900 62px ${LATIN_FONT}`;
      ctx.textAlign = "left";
      ctx.fillText("LIVE", 300, 90);
      ctx.fillStyle = "#f0abfc";
      ctx.font = `900 46px ${LATIN_FONT}`;
      ctx.fillText("NEON FM 98.7", 300, 150);
      ctx.fillStyle = "#a5f3fc";
      ctx.font = `700 24px ${LATIN_FONT}`;
      ctx.fillText("NOW PLAYING · NIGHT DRIVE", 300, 196);
    } else if (cycle < 2) {
      ctx.fillStyle = "#2a0a34";
      ctx.fillRect(0, 0, W, H);
      const cx = W / 2 + Math.sin(t * 0.6) * 140;
      const rg = ctx.createRadialGradient(cx, H / 2, 8, cx, H / 2, 150);
      rg.addColorStop(0, "rgba(255,120,220,0.95)");
      rg.addColorStop(1, "rgba(255,120,220,0)");
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#fff";
      ctx.font = `900 74px ${LATIN_FONT}`;
      ctx.textAlign = "center";
      ctx.fillText("MIRAVEIL", W / 2, 116);
      ctx.fillStyle = "#fbcfe8";
      ctx.font = `700 34px ${LATIN_FONT}`;
      ctx.fillText("YOUR WORLD AFTER DARK", W / 2, 170);
      ctx.fillStyle = "#fde68a";
      ctx.font = `700 26px ${JP_FONT}`;
      ctx.fillText("ミラヴェイルへようこそ", W / 2, 220);
    } else {
      ctx.fillStyle = "#06121f";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#67e8f9";
      ctx.font = `700 26px ${LATIN_FONT}`;
      ctx.fillText("WEATHER · NEON DOWNTOWN", 24, 40);
      ctx.fillStyle = "#e0f2fe";
      ctx.font = `900 84px ${LATIN_FONT}`;
      ctx.fillText("18°", 24, 140);
      ctx.fillStyle = "#93c5fd";
      ctx.font = `700 34px ${LATIN_FONT}`;
      ctx.fillText("LIGHT RAIN · WET STREETS", 24, 196);
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 3;
      for (let i = 0; i < 22; i++) {
        const x = 300 + ((i * 37 + t * 60) % 190);
        const y = 30 + ((i * 53 + t * 150) % 190);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 5, y + 20);
        ctx.stroke();
      }
    }
    ctx.fillStyle = "rgba(0,0,0,0.14)";
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1.2);
    texture.needsUpdate = true;
  };
  draw(0);
  return { texture, draw };
}

/* ------------------------------------------------------------------ */
/* road + pavement                                                     */
/* ------------------------------------------------------------------ */

export function roadTextures(): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const W = 512;
  const H = 2048;
  const { c, ctx } = canvas2d(W, H);
  const { c: rc, ctx: rctx } = canvas2d(W, H);
  let rand = rng(4242);
  const paint = (photo: HTMLImageElement | null) => {
    rand = rng(4242);
    ctx.clearRect(0, 0, W, H);
    rctx.clearRect(0, 0, W, H);
    if (photo) {
      // Real CC0 asphalt photo tiled four times down the street, graded for the night city.
      drawPhotoTiled(ctx, photo, W, H, 512, 512);
      const grade = ctx.createLinearGradient(0, 0, W, 0);
      grade.addColorStop(0, "rgba(6, 8, 18, 0.34)");
      grade.addColorStop(0.5, "rgba(8, 10, 22, 0.22)");
      grade.addColorStop(1, "rgba(6, 8, 18, 0.34)");
      ctx.fillStyle = grade;
      ctx.fillRect(0, 0, W, H);
      rctx.fillStyle = "rgb(96,96,96)";
      rctx.fillRect(0, 0, W, H);
    } else {
      const g = ctx.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, "#0b0d18");
      g.addColorStop(0.5, "#10131f");
      g.addColorStop(1, "#0b0d18");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      rctx.fillStyle = "rgb(70,70,70)";
      rctx.fillRect(0, 0, W, H);
    }
  for (let i = 0; i < 9000; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const s = 1 + rand() * 2;
    ctx.fillStyle = rand() > 0.5 ? "rgba(120,140,200,0.07)" : "rgba(0,0,0,0.22)";
    ctx.fillRect(x, y, s, s);
    rctx.fillStyle = rand() > 0.5 ? "rgba(20,20,20,0.35)" : "rgba(150,150,150,0.25)";
    rctx.fillRect(x, y, s * 3, s * 3);
  }
  // glossy puddles
  for (let i = 0; i < 26; i++) {
    const x = 40 + rand() * (W - 80);
    const y = rand() * H;
    const rx = 26 + rand() * 60;
    const ry = 60 + rand() * 160;
    const pg = ctx.createRadialGradient(x, y, 4, x, y, rx);
    pg.addColorStop(0, "rgba(120,90,220,0.22)");
    pg.addColorStop(0.6, "rgba(30,60,140,0.12)");
    pg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = pg;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.translate(-x, -y);
    ctx.beginPath();
    ctx.arc(x, y, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const rp = rctx.createRadialGradient(x, y, 2, x, y, rx * 0.8);
    rp.addColorStop(0, "rgba(8,8,8,0.95)");
    rp.addColorStop(1, "rgba(70,70,70,0)");
    rctx.fillStyle = rp;
    rctx.beginPath();
    rctx.ellipse(x, y, rx * 0.8, ry * 0.8, 0, 0, Math.PI * 2);
    rctx.fill();
  }
  // edge lines
  ctx.fillStyle = "rgba(220,225,245,0.55)";
  ctx.fillRect(18, 0, 8, H);
  ctx.fillRect(W - 26, 0, 8, H);
  // centre lane dashes: cool off-white road paint
  for (let y = 0; y < H; y += 110) {
    ctx.fillStyle = "rgba(226,231,248,0.72)";
    ctx.fillRect(W / 2 - 3, y, 6, 46);
  }
  // lane arrows / wear
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  for (let i = 0; i < 800; i++) ctx.fillRect(rand() * W, rand() * H, 2 + rand() * 14, 1 + rand() * 2);
  };
  paint(null);
  const map = tex(c);
  map.wrapT = THREE.RepeatWrapping;
  const roughnessMap = tex(rc, false);
  roughnessMap.wrapT = THREE.RepeatWrapping;
  photoImage("asphalt", (img) => {
    paint(img);
    map.needsUpdate = true;
    roughnessMap.needsUpdate = true;
  });
  return { map, roughnessMap };
}

export function pavementTexture(): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const S = 512;
  const { c, ctx } = canvas2d(S, S);
  const { c: rc, ctx: rctx } = canvas2d(S, S);
  let rand = rng(9191);
  const tile = 64;
  const paint = (photo: HTMLImageElement | null) => {
    rand = rng(9191);
    ctx.clearRect(0, 0, S, S);
    rctx.clearRect(0, 0, S, S);
    if (photo) {
      // Real CC0 concrete floor tiles, night-graded like the rest of the street.
      drawPhotoTiled(ctx, photo, S, S, 256, 256);
      const grade = ctx.createLinearGradient(0, 0, 0, S);
      grade.addColorStop(0, "rgba(8, 10, 22, 0.42)");
      grade.addColorStop(1, "rgba(6, 8, 18, 0.56)");
      ctx.fillStyle = grade;
      ctx.fillRect(0, 0, S, S);
      rctx.fillStyle = "rgb(104,104,104)";
      rctx.fillRect(0, 0, S, S);
    } else {
      ctx.fillStyle = "#101320";
      ctx.fillRect(0, 0, S, S);
      rctx.fillStyle = "rgb(96,96,96)";
      rctx.fillRect(0, 0, S, S);
    }
    for (let gy = 0; gy < S; gy += tile) {
      for (let gx = 0; gx < S; gx += tile) {
        const wet = rand() > 0.62;
        if (!photo) {
          const shade = 18 + Math.floor(rand() * 14);
          ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 16})`;
          ctx.fillRect(gx + 2, gy + 2, tile - 4, tile - 4);
        }
        ctx.fillStyle = "rgba(150,165,255,0.05)";
        ctx.fillRect(gx + 2, gy + 2, tile - 4, 2);
        rctx.fillStyle = wet ? "rgb(34,34,34)" : `rgb(${90 + Math.floor(rand() * 60)},${90 + Math.floor(rand() * 60)},${90 + Math.floor(rand() * 60)})`;
        rctx.globalAlpha = photo ? 0.55 : 1;
        rctx.fillRect(gx + 3, gy + 3, tile - 6, tile - 6);
        rctx.globalAlpha = 1;
        if (wet) {
          ctx.fillStyle = "rgba(120,150,255,0.08)";
          ctx.fillRect(gx + 8, gy + 8, tile - 16, tile - 16);
        }
      }
    }
    // joints
    ctx.strokeStyle = "rgba(3,4,10,0.85)";
    ctx.lineWidth = 3;
    for (let p = 0; p <= S; p += tile) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, S);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(S, p);
      ctx.stroke();
    }
  };
  paint(null);
  const map = tex(c);
  const roughnessMap = tex(rc, false);
  photoImage("concrete", (img) => {
    paint(img);
    map.needsUpdate = true;
    roughnessMap.needsUpdate = true;
  });
  return { map, roughnessMap };
}

/* ------------------------------------------------------------------ */
/* props: vending, train, glow, steam, rain                            */
/* ------------------------------------------------------------------ */

export function vendingTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const { c, ctx } = canvas2d(W, H);
  const rand = rng(77);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#dff6ff");
  g.addColorStop(1, "#9ad7ff");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, W, 56);
  ctx.fillStyle = "#67e8f9";
  ctx.font = `900 30px ${LATIN_FONT}`;
  ctx.textAlign = "center";
  ctx.fillText("DRINK · 24H", W / 2, 38);
  const cols = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#a855f7", "#ec4899", "#f8fafc", "#84cc16"];
  for (let row = 0; row < 5; row++) {
    ctx.fillStyle = "rgba(15,23,42,0.25)";
    ctx.fillRect(14, 80 + row * 78, W - 28, 4);
    for (let i = 0; i < 6; i++) {
      const x = 22 + i * 36;
      const y = 92 + row * 78;
      ctx.fillStyle = cols[Math.floor(rand() * cols.length)];
      ctx.fillRect(x, y, 22, 46);
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.fillRect(x + 4, y + 12, 14, 8);
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(x + 2, y + 48, 18, 12);
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(x + 4, y + 50, 6, 4);
    }
  }
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, H - 64, W, 64);
  ctx.fillStyle = "#38bdf8";
  ctx.fillRect(28, H - 46, W - 56, 12);
  return tex(c);
}

export function trainTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 256;
  const { c, ctx } = canvas2d(W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#e2e8f0");
  g.addColorStop(0.45, "#94a3b8");
  g.addColorStop(1, "#334155");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // coloured stripe
  ctx.fillStyle = "#22d3ee";
  ctx.fillRect(0, 172, W, 16);
  ctx.fillStyle = "#e879f9";
  ctx.fillRect(0, 192, W, 8);
  // windows + doors
  for (let i = 0; i < 6; i++) {
    const x = 26 + i * 166;
    ctx.fillStyle = "#0b1020";
    ctx.fillRect(x, 52, 132, 98);
    const wg = ctx.createLinearGradient(x, 52, x, 150);
    wg.addColorStop(0, "rgba(255,226,168,0.96)");
    wg.addColorStop(1, "rgba(255,170,90,0.78)");
    ctx.fillStyle = wg;
    ctx.fillRect(x + 6, 58, 120, 86);
    // silhouettes
    ctx.fillStyle = "rgba(20,14,30,0.72)";
    for (let p = 0; p < 3; p++) {
      if ((i + p) % 2 === 0) {
        const px = x + 18 + p * 38;
        ctx.beginPath();
        ctx.arc(px, 96, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(px - 14, 108, 28, 36);
      }
    }
    ctx.fillStyle = "rgba(8,8,18,0.8)";
    ctx.fillRect(x + 60, 52, 6, 98);
    // door
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(x + 140, 46, 20, 150);
  }
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillRect(0, H - 14, W, 14);
  return tex(c);
}

export function glowTexture(colour = "#ffffff"): THREE.CanvasTexture {
  const S = 256;
  const { c, ctx } = canvas2d(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
  g.addColorStop(0, colour);
  g.addColorStop(0.35, colour);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function softBlobTexture(): THREE.CanvasTexture {
  const S = 256;
  const { c, ctx } = canvas2d(S, S);
  const rand = rng(31);
  for (let i = 0; i < 40; i++) {
    const x = S / 2 + (rand() - 0.5) * 130;
    const y = S / 2 + (rand() - 0.5) * 130;
    const r = 26 + rand() * 46;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, "rgba(220,225,255,0.16)");
    g.addColorStop(1, "rgba(220,225,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ------------------------------------------------------------------ */
/* neon environment map for wet reflections                            */
/* ------------------------------------------------------------------ */

export function buildNeonEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const envScene = new THREE.Scene();
  const skyGeo = new THREE.SphereGeometry(40, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {},
    vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vPos;
      void main(){
        vec3 d = normalize(vPos);
        float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 top = vec3(0.02, 0.01, 0.07);
        vec3 mid = vec3(0.20, 0.07, 0.42);
        vec3 low = vec3(0.55, 0.10, 0.45);
        vec3 col = mix(mix(low, mid, smoothstep(0.30, 0.52, h)), top, smoothstep(0.52, 0.9, h));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));
  const panel = (color: string, x: number, y: number, z: number, w: number, h: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, y, 0);
    envScene.add(m);
  };
  panel("#ff3fd0", -14, 5, 4, 10, 6);
  panel("#22d3ee", 14, 6, 2, 12, 5);
  panel("#a78bfa", 0, 9, -14, 16, 5);
  panel("#ffb347", -10, 3, 12, 7, 4);
  panel("#ff4d6d", 10, 4, 12, 6, 4);
  panel("#e0e7ff", 0, 16, 0, 10, 3);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(envScene, 0.05).texture;
  pmrem.dispose();
  envScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
  });
  return env;
}
