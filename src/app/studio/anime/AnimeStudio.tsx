"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clapperboard,
  Clock,
  Download,
  FileText,
  Film,
  Loader2,
  LockKeyhole,
  Music2,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Save,
  Shuffle,
  Sparkles,
  Undo2,
  VolumeX,
  Wand2,
} from "lucide-react";
import { canShareVideo, isHandheld } from "@/animevault/downloadEpisode";

type Scene = {
  index: number;
  title: string;
  shot: string;
  narration: string;
  dialogue: { speaker: string; line: string } | null;
  imagePrompt: string;
  imageUrl: string;
  duration: number;
};

type Character = { name: string; role: string; look: string };
type FormatId = "wide" | "portrait";

type Project = {
  id: string;
  title: string;
  logline: string;
  idea: string;
  style: string;
  styleLabel: string;
  characters: Character[];
  scenes: Scene[];
  sceneSeconds: number;
  artMode?: "ai" | "illustrated";
  format?: FormatId;
  track?: string;
  createdAt: string;
};

type Quota = { projects: Project[]; usedToday: number; limit: number; remaining: number };

const STYLES = [
  { id: "shonen", label: "Shonen action", hint: "Bold, bright, heroic" },
  { id: "shojo", label: "Shojo romance", hint: "Soft pastel, sparkling" },
  { id: "cyberpunk", label: "Cyberpunk", hint: "Neon rain, night city" },
  { id: "fantasy", label: "Dark fantasy", hint: "Magic, ruins, golden light" },
  { id: "slice", label: "Slice of life", hint: "Warm, cosy, gentle" },
  { id: "mecha", label: "Mecha sci-fi", hint: "Titans, hangars, steel" },
  { id: "thriller", label: "Supernatural thriller", hint: "Shadows, secrets, eerie light" },
  { id: "sports", label: "Sports spirit", hint: "Bright court, big comeback" },
] as const;

const EXAMPLES = [
  "A fox spirit opens a tiny ramen stall in a rainy neon city and feeds lost travellers.",
  "A shy schoolgirl discovers her drawings come alive at midnight on the rooftop.",
  "A rookie pilot and a broken mecha defend the last orbital garden from a storm.",
  "Two rival sword makers race across floating islands to forge a blade from starlight.",
  "A ghost writer answers letters from the dead on the last train home.",
  "A benchwarmer gets one final quarter to save the school team from relegation.",
  "A detective and a talking cat solve a midnight theft at an old clock tower.",
  "A baker follows a trail of lanterns through a festival that only appears once a year.",
];

const TRACKS: Record<string, string> = {
  shonen: "arcade-ghosts",
  shojo: "velvet-static",
  cyberpunk: "neon-rain",
  fantasy: "last-train-home",
  slice: "2am-skyline",
  mecha: "arcade-ghosts",
  thriller: "neon-rain",
  sports: "arcade-ghosts",
};

const TRACK_OPTIONS = [
  { id: "arcade-ghosts", label: "Arcade Ghosts" },
  { id: "velvet-static", label: "Velvet Static" },
  { id: "neon-rain", label: "Neon Rain" },
  { id: "last-train-home", label: "Last Train Home" },
  { id: "2am-skyline", label: "2AM Skyline" },
] as const;

const FORMATS = [
  { id: "wide", label: "Widescreen", hint: "16:9 · YouTube & TV" },
  { id: "portrait", label: "Vertical short", hint: "9:16 · Shorts & Reels" },
] as const;

const PACES = [
  { value: 4, label: "4s", hint: "Quick cuts" },
  { value: 6, label: "6s", hint: "Standard" },
  { value: 8, label: "8s", hint: "Cinematic" },
] as const;

const TITLE_SECONDS = 2.6;
const END_SECONDS = 2.4;
const WIDTH = 1280;
const HEIGHT = 720;

function formatOf(project: Project | null | undefined): FormatId {
  return project?.format === "portrait" ? "portrait" : "wide";
}

function dimsFor(format: FormatId): { w: number; h: number } {
  return format === "portrait" ? { w: 720, h: 1280 } : { w: WIDTH, h: HEIGHT };
}

function formatLabel(format: FormatId): string {
  return format === "portrait" ? "Vertical 9:16" : "Widescreen 16:9";
}

function trackOf(project: Project): string {
  if (project.track && TRACK_OPTIONS.some((item) => item.id === project.track)) return project.track;
  return TRACKS[project.style] || "neon-rain";
}

function trackLabel(id: string): string {
  return TRACK_OPTIONS.find((item) => item.id === id)?.label || "Original score";
}

function safeName(title: string): string {
  return title.replace(/[^\w\d -]+/g, "").trim().replace(/\s+/g, " ") || "anime";
}

const STUDIO_CSS = `
  .as-shell { padding-bottom: 48px; }
  .as-grid { display: grid; gap: 18px; align-items: start; }
  @media (min-width: 1180px) { .as-grid { grid-template-columns: 390px minmax(0, 1fr); } }
  .as-panel { border: 1px solid rgba(255,255,255,.09); border-radius: 24px; background: linear-gradient(158deg, rgba(23,24,38,.78), rgba(8,9,15,.74)); box-shadow: inset 0 1px 0 rgba(255,255,255,.045), 0 22px 60px rgba(0,0,0,.32); padding: clamp(16px, 2.2vw, 24px); }
  .as-label { display: block; margin-bottom: 7px; font-family: var(--font-display, Sora, sans-serif); font-size: .64rem; letter-spacing: .14em; text-transform: uppercase; color: #a9aac2; }
  .as-textarea { width: 100%; min-height: 132px; resize: vertical; padding: 13px 14px; border-radius: 16px; border: 1px solid rgba(255,255,255,.11); background: rgba(4,5,11,.62); color: #f1f1f8; font-size: .86rem; line-height: 1.55; outline: none; }
  .as-textarea:focus { border-color: color-mix(in srgb, var(--t-accent-2) 60%, transparent); box-shadow: 0 0 0 4px color-mix(in srgb, var(--t-accent) 16%, transparent); }
  .as-textarea-sm { min-height: 64px; padding: 9px 11px; border-radius: 11px; font-size: .74rem; }
  .as-input { width: 100%; padding: 9px 11px; border-radius: 11px; border: 1px solid rgba(255,255,255,.11); background: rgba(4,5,11,.62); color: #f1f1f8; font-size: .78rem; line-height: 1.45; outline: none; }
  .as-input:focus, .as-textarea-sm:focus { border-color: color-mix(in srgb, var(--t-accent-2) 60%, transparent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--t-accent) 16%, transparent); }
  .as-title-input { margin-top: 6px; font-family: var(--font-display, Sora, sans-serif); font-size: 1.1rem; font-weight: 600; }
  .as-logline-input { margin-top: 8px; min-height: 68px; font-size: .78rem; }
  .as-examples { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 9px; }
  .as-example { padding: 6px 10px; border-radius: 999px; border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.035); color: #b9bad0; font-size: .64rem; text-align: left; cursor: pointer; transition: border-color .15s ease, color .15s ease; }
  .as-example:hover { color: #fff; border-color: color-mix(in srgb, var(--t-accent-2) 50%, transparent); }
  .as-mini { display: inline-flex; align-items: center; gap: 4px; padding: 4px 9px; border-radius: 999px; border: 1px solid rgba(255,255,255,.12); background: rgba(255,255,255,.04); color: #c9c9dc; font-size: .62rem; cursor: pointer; transition: border-color .15s ease, color .15s ease; }
  .as-mini:hover { color: #fff; border-color: color-mix(in srgb, var(--t-accent-2) 50%, transparent); }
  .as-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
  .as-option { padding: 9px 10px; border-radius: 13px; border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.03); color: #d5d5e6; text-align: left; cursor: pointer; transition: border-color .15s ease, background .15s ease; }
  .as-option strong { display: block; font-size: .74rem; font-weight: 600; }
  .as-option span { display: block; margin-top: 2px; font-size: .6rem; color: #8d8fa8; }
  .as-option[data-on="true"] { border-color: color-mix(in srgb, var(--t-accent) 65%, transparent); background: color-mix(in srgb, var(--t-accent) 14%, transparent); color: #fff; }
  .as-option[data-on="true"] span { color: #c9c9e0; }
  .as-count-row { display: flex; flex-wrap: wrap; gap: 7px; }
  .as-count { min-width: 54px; padding: 8px 12px; border-radius: 999px; border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.03); color: #c9c9dc; font-size: .74rem; cursor: pointer; }
  .as-count[data-on="true"] { border-color: transparent; background: linear-gradient(120deg, var(--t-accent), var(--t-accent-2)); color: #06060c; font-weight: 650; }
  .as-select { width: 100%; height: 42px; padding: 0 12px; border-radius: 13px; border: 1px solid rgba(255,255,255,.11); background: rgba(4,5,11,.62); color: #f1f1f8; font-size: .8rem; outline: none; }
  .as-select:focus { border-color: color-mix(in srgb, var(--t-accent-2) 60%, transparent); box-shadow: 0 0 0 4px color-mix(in srgb, var(--t-accent) 16%, transparent); }
  .as-submit { display: inline-flex; align-items: center; justify-content: center; gap: 8px; width: 100%; height: 48px; margin-top: 16px; border-radius: 999px; border: 0; background: linear-gradient(120deg, var(--t-accent), var(--t-accent-2)); color: #06060c; font-family: var(--font-display, Sora, sans-serif); font-size: .84rem; font-weight: 650; cursor: pointer; box-shadow: 0 14px 34px color-mix(in srgb, var(--t-accent) 28%, transparent); }
  .as-submit:hover:not(:disabled) { filter: brightness(1.06); }
  .as-submit:disabled { opacity: .6; cursor: wait; }
  .as-error { display: flex; align-items: flex-start; gap: 8px; margin-top: 12px; padding: 10px 12px; border-radius: 13px; border: 1px solid rgba(248,113,113,.3); background: rgba(248,113,113,.09); color: #fca5a5; font-size: .74rem; line-height: 1.5; }
  .as-note { margin-top: 12px; font-size: .66rem; line-height: 1.6; color: #7f819b; }
  .as-save-note { font-size: .66rem; color: #6ee7b7; }
  .as-stage { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; min-height: 420px; text-align: center; padding: 28px; }
  .as-stage-ring { width: 54px; height: 54px; border-radius: 999px; border: 3px solid color-mix(in srgb, var(--t-accent) 22%, transparent); border-top-color: var(--t-accent-2); animation: swspin .9s linear infinite; }
  .as-stage-steps { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; margin-top: 4px; }
  .as-stage-step { display: inline-flex; align-items: center; gap: 5px; padding: 5px 10px; border-radius: 999px; border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.03); font-size: .64rem; color: #8d8fa8; }
  .as-stage-step[data-on="true"] { color: #fff; border-color: color-mix(in srgb, var(--t-accent-2) 50%, transparent); background: color-mix(in srgb, var(--t-accent) 12%, transparent); }
  .as-player { position: relative; overflow: hidden; border-radius: 20px; border: 1px solid rgba(255,255,255,.1); background: #000; aspect-ratio: 16 / 9; }
  .as-canvas { display: block; width: 100%; height: 100%; }
  .as-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; }
  .as-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 38px; padding: 0 14px; border-radius: 999px; border: 1px solid rgba(255,255,255,.12); background: rgba(255,255,255,.04); color: #e9e9f5; font-size: .72rem; font-weight: 600; cursor: pointer; transition: background .15s ease, border-color .15s ease; }
  .as-btn:hover:not(:disabled) { background: rgba(255,255,255,.09); border-color: rgba(255,255,255,.22); }
  .as-btn:disabled { opacity: .5; cursor: not-allowed; }
  .as-btn-primary { border-color: transparent; background: linear-gradient(120deg, var(--t-accent), var(--t-accent-2)); color: #06060c; box-shadow: 0 10px 26px color-mix(in srgb, var(--t-accent) 26%, transparent); }
  .as-btn-primary:hover:not(:disabled) { background: linear-gradient(120deg, var(--t-accent), var(--t-accent-2)); filter: brightness(1.06); }
  .as-btn-icon { width: 38px; padding: 0; }
  .as-seek { flex: 1 1 180px; height: 18px; accent-color: var(--t-accent-2); cursor: pointer; }
  .as-time { font-family: var(--font-display, Sora, monospace); font-size: .68rem; color: #b9bad0; min-width: 78px; text-align: center; }
  .as-export { margin-top: 10px; padding: 10px 12px; border-radius: 13px; border: 1px solid rgba(255,255,255,.08); background: rgba(255,255,255,.03); font-size: .7rem; line-height: 1.5; color: #b9bad0; }
  .as-export-bar { height: 5px; margin-top: 8px; border-radius: 999px; background: rgba(255,255,255,.09); overflow: hidden; }
  .as-export-bar i { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--t-accent), var(--t-accent-2)); transition: width .2s ease; }
  .as-edit-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; }
  .as-edit-hint { font-size: .64rem; line-height: 1.5; color: #8d8fa8; }
  .as-scenes { display: grid; gap: 10px; margin-top: 16px; }
  @media (min-width: 720px) { .as-scenes { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .as-scenes.as-portrait { grid-template-columns: repeat(auto-fill, minmax(140px, 190px)); }
  .as-scene { overflow: hidden; border-radius: 16px; border: 1px solid rgba(255,255,255,.08); background: rgba(255,255,255,.03); }
  .as-scene img { display: block; width: 100%; aspect-ratio: 16 / 9; object-fit: cover; background: #0c0d18; }
  .as-scene-body { padding: 10px 12px 12px; }
  .as-scene-title { margin: 0; font-family: var(--font-display, Sora, sans-serif); font-size: .74rem; font-weight: 600; color: #f1f1f8; }
  .as-scene-meta { margin: 4px 0 0; font-size: .6rem; color: #7f819b; }
  .as-scene-text { margin: 5px 0 0; font-size: .68rem; line-height: 1.55; color: #a9aac2; }
  .as-scene-line { margin: 6px 0 0; font-size: .68rem; line-height: 1.5; color: #d9d9ec; }
  .as-scene-line b { color: var(--t-accent-2); font-weight: 600; }
  .as-edit-fields { display: grid; gap: 9px; }
  .as-field { display: block; }
  .as-field > span { display: block; margin-bottom: 4px; font-family: var(--font-display, Sora, sans-serif); font-size: .58rem; letter-spacing: .1em; text-transform: uppercase; color: #8d8fa8; }
  .as-field-row { display: grid; gap: 8px; }
  @media (min-width: 560px) { .as-field-row { grid-template-columns: 0.65fr 1.35fr; } }
  .as-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 420px; padding: 28px; text-align: center; border-radius: 20px; border: 1px dashed rgba(255,255,255,.12); background: rgba(255,255,255,.015); }
  .as-history { display: grid; gap: 10px; margin-top: 14px; }
  @media (min-width: 640px) { .as-history { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (min-width: 1100px) { .as-history { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  .as-history-card { display: flex; align-items: center; gap: 10px; padding: 8px; border-radius: 16px; border: 1px solid rgba(255,255,255,.08); background: rgba(255,255,255,.03); text-align: left; cursor: pointer; color: inherit; }
  .as-history-card:hover { border-color: color-mix(in srgb, var(--t-accent-2) 45%, transparent); background: rgba(255,255,255,.055); }
  .as-history-card img { width: 84px; height: 48px; flex: 0 0 auto; border-radius: 10px; object-fit: cover; background: #0c0d18; }
  .as-history-card strong { display: block; font-size: .76rem; font-weight: 600; color: #f1f1f8; }
  .as-history-card span { display: block; margin-top: 2px; font-size: .62rem; color: #8d8fa8; }
`;

function totalDuration(project: Project): number {
  return TITLE_SECONDS + project.scenes.reduce((sum, scene) => sum + (scene.duration || project.sceneSeconds || 6), 0) + END_SECONDS;
}

function formatTime(seconds: number): string {
  const value = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines = 4): string[] {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  // Mark text that does not fit instead of silently dropping the rest.
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
  kept[maxLines - 1] = `${last.trimEnd()}…`;
  return kept;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  project: Project,
  images: (HTMLImageElement | null)[],
  time: number,
) {
  const vertical = formatOf(project) === "portrait";
  const { w, h } = dimsFor(formatOf(project));
  const total = totalDuration(project);
  const t = Math.max(0, Math.min(total, time));
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#06060d";
  ctx.fillRect(0, 0, w, h);

  const sceneTotal = project.scenes.reduce((sum, scene) => sum + (scene.duration || project.sceneSeconds || 6), 0);
  const track = trackOf(project);

  if (t < TITLE_SECONDS) {
    const p = t / TITLE_SECONDS;
    // Start partly visible so the paused preview shows the title card.
    const fade = Math.min(1, 0.72 + (p / 0.16) * 0.28, (1 - p) / 0.14);
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#0b0c1c");
    bg.addColorStop(0.55, "#1a1036");
    bg.addColorStop(1, "#06121f");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(
      w * 0.72,
      h * (vertical ? 0.24 : 0.32),
      20,
      w * 0.72,
      h * (vertical ? 0.24 : 0.32),
      vertical ? 420 : 520,
    );
    glow.addColorStop(0, "rgba(139,92,246,0.5)");
    glow.addColorStop(0.5, "rgba(34,211,238,0.16)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = fade;
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    const lineGap = vertical ? 32 : 46;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(w * (vertical ? 0.64 : 0.55) + i * lineGap - p * 30, 0);
      ctx.lineTo(w * 0.2 + i * lineGap - p * 30, h);
      ctx.stroke();
    }
        const pad = vertical ? 48 : 84;
    const eyebrowY = vertical ? 386 : 250;
    const titleStartY = vertical ? 456 : 334;
    const titleFont = vertical ? 56 : 84;
    const titleLineH = vertical ? 62 : 84;
    ctx.fillStyle = "#22d3ee";
    ctx.font = `600 ${vertical ? 14 : 18}px Sora, Inter, system-ui, sans-serif`;

    ctx.fillText("A MIRAVEIL ORIGINAL · EPISODE 1", pad, eyebrowY);
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 ${titleFont}px Sora, Inter, system-ui, sans-serif`;
    const titleLines = wrapLines(ctx, project.title, w - pad * 2, vertical ? 4 : 3);
    titleLines.forEach((line, i) => ctx.fillText(line, pad, titleStartY + i * titleLineH));
    const logY = titleStartY + titleLines.length * titleLineH + (vertical ? 14 : 8);
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.font = `400 ${vertical ? 19 : 24}px Inter, system-ui, sans-serif`;
    const logLines = wrapLines(ctx, project.logline, w - pad * 2 - (vertical ? 12 : 52), 2);
    logLines.forEach((line, i) => ctx.fillText(line, pad, logY + i * (vertical ? 28 : 34)));
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = `500 ${vertical ? 13 : 18}px Sora, Inter, system-ui, sans-serif`;
    ctx.fillText(
      `${project.styleLabel} · ${project.scenes.length} scenes · ${trackLabel(track)}`,
      pad,
      h - (vertical ? 92 : 52),
    );
    ctx.globalAlpha = 1;
    return;
  }

  if (t < TITLE_SECONDS + sceneTotal) {
    const local = t - TITLE_SECONDS;
    let acc = 0;
    let index = 0;
    for (let i = 0; i < project.scenes.length; i++) {
      const dur = project.scenes[i].duration || project.sceneSeconds || 6;
      if (local < acc + dur) {
        index = i;
        break;
      }
      acc += dur;
      index = i;
    }
    const scene = project.scenes[index];
    const dur = scene.duration || project.sceneSeconds || 6;
    const p = Math.max(0, Math.min(1, (local - acc) / dur));
    const img = images[index];

    if (img) {
      const zoom = 1.06 + 0.12 * (index % 2 === 0 ? p : 1 - p);
      const scale = Math.max(w / img.width, h / img.height) * zoom;
      const dw = img.width * scale;
      const dh = img.height * scale;
      const panX = (index % 2 === 0 ? -1 : 1) * (p - 0.5) * (vertical ? 28 : 46);
      const panY = Math.sin(p * Math.PI) * -12;
      ctx.drawImage(img, (w - dw) / 2 + panX, (h - dh) / 2 + panY, dw, dh);
    } else {
      const fallback = ctx.createLinearGradient(0, 0, w, h);
      fallback.addColorStop(0, "#1b1038");
      fallback.addColorStop(1, "#071a2b");
      ctx.fillStyle = fallback;
      ctx.fillRect(0, 0, w, h);
    }

    // Cinematic top and bottom shading.
    const topH = vertical ? 210 : 150;
    const top = ctx.createLinearGradient(0, 0, 0, topH);
    top.addColorStop(0, "rgba(3,4,10,0.72)");
    top.addColorStop(1, "rgba(3,4,10,0)");
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, w, topH);
    const bottomH = vertical ? 520 : 300;
    const bottom = ctx.createLinearGradient(0, h - bottomH, 0, h);
    bottom.addColorStop(0, "rgba(3,4,10,0)");
    bottom.addColorStop(0.55, "rgba(3,4,10,0.72)");
    bottom.addColorStop(1, "rgba(3,4,10,0.96)");
    ctx.fillStyle = bottom;
    ctx.fillRect(0, h - bottomH, w, bottomH);

    // Scene label.
    if (vertical) {
      ctx.fillStyle = "rgba(6,7,14,0.62)";
      roundRect(ctx, 24, 28, 400, 36, 18);
      ctx.fill();
      ctx.fillStyle = "#67e8f9";
      ctx.font = "600 13px Sora, Inter, system-ui, sans-serif";
      ctx.fillText(
        `SCENE ${String(index + 1).padStart(2, "0")}/${String(project.scenes.length).padStart(2, "0")} · ${scene.title.slice(0, 24)}`,
        42,
        51,
      );
    } else {
      ctx.fillStyle = "rgba(6,7,14,0.62)";
      roundRect(ctx, 42, 36, 360, 40, 20);
      ctx.fill();
      ctx.fillStyle = "#67e8f9";
      ctx.font = "600 16px Sora, Inter, system-ui, sans-serif";
      ctx.fillText(`SCENE ${String(index + 1).padStart(2, "0")} / ${String(project.scenes.length).padStart(2, "0")}`, 62, 62);
      ctx.fillStyle = "rgba(255,255,255,0.86)";
      ctx.font = "500 16px Inter, system-ui, sans-serif";
      ctx.fillText(scene.title.slice(0, 26), 214, 62);
    }

    // Dialogue or narration, anchored to the bottom so every line stays on canvas.
    ctx.textAlign = "center";
    if (scene.dialogue?.line) {
      if (vertical) {
        ctx.fillStyle = "#67e8f9";
        ctx.font = "600 16px Sora, Inter, system-ui, sans-serif";
        if (scene.dialogue.speaker) ctx.fillText(scene.dialogue.speaker.toUpperCase(), w / 2, h - 282);
        ctx.fillStyle = "#ffffff";
        ctx.font = "600 27px Inter, system-ui, sans-serif";
        const lines = wrapLines(ctx, `“${scene.dialogue.line}”`, w - 84, 4);
        lines.forEach((line, i) => ctx.fillText(line, w / 2, h - 234 + i * 36));
      } else {
        const lineH = 38;
        const lineFont = "600 34px Inter, system-ui, sans-serif";
        ctx.font = lineFont;
        const lines = wrapLines(ctx, `“${scene.dialogue.line}”`, w - 220, 4);
        const first = h - 58 - (lines.length - 1) * lineH;
        ctx.fillStyle = "#67e8f9";
        ctx.font = "600 20px Sora, Inter, system-ui, sans-serif";
        ctx.fillText(scene.dialogue.speaker.toUpperCase(), w / 2, first - 46);
        ctx.fillStyle = "#ffffff";
        ctx.font = lineFont;
        lines.forEach((line, i) => ctx.fillText(line, w / 2, first + i * lineH));
      }
    } else if (vertical) {
      ctx.fillStyle = "#f1f1f8";
      ctx.font = "500 23px Inter, system-ui, sans-serif";
      const lines = wrapLines(ctx, scene.narration, w - 96, 6);
      const first = h - 76 - (lines.length - 1) * 32;
      lines.forEach((line, i) => ctx.fillText(line, w / 2, first + i * 32));
    } else {
      ctx.fillStyle = "#f1f1f8";
      ctx.font = "500 28px Inter, system-ui, sans-serif";
      const lines = wrapLines(ctx, scene.narration, w - 240, 4);
      const first = h - 62 - (lines.length - 1) * 38;
      lines.forEach((line, i) => ctx.fillText(line, w / 2, first + i * 38));
    }
    ctx.textAlign = "left";

    // Soft fade between scenes.
    const fadeIn = Math.min(1, (p * dur) / 0.45);
    const fadeOut = Math.min(1, ((1 - p) * dur) / 0.45);
    const fade = Math.min(fadeIn, fadeOut);
    if (fade < 1) {
      ctx.fillStyle = `rgba(4,5,12,${(1 - fade) * 0.9})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Overall progress line.
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.fillRect(0, 0, w, 4);
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, "#8b5cf6");
    grad.addColorStop(1, "#22d3ee");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w * (t / total), 4);
    return;
  }

  // End card.
  const p = Math.min(1, (t - TITLE_SECONDS - sceneTotal) / END_SECONDS);
  const fade = Math.min(1, 0.55 + (p / 0.2) * 0.45);
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#0a0b1a");
  bg.addColorStop(1, "#150b2c");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, vertical ? 420 : 520);
  glow.addColorStop(0, "rgba(34,211,238,0.2)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = fade;
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  const endFont = vertical ? 46 : 68;
  const endLineH = vertical ? 54 : 76;
  ctx.font = `700 ${endFont}px Sora, Inter, system-ui, sans-serif`;
  const endLines = wrapLines(ctx, project.title, w - (vertical ? 90 : 170), 3);
  const firstY = h / 2 - 24 - ((endLines.length - 1) * endLineH) / 2;
  endLines.forEach((line, i) => ctx.fillText(line, w / 2, firstY + i * endLineH));
  const afterTitleY = firstY + (endLines.length - 1) * endLineH;
  ctx.fillStyle = "#67e8f9";
  ctx.font = `600 ${vertical ? 18 : 22}px Sora, Inter, system-ui, sans-serif`;
  ctx.fillText("THE END", w / 2, afterTitleY + (vertical ? 48 : 54));
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = `400 ${vertical ? 14 : 20}px Inter, system-ui, sans-serif`;
  ctx.fillText("Made with Miraveil Anime Studio", w / 2, afterTitleY + (vertical ? 88 : 100));
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;
}

function pickRecorderMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4;codecs=avc1",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

function stageFor(elapsed: number, sceneCount: number): { label: string; step: number } {
  if (elapsed < 3) return { label: "Reading your idea…", step: 0 };
  if (elapsed < 6) return { label: "Writing the shot list…", step: 1 };
  // The free image service paints one scene about every 45 seconds.
  const scene = Math.min(sceneCount, 1 + Math.floor((elapsed - 6) / 46));
  return { label: `Painting scene ${scene} of ${sceneCount}…`, step: 2 };
}

function srtTime(seconds: number): string {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const ms = totalMs % 1000;
  const whole = Math.floor(totalMs / 1000);
  const hrs = Math.floor(whole / 3600);
  const mins = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function buildSrt(project: Project): string {
  const blocks: string[] = [];
  let cursor = TITLE_SECONDS;
  project.scenes.forEach((scene) => {
    const duration = scene.duration || project.sceneSeconds || 6;
    const text = scene.dialogue?.line?.trim()
      ? `${scene.dialogue.speaker ? `${scene.dialogue.speaker}: ` : ""}${scene.dialogue.line.trim()}`
      : (scene.narration || "").trim();
    if (text) {
      blocks.push(
        `${blocks.length + 1}\n${srtTime(cursor + 0.15)} --> ${srtTime(cursor + duration - 0.15)}\n${text}\n`,
      );
    }
    cursor += duration;
  });
  return blocks.join("\n");
}

export default function AnimeStudio({ signedIn }: { signedIn: boolean }) {
  const [idea, setIdea] = useState("");
  const [style, setStyle] = useState<string>("shonen");
  const [sceneCount, setSceneCount] = useState(4);
  const [format, setFormat] = useState<FormatId>("wide");
  const [seconds, setSeconds] = useState(6);
  const [music, setMusic] = useState("");
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const [quota, setQuota] = useState<Quota | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [musicOn, setMusicOn] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportMessage, setExportMessage] = useState("");
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveNote, setSaveNote] = useState("");

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imagesRef = useRef<(HTMLImageElement | null)[]>([]);
  const rafRef = useRef<number>(0);
  const playTokenRef = useRef(0);
  const exportingRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const exportProgressRef = useRef(0);
  const snapshotRef = useRef<Project | null>(null);
  const projectRef = useRef<Project | null>(null);
  projectRef.current = project;

  const total = project ? totalDuration(project) : 0;
  const activeFormat = formatOf(project);
  const activeDimensions = dimsFor(activeFormat);
  const vertical = activeFormat === "portrait";
  const projectId = project?.id || "";
  const imageKey = project ? project.scenes.map((scene) => scene.imageUrl).join("|") : "";

  const drawAt = useCallback(
    (value: number, overrideImages?: (HTMLImageElement | null)[], overrideProject?: Project | null) => {
      const canvas = canvasRef.current;
      const activeProject = overrideProject || projectRef.current;
      if (!canvas || !activeProject) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      drawFrame(ctx, activeProject, overrideImages || imagesRef.current, value);
    },
    [],
  );

  const stopPreview = useCallback(() => {
    playTokenRef.current += 1;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    if (audioRef.current) audioRef.current.pause();
    setPlaying(false);
  }, []);

  const selectProject = useCallback(
    (next: Project) => {
      // Never swap the canvas under a render that is still recording.
      if (exportingRef.current) return;
      stopPreview();
      setProject(next);
      projectRef.current = next;
      setEditing(false);
      setDirty(false);
      setSaveError("");
      setSaveNote("");
      snapshotRef.current = null;
      setTime(0);
      setExportMessage("");
      setExportProgress(0);
      imagesRef.current = [];
    },
    [stopPreview],
  );

  const loadQuota = useCallback(async () => {
    if (!signedIn) return;
    try {
      const res = await fetch("/api/studio/anime");
      if (!res.ok) return;
      const data = (await res.json()) as Quota;
      setQuota(data);
      if (data.projects?.length) {
        setProject((current) => current || data.projects[0]);
      }
    } catch {
      /* quota panel stays empty */
    }
  }, [signedIn]);

  useEffect(() => {
    void loadQuota();
  }, [loadQuota]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      audioRef.current?.pause();
    };
  }, []);

  // Load scene images and paint the first frame whenever the artwork changes.
  useEffect(() => {
    let dead = false;
    const activeProject = projectRef.current;
    if (!activeProject) {
      imagesRef.current = [];
      return;
    }
    setTime(0);
    drawAt(0, []);
    Promise.all(activeProject.scenes.map((scene) => loadImage(scene.imageUrl))).then((images) => {
      if (dead) return;
      imagesRef.current = images;
      drawAt(0, images);
    });
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageKey, projectId, drawAt]);

  // Redraw the paused preview as storyboard text, music or timing is edited.
  useEffect(() => {
    if (!project || playing) return;
    drawAt(Math.min(time, totalDuration(project)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, playing, time, drawAt]);

  useEffect(() => {
    if (!busy) return;
    setElapsed(0);
    const timer = setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [busy]);

  function editProject(updater: (current: Project) => Project) {
    setProject((current) => (current ? updater(current) : current));
    setDirty(true);
    setSaveError("");
    setSaveNote("");
  }

  function startEditing() {
    if (!project) return;
    stopPreview();
    snapshotRef.current = project;
    setEditing(true);
    setDirty(false);
    setSaveError("");
    setSaveNote("");
  }

  function cancelEditing() {
    if (snapshotRef.current) {
      setProject(snapshotRef.current);
      projectRef.current = snapshotRef.current;
    }
    snapshotRef.current = null;
    setEditing(false);
    setDirty(false);
    setSaveError("");
    setSaveNote("");
  }

  async function saveProject() {
    if (!project || saving) return;
    if (!project.title.trim()) {
      setSaveError("Give the episode a title before saving.");
      return;
    }
    if (!project.logline.trim()) {
      setSaveError("Keep a short logline before saving.");
      return;
    }
    setSaving(true);
    setSaveError("");
    setSaveNote("");
    try {
      const res = await fetch("/api/studio/anime", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: project.id,
          title: project.title,
          logline: project.logline,
          track: trackOf(project),
          scenes: project.scenes.map((scene) => ({
            index: scene.index,
            title: scene.title,
            narration: scene.narration,
            dialogue: scene.dialogue,
          })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { project?: Project; error?: string };
      if (!res.ok || !data.project) throw new Error(data.error || "Could not save your changes.");
      const updated = data.project;
      setProject(updated);
      projectRef.current = updated;
      snapshotRef.current = updated;
      setQuota((current) =>
        current
          ? { ...current, projects: current.projects.map((item) => (item.id === updated.id ? updated : item)) }
          : current,
      );
      setEditing(false);
      setDirty(false);
      setSaveNote("Storyboard saved.");
    } catch (caught) {
      setSaveError(caught instanceof Error ? caught.message : "Could not save your changes.");
    } finally {
      setSaving(false);
    }
  }

  function surpriseIdea() {
    const choices = EXAMPLES.filter((item) => item !== idea.trim());
    setIdea(choices[Math.floor(Math.random() * choices.length)] || EXAMPLES[0]);
    setError("");
  }

  async function generate(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const clean = idea.trim();
    if (clean.length < 20) {
      setError("Describe your idea in at least 20 characters.");
      return;
    }
    setBusy(true);
    setError("");
    setExportMessage("");
    setSaveNote("");
    try {
      const res = await fetch("/api/studio/anime", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          idea: clean,
          style,
          scenes: sceneCount,
          format,
          seconds,
          track: music || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<Quota> & { project?: Project; error?: string };
      if (!res.ok || !data.project) throw new Error(data.error || "Generation failed. Try again.");
      setQuota({
        projects: [data.project, ...(quota?.projects || [])],
        usedToday: data.usedToday ?? (quota?.usedToday ?? 0) + 1,
        limit: data.limit ?? quota?.limit ?? 4,
        remaining: data.remaining ?? Math.max(0, (quota?.remaining ?? 4) - 1),
      });
      selectProject(data.project);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Generation failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function playPreview() {
    if (!project) return;
    if (playing) {
      stopPreview();
      return;
    }
    const duration = totalDuration(project);
    const startAt = time >= duration - 0.05 ? 0 : time;
    playTokenRef.current += 1;
    const token = playTokenRef.current;
    setPlaying(true);
    const audio = audioRef.current || new Audio();
    audioRef.current = audio;
    const src = `/music/${trackOf(project)}.mp3`;
    if (!audio.src.endsWith(src)) {
      audio.src = src;
      audio.loop = true;
      audio.volume = 0.35;
    }
    if (musicOn) {
      try {
        audio.currentTime = 0;
        await audio.play();
      } catch {
        /* music is optional */
      }
    }
    // Paused, restarted or switched while the music was loading: stay stopped.
    if (playTokenRef.current !== token) {
      audio.pause();
      return;
    }
    const start = performance.now() - startAt * 1000;
    const loop = () => {
      const t = (performance.now() - start) / 1000;
      if (t >= duration) {
        drawAt(duration);
        setTime(duration);
        stopPreview();
        return;
      }
      drawAt(t);
      setTime(t);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  }

  function seekPreview(value: number) {
    stopPreview();
    setTime(value);
    drawAt(value);
  }

  function downloadSubtitles() {
    if (!project) return;
    const srt = buildSrt(project);
    if (!srt) {
      setExportMessage("Add narration or dialogue before downloading subtitles.");
      return;
    }
    const blob = new Blob([srt], { type: "application/x-subrip;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = `${safeName(project.title)} - Episode 1.srt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 30000);
    setExportMessage("Saved the subtitle file (.srt).");
  }

  async function exportVideo() {
    if (!project || exporting) return;
    stopPreview();
    const exportProject = project;
    exportingRef.current = true;
    setExporting(true);
    setExportProgress(0);
    setExportMessage("Preparing your episode…");
    exportProgressRef.current = 0;
    try {
      const images = await Promise.all(exportProject.scenes.map((scene) => loadImage(scene.imageUrl)));
      imagesRef.current = images;
      const canvas = canvasRef.current;
      if (!canvas) throw new Error("The preview canvas is not ready.");
      const mime = pickRecorderMime();
      if (!mime) throw new Error("This browser cannot record video. Try Chrome, Edge or Safari.");
      const duration = totalDuration(exportProject);
      const stream = canvas.captureStream(30);

      let audioCtx: AudioContext | null = null;
      let audioEl: HTMLAudioElement | null = null;
      try {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtor) {
          audioCtx = new AudioCtor();
          audioEl = new Audio(`/music/${trackOf(exportProject)}.mp3`);
          audioEl.crossOrigin = "anonymous";
          const source = audioCtx.createMediaElementSource(audioEl);
          const dest = audioCtx.createMediaStreamDestination();
          const gain = audioCtx.createGain();
          gain.gain.value = 0.35;
          source.connect(dest);
          source.connect(gain);
          gain.connect(audioCtx.destination);
          const audioTrack = dest.stream.getAudioTracks()[0];
          if (audioTrack) stream.addTrack(audioTrack);
          await audioCtx.resume();
        }
      } catch {
        audioCtx = null;
        audioEl = null;
      }

      const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size) chunks.push(event.data);
      };
      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });
      recorder.start(250);
      if (audioEl) {
        audioEl.currentTime = 0;
        audioEl.play().catch(() => {});
      }
      setExportMessage("Rendering video in real time. Keep this tab open…");
      const start = performance.now();
      await new Promise<void>((resolve) => {
        const loop = () => {
          const t = (performance.now() - start) / 1000;
          drawAt(t, images, exportProject);
          const pct = Math.min(99, Math.round((t / duration) * 100));
          if (pct !== exportProgressRef.current) {
            exportProgressRef.current = pct;
            setExportProgress(pct);
          }
          if (t >= duration) resolve();
          else rafRef.current = requestAnimationFrame(loop);
        };
        rafRef.current = requestAnimationFrame(loop);
      });
      await new Promise((resolve) => setTimeout(resolve, 300));
      recorder.stop();
      await stopped;
      audioEl?.pause();
      if (audioCtx) await audioCtx.close().catch(() => {});
      const blob = new Blob(chunks, { type: mime.split(";")[0] });
      if (blob.size < 1000) throw new Error("The video recorder returned an empty file.");
      const ext = mime.startsWith("video/mp4") ? "mp4" : "webm";
      const fileName = `${safeName(exportProject.title)} - Episode 1.${ext}`;
      const file = new File([blob], fileName, { type: blob.type });
      let method = "download";
      if (isHandheld() && canShareVideo(file)) {
        try {
          await navigator.share({ files: [file], title: fileName });
          method = "share";
        } catch {
          /* fall back to a normal download */
        }
      }
      if (method !== "share") {
        const href = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = href;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(href), 60000);
      }
      setExportProgress(100);
      setExportMessage(
        `${method === "share" ? "Sent to your share sheet" : "Saved"} ${fileName} (${Math.round(blob.size / 1048576)} MB).`,
      );
      drawAt(0, images);
      setTime(0);
    } catch (caught) {
      setExportMessage(caught instanceof Error ? caught.message : "Video export failed.");
    } finally {
      exportingRef.current = false;
      setExporting(false);
    }
  }

  const stage = stageFor(elapsed, sceneCount);
  const remaining = quota?.remaining ?? null;
  const history = useMemo(() => (quota?.projects || []).filter((item) => item.id !== project?.id), [quota, project]);
  const estimate = TITLE_SECONDS + sceneCount * seconds + END_SECONDS;
  const activeTrack = project ? trackOf(project) : "";

  return (
    <div className="as-shell">
      <style>{STUDIO_CSS}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 pt-5">
        <Link href="/studio" className="inline-flex items-center gap-1.5 text-[0.72rem] text-[#a6a6b8] hover:text-white">
          <ArrowLeft size={13} /> Creator Studio
        </Link>
        <span className="chip chip-accent">Free · beta</span>
      </div>

      <header className="mt-7 max-w-4xl">
        <p className="eyebrow flex items-center gap-2"><Sparkles size={12} /> Create your own anime</p>
        <h1 className="display mt-3 text-[clamp(2.4rem,6vw,4.6rem)] leading-[0.9]">
          Type an idea.
          <span className="serif block text-gradient">Watch it become an episode.</span>
        </h1>
        <p className="mt-5 max-w-2xl text-[0.86rem] leading-relaxed text-[#b9b9c9]">
          Our backend story engine turns your idea into a shot list, paints every scene with a free image service, then
          your browser animates it with camera moves, subtitles and original music. Edit the storyboard, pick the frame
          and render the finished video to your device.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="chip"><Wand2 size={11} /> Backend orchestrator</span>
          <span className="chip"><Film size={11} /> 3–6 painted scenes</span>
          <span className="chip"><Pencil size={11} /> Editable storyboard</span>
          <span className="chip"><Download size={11} /> MP4 / WebM + SRT</span>
          <span className="chip"><Clock size={11} /> About 1–4 minutes</span>
        </div>
      </header>

      {!signedIn ? (
        <section className="as-panel mt-8 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-white/[0.04]">
            <LockKeyhole size={18} style={{ color: "var(--t-accent-2)" }} />
          </div>
          <h2 className="display mt-4 text-2xl">Sign in to open the studio</h2>
          <p className="mx-auto mt-2 max-w-md text-[0.8rem] leading-relaxed text-[#a9aac2]">
            Creating an episode uses your free daily quota, so you need a Miraveil account. It takes about 20 seconds and
            needs no card.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/login?next=%2Fstudio%2Fanime" className="btn btn-primary">Sign in</Link>
            <Link href="/signup?next=%2Fstudio%2Fanime" className="btn">Create an account</Link>
          </div>
        </section>
      ) : (
        <div className="as-grid mt-8">
          <form className="as-panel" onSubmit={generate}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-medium"><Wand2 size={15} style={{ color: "var(--t-accent-2)" }} /> Your idea</h2>
              <span className="text-[0.64rem] text-[#7f819b]">{remaining === null ? "Free beta" : `${remaining} of ${quota?.limit ?? 4} free episodes left today`}</span>
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="as-idea" className="as-label" style={{ marginBottom: 0 }}>Describe your anime</label>
                <button type="button" className="as-mini" onClick={surpriseIdea}>
                  <Shuffle size={11} /> Surprise me
                </button>
              </div>
              <textarea
                id="as-idea"
                className="as-textarea"
                style={{ marginTop: 7 }}
                value={idea}
                onChange={(event) => setIdea(event.target.value)}
                maxLength={600}
                placeholder="A fox spirit opens a tiny ramen stall in a rainy neon city and feeds lost travellers…"
                aria-label="Your anime idea"
              />
              <span className="mt-1 flex justify-between text-[0.62rem] text-[#6f7189]">
                <span>Who is in it, where it happens and what goes wrong.</span>
                <span>{idea.length}/600</span>
              </span>
            </div>

            <div className="as-examples">
              {EXAMPLES.slice(0, 4).map((example) => (
                <button key={example} type="button" className="as-example" onClick={() => setIdea(example)}>
                  {example.split(" ").slice(0, 4).join(" ")}…
                </button>
              ))}
            </div>

            <div className="mt-5">
              <span className="as-label">Format</span>
              <div className="as-options">
                {FORMATS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="as-option"
                    data-on={format === item.id ? "true" : "false"}
                    aria-pressed={format === item.id}
                    onClick={() => setFormat(item.id)}
                  >
                    <strong>{item.label}</strong>
                    <span>{item.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5">
              <span className="as-label">Art style</span>
              <div className="as-options">
                {STYLES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="as-option"
                    data-on={style === item.id ? "true" : "false"}
                    aria-pressed={style === item.id}
                    onClick={() => setStyle(item.id)}
                  >
                    <strong>{item.label}</strong>
                    <span>{item.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5">
              <span className="as-label">Scenes</span>
              <div className="as-count-row">
                {[3, 4, 5, 6].map((count) => (
                  <button
                    key={count}
                    type="button"
                    className="as-count"
                    data-on={sceneCount === count ? "true" : "false"}
                    aria-pressed={sceneCount === count}
                    onClick={() => setSceneCount(count)}
                  >
                    {count}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5">
              <span className="as-label">Pace per scene</span>
              <div className="as-count-row">
                {PACES.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className="as-count"
                    data-on={seconds === item.value ? "true" : "false"}
                    aria-pressed={seconds === item.value}
                    onClick={() => setSeconds(item.value)}
                    title={item.hint}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[0.64rem] text-[#7f819b]">
                {sceneCount} scenes × {seconds} seconds. The finished episode runs about {formatTime(estimate)}. More
                scenes take a little longer to paint.
              </p>
            </div>

            <div className="mt-5">
              <label htmlFor="as-music" className="as-label">Music</label>
              <select
                id="as-music"
                className="as-select"
                value={music}
                onChange={(event) => setMusic(event.target.value)}
              >
                <option value="">Match the art style</option>
                {TRACK_OPTIONS.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
            </div>

            {error && (
              <p className="as-error" role="alert">
                <AlertTriangle size={14} style={{ flex: "0 0 auto", marginTop: 1 }} /> {error}
              </p>
            )}

            <button type="submit" className="as-submit" disabled={busy || exporting}>
              {busy ? <Loader2 size={17} className="animate-spin" /> : <Sparkles size={17} />}
              {busy ? `Generating… ${elapsed}s` : "Generate my anime episode"}
            </button>

            <p className="as-note">
              Free during beta: {quota?.limit ?? 4} episodes per day, {sceneCount} scenes each. The free image service
              paints one scene about every 45 seconds, so an episode takes 1–4 minutes. If the service is busy, the studio
              switches to its own illustrated scene art so your episode still finishes.
            </p>
          </form>

          <div className="as-panel">
            {busy ? (
              <div className="as-stage" aria-live="polite">
                <div className="as-stage-ring" />
                <div>
                  <p className="display text-2xl">{stage.label}</p>
                  <p className="mt-2 text-[0.76rem] text-[#a9aac2]">
                    The backend orchestrator is building your episode. The free image service paints one scene about
                    every 45 seconds, so this takes 1–4 minutes.
                  </p>
                </div>
                <div className="as-stage-steps">
                  {["Read idea", "Write shots", "Paint scenes", "Ready"].map((label, index) => (
                    <span key={label} className="as-stage-step" data-on={index <= stage.step ? "true" : "false"}>
                      {index < stage.step ? <Check size={11} /> : index === stage.step ? <Loader2 size={11} className="animate-spin" /> : null}
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            ) : project ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  {editing ? (
                    <div className="min-w-0 flex-1">
                      <p className="eyebrow">Editing storyboard</p>
                      <input
                        className="as-input as-title-input"
                        value={project.title}
                        maxLength={80}
                        onChange={(event) => editProject((current) => ({ ...current, title: event.target.value }))}
                        aria-label="Episode title"
                      />
                      <textarea
                        className="as-textarea as-logline-input"
                        value={project.logline}
                        maxLength={260}
                        onChange={(event) => editProject((current) => ({ ...current, logline: event.target.value }))}
                        aria-label="Episode logline"
                      />
                    </div>
                  ) : (
                    <div className="min-w-0">
                      <p className="eyebrow">Your episode</p>
                      <h2 className="display mt-1.5 text-[clamp(1.8rem,3.4vw,2.6rem)] leading-[0.95]">{project.title}</h2>
                      <p className="mt-2 max-w-2xl text-[0.78rem] leading-relaxed text-[#b9b9c9]">{project.logline}</p>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    <span className="chip chip-accent">{project.styleLabel}</span>
                    <span className="chip">{formatLabel(activeFormat)}</span>
                    <span className="chip">{project.scenes.length} scenes · {project.scenes[0]?.duration || project.sceneSeconds || 6}s</span>
                    <span className="chip"><Music2 size={11} /> {trackLabel(activeTrack)}</span>
                    <span className="chip">{project.artMode === "illustrated" ? "Studio illustrated art" : "AI painted scenes"}</span>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {project.characters.map((character) => (
                    <span key={character.name} className="chip" title={character.look}>
                      <Clapperboard size={11} /> {character.name} · {character.role}
                    </span>
                  ))}
                </div>

                {editing && (
                  <div className="as-edit-actions">
                    <button
                      type="button"
                      className="as-btn as-btn-primary"
                      onClick={() => void saveProject()}
                      disabled={saving || !dirty}
                    >
                      {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                      {saving ? "Saving…" : dirty ? "Save changes" : "Saved"}
                    </button>
                    <button type="button" className="as-btn" onClick={cancelEditing} disabled={saving}>
                      <Undo2 size={14} /> Discard
                    </button>
                    <span className="as-edit-hint">Changes update the preview as you type. Saving is free.</span>
                  </div>
                )}
                {saveError && (
                  <p className="as-error" role="alert">
                    <AlertTriangle size={14} style={{ flex: "0 0 auto", marginTop: 1 }} /> {saveError}
                  </p>
                )}
                {saveNote && <p className="as-note as-save-note" role="status">{saveNote}</p>}

                <div
                  className="as-player mt-4"
                  style={
                    vertical
                      ? {
                          aspectRatio: "9 / 16",
                          width: "min(100%, 340px, calc(68vh * 9 / 16))",
                          marginInline: "auto",
                        }
                      : { aspectRatio: "16 / 9" }
                  }
                >
                  <canvas
                    ref={canvasRef}
                    width={activeDimensions.w}
                    height={activeDimensions.h}
                    className="as-canvas"
                    aria-label={`Preview of ${project.title}`}
                  />
                </div>

                <div className="as-controls">
                  <button type="button" className="as-btn as-btn-primary" onClick={() => void playPreview()} disabled={exporting}>
                    {playing ? <Pause size={15} /> : <Play size={15} />}
                    {playing ? "Pause" : time > 0 && time < total ? "Resume" : "Play episode"}
                  </button>
                  <button
                    type="button"
                    className="as-btn as-btn-icon"
                    onClick={() => {
                      stopPreview();
                      setTime(0);
                      drawAt(0);
                    }}
                    disabled={exporting}
                    aria-label="Restart preview"
                    title="Restart"
                  >
                    <RotateCcw size={15} />
                  </button>
                  <input
                    type="range"
                    className="as-seek"
                    min="0"
                    max={total || 0}
                    step="0.05"
                    value={Math.min(time, total || 0)}
                    onChange={(event) => seekPreview(Number(event.target.value))}
                    disabled={exporting}
                    aria-label="Preview position"
                  />
                  <span className="as-time">{formatTime(time)} / {formatTime(total)}</span>
                  <button
                    type="button"
                    className="as-btn as-btn-icon"
                    onClick={() => {
                      setMusicOn((value) => {
                        const next = !value;
                        if (!next && audioRef.current) audioRef.current.pause();
                        return next;
                      });
                    }}
                    aria-label={musicOn ? "Mute music" : "Play music"}
                    title={musicOn ? `Music on · ${trackLabel(activeTrack)}` : "Music off"}
                  >
                    {musicOn ? <Music2 size={15} /> : <VolumeX size={15} />}
                  </button>
                  {!editing && (
                    <button type="button" className="as-btn" onClick={startEditing} disabled={exporting}>
                      <Pencil size={14} /> Edit storyboard
                    </button>
                  )}
                  <button type="button" className="as-btn" onClick={downloadSubtitles} disabled={exporting}>
                    <FileText size={14} /> Subtitles (.srt)
                  </button>
                  <button type="button" className="as-btn as-btn-primary" onClick={() => void exportVideo()} disabled={exporting}>
                    {exporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                    {exporting ? `Rendering ${exportProgress}%` : "Render & download video"}
                  </button>
                </div>

                {(exporting || exportMessage) && (
                  <div className="as-export" aria-live="polite">
                    <span>{exportMessage || "Rendering video…"}</span>
                    {exporting && (
                      <div className="as-export-bar"><i style={{ width: `${Math.max(2, exportProgress)}%` }} /></div>
                    )}
                  </div>
                )}

                <div className={`as-scenes ${vertical ? "as-portrait" : ""}`}>
                  {project.scenes.map((scene) => {
                    const duration = scene.duration || project.sceneSeconds || 6;
                    return (
                      <article key={scene.index} className="as-scene">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={scene.imageUrl}
                          alt={`Scene ${scene.index}: ${scene.title}`}
                          loading="lazy"
                          style={{ aspectRatio: vertical ? "9 / 16" : "16 / 9" }}
                        />
                        {editing ? (
                          <div className="as-scene-body as-edit-fields">
                            <label className="as-field">
                              <span>Scene {scene.index} title</span>
                              <input
                                className="as-input"
                                value={scene.title}
                                maxLength={60}
                                onChange={(event) =>
                                  editProject((current) => ({
                                    ...current,
                                    scenes: current.scenes.map((item) =>
                                      item.index === scene.index ? { ...item, title: event.target.value } : item,
                                    ),
                                  }))
                                }
                              />
                            </label>
                            <label className="as-field">
                              <span>Narration</span>
                              <textarea
                                className="as-textarea as-textarea-sm"
                                value={scene.narration}
                                maxLength={320}
                                onChange={(event) =>
                                  editProject((current) => ({
                                    ...current,
                                    scenes: current.scenes.map((item) =>
                                      item.index === scene.index ? { ...item, narration: event.target.value } : item,
                                    ),
                                  }))
                                }
                              />
                            </label>
                            <div className="as-field-row">
                              <label className="as-field">
                                <span>Speaker</span>
                                <input
                                  className="as-input"
                                  value={scene.dialogue?.speaker ?? ""}
                                  maxLength={30}
                                  placeholder="Hero"
                                  onChange={(event) =>
                                    editProject((current) => ({
                                      ...current,
                                      scenes: current.scenes.map((item) => {
                                        if (item.index !== scene.index) return item;
                                        const speaker = event.target.value;
                                        const line = item.dialogue?.line ?? "";
                                        return {
                                          ...item,
                                          dialogue: speaker || line ? { speaker, line } : null,
                                        };
                                      }),
                                    }))
                                  }
                                />
                              </label>
                              <label className="as-field">
                                <span>Dialogue line</span>
                                <input
                                  className="as-input"
                                  value={scene.dialogue?.line ?? ""}
                                  maxLength={200}
                                  placeholder="Leave empty to show narration"
                                  onChange={(event) =>
                                    editProject((current) => ({
                                      ...current,
                                      scenes: current.scenes.map((item) => {
                                        if (item.index !== scene.index) return item;
                                        const line = event.target.value;
                                        const speaker = item.dialogue?.speaker ?? "";
                                        return {
                                          ...item,
                                          dialogue: speaker || line ? { speaker, line } : null,
                                        };
                                      }),
                                    }))
                                  }
                                />
                              </label>
                            </div>
                          </div>
                        ) : (
                          <div className="as-scene-body">
                            <h3 className="as-scene-title">Scene {scene.index} · {scene.title}</h3>
                            <p className="as-scene-meta">{duration}s · {scene.shot}</p>
                            <p className="as-scene-text">{scene.narration}</p>
                            {scene.dialogue && (
                              <p className="as-scene-line"><b>{scene.dialogue.speaker}:</b> “{scene.dialogue.line}”</p>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="as-empty">
                <div className="grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.04]">
                  <Film size={22} style={{ color: "var(--t-accent-2)" }} />
                </div>
                <h2 className="display mt-4 text-2xl">Your episode appears here</h2>
                <p className="mt-2 max-w-md text-[0.78rem] leading-relaxed text-[#a9aac2]">
                  Type an idea on the left and press Generate. You will get a title, characters, painted scenes and a
                  playable preview. Edit the storyboard, then render it into a video file.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {signedIn && history.length > 0 && (
        <section className="mt-8">
          <div className="flex items-center justify-between gap-2">
            <h2 className="display text-xl">My episodes</h2>
            <span className="text-[0.66rem] text-[#7f819b]">{history.length} saved</span>
          </div>
          <div className="as-history">
            {history.map((item) => (
              <button key={item.id} type="button" className="as-history-card" onClick={() => selectProject(item)} disabled={exporting}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.scenes[0]?.imageUrl || ""} alt="" loading="lazy" />
                <span>
                  <strong>{item.title}</strong>
                  <span>{item.styleLabel} · {item.scenes.length} scenes · {new Date(item.createdAt).toLocaleDateString()}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
