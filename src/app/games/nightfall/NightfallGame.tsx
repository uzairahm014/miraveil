"use client";

import Link from "next/link";
import {
  ArrowLeft,
  Ban,
  ChevronRight,
  CloudRain,
  Coins,
  Cpu,
  Dices,
  Expand,
  Heart,
  HelpCircle,
  Loader2,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Save,
  Settings,
  ShoppingBag,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { NightfallEngine } from "@/game/engine";
import { CHARACTER_AVATARS, HAIR_STYLES, avatarById, type CharacterAppearance, type HairStyle, type HudSnapshot, type Quality } from "@/game/types";
import { MAP_LABELS, ZONES } from "@/game/data";

const COLOUR_GROUPS: { key: keyof CharacterAppearance; label: string; swatches: number[] }[] = [
  { key: "skin", label: "Skin", swatches: [0xffe0c4, 0xf2c8a0, 0xe8b894, 0xd49a72, 0xb97c58, 0x8d5a3c, 0x69432d, 0x4a2e1f] },
  { key: "hair", label: "Hair colour", swatches: [0x14151f, 0x2b1d1a, 0x4d2f22, 0x8a5a2b, 0xd9b26a, 0xf0e6d2, 0xb43a5a, 0x5b3bb5, 0x2f7fd6, 0x28c2b8] },
  { key: "eye", label: "Eye colour", swatches: [0x2a2030, 0x6b4423, 0x7c5cff, 0x2f9bff, 0x21c7a8, 0x34d399, 0xf59e0b, 0xef4444, 0xf472b6, 0xc4b5fd] },
  { key: "jacket", label: "Jacket", swatches: [0x1b1d29, 0x2a3350, 0x3b2a5a, 0x6d1f3a, 0x1e4d4a, 0x8a5a2b, 0xd9d6cf, 0x50617f, 0x9b2c2c, 0x2f6f4f] },
  { key: "pants", label: "Trousers", swatches: [0x0f1118, 0x141824, 0x23283b, 0x3a3f55, 0x4a3b2c, 0xd9d6cf, 0x2b2f3a, 0x1f3a4a] },
  { key: "accent", label: "Accent", swatches: [0x22d3ee, 0x8b5cf6, 0xf472b6, 0xfbbf24, 0x34d399, 0xef4444, 0x60a5fa, 0xffffff] },
];

const HAIR_LABELS: Record<HairStyle, string> = {
  short: "Short",
  bob: "Bob",
  ponytail: "Ponytail",
  bun: "Bun",
  long: "Long",
  spiky: "Spiky",
  twin: "Twin tails",
  wolf: "Wolf cut",
};

const TOGGLES: { key: keyof CharacterAppearance; label: string }[] = [
  { key: "glasses", label: "Glasses" },
  { key: "headphones", label: "Headphones" },
  { key: "cap", label: "Cap" },
  { key: "apron", label: "Apron" },
  { key: "scarf", label: "Scarf" },
];

/** One-tap looks for the Nightfall runner; picking one also switches back from a Worlds avatar. */
const PRESETS: { name: string; look: Partial<CharacterAppearance> }[] = [
  { name: "Neon runner", look: { hairStyle: "short", skin: 0xf2c8a0, hair: 0x2f7fd6, eye: 0x21c7a8, jacket: 0x1b1d29, pants: 0x141824, accent: 0x22d3ee, headphones: true, glasses: false, cap: false, apron: false, scarf: false } },
  { name: "Sakura dusk", look: { hairStyle: "ponytail", skin: 0xffe0c4, hair: 0xb43a5a, eye: 0xf472b6, jacket: 0xd9d6cf, pants: 0x3b2a5a, accent: 0xf472b6, headphones: false, glasses: false, cap: false, apron: false, scarf: true } },
  { name: "Midnight tech", look: { hairStyle: "bob", skin: 0xe8b894, hair: 0x14151f, eye: 0xc4b5fd, jacket: 0x141824, pants: 0x23283b, accent: 0x8b5cf6, headphones: true, glasses: true, cap: false, apron: false, scarf: false } },
  { name: "Festival night", look: { hairStyle: "twin", skin: 0xf2c8a0, hair: 0x8a5a2b, eye: 0xf59e0b, jacket: 0x9b2c2c, pants: 0x141824, accent: 0xfbbf24, headphones: false, glasses: false, cap: false, apron: false, scarf: true } },
  { name: "Street classic", look: { hairStyle: "spiky", skin: 0xd49a72, hair: 0xf0e6d2, eye: 0x2a2030, jacket: 0x1b1d29, pants: 0x4a3b2c, accent: 0xef4444, headphones: false, glasses: false, cap: true, apron: false, scarf: false } },
  { name: "Cafe shift", look: { hairStyle: "long", skin: 0xffe0c4, hair: 0x4d2f22, eye: 0x6b4423, jacket: 0x3b2a5a, pants: 0x23283b, accent: 0x34d399, headphones: false, glasses: false, cap: false, apron: true, scarf: false } },
];

function randomFrom<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

function hex(value: number): string {
  return `#${Math.max(0, Math.min(0xffffff, value)).toString(16).padStart(6, "0")}`;
}

const QUALITIES: { id: Quality; label: string; hint: string }[] = [
  { id: "low", label: "Low", hint: "Best for laptops and integrated graphics" },
  { id: "medium", label: "Medium", hint: "Balanced reflections, shadows and rain" },
  { id: "high", label: "High", hint: "Sharper pixels, more rain, stronger bloom" },
];

function clockLabel(snapshot: HudSnapshot): string {
  return `Day ${snapshot.day} · ${snapshot.clock}`;
}

function barColour(value: number): string {
  if (value > 55) return "#34d399";
  if (value > 22) return "#fbbf24";
  return "#fb7185";
}

export default function NightfallGame({ signedIn }: { signedIn: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<NightfallEngine | null>(null);
  const [snapshot, setSnapshot] = useState<HudSnapshot | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSave, setHasSave] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "done" | "error">("idle");
  const [saveMessage, setSaveMessage] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [coarse, setCoarse] = useState(false);
  const [stick, setStick] = useState({ x: 0, y: 0 });
  const stickStart = useRef<{ x: number; y: number; id: number } | null>(null);

  const refresh = useCallback(() => {
    const engine = engineRef.current;
    if (engine) setSnapshot(engine.getSnapshot());
  }, []);

  useEffect(() => {
    setCoarse(window.matchMedia("(pointer: coarse)").matches);
    let disposed = false;
    let interval = 0;
    let autosave = 0;
    let engine: NightfallEngine | null = null;
    let unloadHandler: (() => void) | null = null;

    (async () => {
      try {
        const mod = await import("@/game/engine");
        if (disposed || !canvasRef.current) return;
        engine = new mod.NightfallEngine(canvasRef.current, { signedIn });
        engineRef.current = engine;

        let restored = false;
        let serverSave: unknown = null;
        let serverSavedAt: unknown = null;
        let localSave: unknown = null;
        if (signedIn) {
          try {
            const response = await fetch("/api/game/save", { cache: "no-store" });
            if (response.ok) {
              const data = (await response.json()) as { save?: unknown; savedAt?: unknown };
              serverSave = data.save ?? null;
              // savedAt at the top level is the real write time; the copy inside the save is refreshed on read.
              serverSavedAt = data.savedAt ?? null;
            }
          } catch {
            /* the local save is the fallback */
          }
        }
        try {
          const raw = localStorage.getItem("miraveil.nightfall.save");
          if (raw) localSave = JSON.parse(raw) as unknown;
        } catch {
          /* ignore a corrupt local save */
        }
        // The newest copy wins: a look or avatar change made a moment ago must not
        // be replaced by an older save from the server.
        const parseStamp = (value: unknown) => {
          const time = typeof value === "string" ? Date.parse(value) : NaN;
          return Number.isFinite(time) ? time : -Infinity;
        };
        const localStamp = parseStamp((localSave as { savedAt?: unknown } | null)?.savedAt);
        const serverStamp = parseStamp(serverSavedAt);
        const preferLocal = Boolean(localSave) && (!serverSave || localStamp > serverStamp);
        const candidates = (preferLocal ? [localSave, serverSave] : [serverSave, localSave]).filter(Boolean);
        let restoredFromLocal = false;
        for (const candidate of candidates) {
          if (engine.restore(candidate)) {
            restored = true;
            restoredFromLocal = candidate === localSave;
            break;
          }
        }
        if (restored && restoredFromLocal && signedIn && localSave) {
          // Sync the newer local copy (for example a fresh avatar pick) back to the account.
          // Only a copy the engine accepted is sent, never a corrupt local save.
          void fetch("/api/game/save", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ save: localSave }),
          }).catch(() => undefined);
        }
        if (disposed) {
          engine.dispose();
          return;
        }
        setHasSave(restored);
        setSnapshot(engine.getSnapshot());
        setReady(true);

        interval = window.setInterval(() => setSnapshot(engine!.getSnapshot()), 120);
        autosave = window.setInterval(() => {
          const current = engine!.getSnapshot();
          if (!current.started || current.paused) return;
          const save = engine!.serialize();
          try {
            localStorage.setItem("miraveil.nightfall.save", JSON.stringify(save));
          } catch {
            /* ignore */
          }
          if (signedIn) {
            void fetch("/api/game/save", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ save }),
            }).catch(() => undefined);
          }
        }, 90_000);

        unloadHandler = () => {
          if (!engine) return;
          try {
            localStorage.setItem("miraveil.nightfall.save", JSON.stringify(engine.serialize()));
          } catch {
            /* ignore */
          }
        };
        window.addEventListener("beforeunload", unloadHandler);
      } catch (cause) {
        console.error("Nightfall failed to start", cause);
        setError(cause instanceof Error ? cause.message : "WebGL could not start on this device.");
        setReady(true);
      }
    })();

    return () => {
      disposed = true;
      if (interval) window.clearInterval(interval);
      if (autosave) window.clearInterval(autosave);
      if (unloadHandler) window.removeEventListener("beforeunload", unloadHandler);
      try {
        const last = engineRef.current?.serialize();
        if (last) localStorage.setItem("miraveil.nightfall.save", JSON.stringify(last));
      } catch {
        /* storage can be blocked; the last autosave still stands */
      }
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [signedIn]);

  useEffect(() => {
    if (!snapshot || !mapRef.current) return;
    const canvas = mapRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const size = 160;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = "#070a12";
    ctx.fillRect(0, 0, size, size);
    const bounds = ZONES[snapshot.zone].bounds;
    const pad = 14;
    const sx = (size - pad * 2) / Math.max(1, bounds.maxX - bounds.minX);
    const sz = (size - pad * 2) / Math.max(1, bounds.maxZ - bounds.minZ);
    const toX = (x: number) => pad + (x - bounds.minX) * sx;
    const toY = (z: number) => pad + (z - bounds.minZ) * sz;

    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo((size / 5) * i, 0);
      ctx.lineTo((size / 5) * i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, (size / 5) * i);
      ctx.lineTo(size, (size / 5) * i);
      ctx.stroke();
    }

    if (snapshot.zone === "street") {
      ctx.strokeStyle = "rgba(139,92,246,0.25)";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(toX(0), toY(-45));
      ctx.lineTo(toX(0), toY(45));
      ctx.stroke();
      ctx.fillStyle = "#8b8b9e";
      ctx.font = "600 7px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      for (const label of MAP_LABELS) {
        ctx.fillStyle = label.tone;
        ctx.globalAlpha = 0.65;
        ctx.fillText(label.label, toX(label.x), toY(label.z) - 5);
        ctx.globalAlpha = 1;
      }
    } else {
      ctx.strokeStyle = "rgba(34,211,238,0.35)";
      ctx.lineWidth = 2;
      ctx.strokeRect(pad, pad, size - pad * 2, size - pad * 2);
    }

    for (const npc of snapshot.npcs) {
      ctx.beginPath();
      ctx.arc(toX(npc.x), toY(npc.z), npc.quest ? 3.4 : 2.4, 0, Math.PI * 2);
      ctx.fillStyle = npc.quest ? "#fbbf24" : "#8b8b9e";
      ctx.fill();
    }
    for (const marker of snapshot.markers) {
      const x = toX(marker.x);
      const y = toY(marker.z);
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.strokeStyle = "#22d3ee";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "#22d3ee";
      ctx.font = "600 7px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(marker.label, x, y - 8);
    }

    const px = toX(snapshot.player.x);
    const py = toY(snapshot.player.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.PI - snapshot.player.yaw);
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "#22d3ee";
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.restore();

    if (snapshot.catFollowing) {
      ctx.beginPath();
      ctx.arc(toX(snapshot.player.x + 1), toY(snapshot.player.z + 1), 2.2, 0, Math.PI * 2);
      ctx.fillStyle = "#a3e635";
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
  }, [snapshot]);

  const startFresh = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.restart();
    engine.begin();
    setHasSave(false);
    refresh();
    const save = engine.serialize();
    try {
      localStorage.setItem("miraveil.nightfall.save", JSON.stringify(save));
    } catch {
      /* ignore */
    }
    if (signedIn) {
      try {
        await fetch("/api/game/save", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ save }),
        });
      } catch {
        /* the local save still exists */
      }
    }
  }, [refresh, signedIn]);

  const resume = useCallback(() => {
    engineRef.current?.begin();
    refresh();
  }, [refresh]);

  const saveGame = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    setSaveState("saving");
    setSaveMessage("");
    const save = engine.serialize();
    let local = true;
    try {
      localStorage.setItem("miraveil.nightfall.save", JSON.stringify(save));
      localStorage.setItem("miraveil.nightfall.savedAt", save.savedAt);
    } catch {
      local = false;
    }
    if (!signedIn) {
      setSaveState(local ? "done" : "error");
      setSaveMessage(local ? "Saved on this device. Sign in to sync across devices." : "The browser blocked local storage.");
      return;
    }
    try {
      const response = await fetch("/api/game/save", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ save }),
      });
      const data = (await response.json()) as { ok?: boolean; error?: string };
      if (response.ok && data.ok) {
        setSaveState("done");
        setSaveMessage(`Saved to your account at ${new Date().toLocaleTimeString()}.`);
      } else {
        setSaveState("error");
        setSaveMessage(data.error ?? "The server did not accept the save. It is still on this device.");
      }
    } catch {
      setSaveState("error");
      setSaveMessage("Could not reach the server. The save is still on this device.");
    }
  }, [signedIn]);

  const applySetting = useCallback(
    (patch: Partial<HudSnapshot["settings"]>) => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.updateSettings(patch);
      refresh();
    },
    [refresh],
  );

  const setLook = useCallback(
    (patch: Partial<CharacterAppearance>) => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.setAppearance(patch);
      refresh();
    },
    [refresh],
  );

  const shuffleLook = useCallback(() => {
    const swatches = (key: keyof CharacterAppearance) => COLOUR_GROUPS.find((group) => group.key === key)?.swatches ?? [0];
    setLook({
      avatarId: "",
      hairStyle: randomFrom(HAIR_STYLES),
      skin: randomFrom(swatches("skin")),
      hair: randomFrom(swatches("hair")),
      eye: randomFrom(swatches("eye")),
      jacket: randomFrom(swatches("jacket")),
      pants: randomFrom(swatches("pants")),
      accent: randomFrom(swatches("accent")),
      glasses: Math.random() > 0.6,
      headphones: Math.random() > 0.4,
      cap: Math.random() > 0.75,
      apron: false,
      scarf: Math.random() > 0.65,
    });
  }, [setLook]);

  // Runner-only controls (hair, colours, accessories) fade out while a Worlds avatar is live.
  const runnerOnly = snapshot?.usingAvatar ? { opacity: 0.45, pointerEvents: "none" as const } : undefined;

  const restart = useCallback(() => {
    if (!window.confirm("Start the night over? Your current progress will be replaced.")) return;
    void startFresh();
  }, [startFresh]);

  const fullscreen = useCallback(() => {
    const element = frameRef.current;
    if (!element) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void element.requestFullscreen?.().catch(() => undefined);
  }, []);

  const openSettings = useCallback(() => {
    engineRef.current?.setPaused(true);
    setShowSettings(true);
    refresh();
  }, [refresh]);

  const onStickDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    stickStart.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
    setStick({ x: 0, y: 0 });
    engineRef.current?.markTouchActive(true);
  };
  const onStickMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = stickStart.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = Math.max(-44, Math.min(44, event.clientX - start.x));
    const dy = Math.max(-44, Math.min(44, event.clientY - start.y));
    setStick({ x: dx / 44, y: -dy / 44 });
    engineRef.current?.setTouchMove(dx / 44, -dy / 44);
  };
  const onStickUp = () => {
    stickStart.current = null;
    setStick({ x: 0, y: 0 });
    engineRef.current?.setTouchMove(0, 0);
    engineRef.current?.markTouchActive(false);
  };

  const started = snapshot?.started ?? false;
  const dialog = snapshot?.dialogue ?? null;
  const paused = snapshot?.paused ?? false;
  const showPause = started && paused && !dialog;
  const stamina = Math.round(snapshot?.stamina ?? 100);

  return (
    <div
      ref={frameRef}
      className="fixed inset-0 z-[61] overflow-hidden bg-[#05060c] text-white"
      style={{ fontFamily: "var(--font-body)" }}
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 block h-full w-full select-none"
        style={{ touchAction: "none" }}
        tabIndex={0}
        aria-label="Nightfall 3D game view"
      />

      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_10%,transparent_30%,rgba(2,3,8,0.55)_100%)]" />

      {!ready && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-5 bg-[#05060c]">
          <div className="eclipse-loader" />
          <p className="eyebrow">Opening Kisetsu Ward</p>
        </div>
      )}

      {error && (
        <div className="absolute inset-0 z-40 grid place-items-center bg-[#05060c] p-6">
          <div className="panel w-full max-w-md p-6">
            <p className="eyebrow">Nightfall could not start</p>
            <h1 className="display mt-2 text-3xl">The ward stayed dark.</h1>
            <p className="mt-3 text-[0.82rem] leading-relaxed text-[#a6a6b8]">
              This browser did not give the game a WebGL 2 context. Enable hardware acceleration, update the graphics
              driver, or try a current Chrome, Edge or Firefox. No fake fallback scene is shown.
            </p>
            <p className="mt-2 break-words rounded-lg border border-white/10 bg-black/30 p-2 text-[0.65rem] text-[#61627a]">
              {error}
            </p>
            <div className="mt-4 flex gap-2">
              <Link href="/worlds" className="btn">
                <ArrowLeft size={14} /> All games
              </Link>
              <button className="btn btn-primary" onClick={() => window.location.reload()}>
                Try again
              </button>
            </div>
          </div>
        </div>
      )}

      {ready && !started && !error && !showCustomize && (
        <div className="absolute inset-0 z-30 overflow-y-auto overscroll-contain bg-[linear-gradient(180deg,rgba(5,6,12,0.55),rgba(5,6,12,0.93))] backdrop-blur-[2px]">
          <div className="mx-auto flex min-h-full max-w-5xl flex-col justify-center px-5 py-10 sm:px-8">
            <div className="flex items-center justify-between">
              <Link href="/worlds" className="btn btn-sm pointer-events-auto">
                <ArrowLeft size={13} /> All games
              </Link>
              <span className="chip">Miraveil Original</span>
            </div>

            <div className="mt-10 max-w-3xl">
              <p className="eyebrow">Miraveil Worlds · Kisetsu Ward · Chapter One</p>
              <h1 className="display mt-3 text-[clamp(3.8rem,12vw,8.5rem)] leading-[0.82]">
                NIGHT
                <span className="serif text-gradient">FALL</span>
              </h1>
              <p className="serif mt-4 text-[clamp(1.1rem,2.4vw,1.7rem)] text-[#d7d7e6]">The last train leaves at 00:40.</p>
              <p className="mt-4 max-w-xl text-[0.9rem] leading-relaxed text-[#a6a6b8]">
                Sora&apos;s parcel is locked in locker 09. The ward is rain-lit and awake. Walk the neon streets, meet seven
                people with their own nights, feed a cat called Nori, and make the last train. An original playable vertical
                slice — no anime characters or assets are copied.
              </p>
            </div>

            <div className="mt-7 grid max-w-2xl grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ["WASD", "Move"],
                ["Shift", "Sprint"],
                ["Space", "Jump"],
                ["E", "Interact"],
                ["Drag", "Look"],
                ["Wheel", "Zoom"],
                ["Esc", "Pause"],
                ["M", "Mute"],
              ].map(([key, action]) => (
                <div key={key} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2">
                  <kbd className="rounded border border-white/15 bg-black/30 px-1.5 py-0.5 text-[0.65rem] text-[#d7d7e6]">{key}</kbd>
                  <span className="text-[0.68rem] text-[#8b8b9e]">{action}</span>
                </div>
              ))}
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              {hasSave ? (
                <button className="btn btn-primary btn-lg" onClick={resume}>
                  <Play size={16} /> Continue
                </button>
              ) : (
                <button className="btn btn-primary btn-lg" onClick={startFresh}>
                  <Play size={16} /> Enter the ward
                </button>
              )}
              {hasSave && (
                <button className="btn btn-lg" onClick={restart}>
                  <RotateCcw size={15} /> New story
                </button>
              )}
              <button className="btn btn-lg" onClick={() => setShowCustomize(true)} data-testid="open-customize">
                <Sparkles size={15} /> Customise character
              </button>
              <button className="btn btn-lg" onClick={() => setShowHelp(true)}>
                <HelpCircle size={15} /> How to play
              </button>
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-1.5 text-[0.7rem] text-[#a6a6b8]" data-testid="nightfall-current-look">
              <Sparkles size={12} className="text-[color:var(--t-accent-2)]" />
              Playing as <strong className="text-white">{avatarById(snapshot?.appearance.avatarId)?.name ?? "Nightfall runner"}</strong>
              <span>· {avatarById(snapshot?.appearance.avatarId) ? "Miraveil Worlds anime avatar" : "custom runner with your colours, hair and outfit"}</span>
            </p>
            <p className="mt-4 text-[0.66rem] text-[#61627a]">
              {hasSave
                ? signedIn
                  ? "A save is ready. It syncs to your account when you save."
                  : "A save is ready on this device. Sign in to sync across devices."
                : signedIn
                  ? "Progress saves to your account and this device."
                  : "Progress saves on this device. Sign in to sync."}
            </p>
            <p className="mt-6 max-w-2xl text-[0.62rem] leading-relaxed text-[#4f5062]">
              Runs in the browser with Three.js at 60 fps where the GPU allows. This is a vertical slice, not the full Unreal
              project. The Blender and Unreal asset pipeline is documented in <code>docs/GAME.md</code>.
            </p>
          </div>
        </div>
      )}

      {started && snapshot && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3 sm:p-4">
            <div className="pointer-events-auto flex items-center gap-2">
              <Link href="/worlds" className="icon-btn h-9 w-9 bg-black/45" aria-label="Back to Miraveil Worlds">
                <ArrowLeft size={16} />
              </Link>
              <div className="glass rounded-xl px-3 py-2">
                <div className="flex items-center gap-2 text-[0.7rem] text-[#c9c9d8]">
                  <MapPin size={12} className="text-[color:var(--t-accent-2)]" />
                  <span className="font-medium text-white">{ZONES[snapshot.zone].label}</span>
                  <span className="text-[#4f5062]">·</span>
                  <span>{clockLabel(snapshot)}</span>
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-[0.6rem] text-[#8b8b9e]">
                  {snapshot.raining ? <CloudRain size={10} /> : <Sun size={10} />}
                  <span>{snapshot.raining ? "Rain" : "Clear"}</span>
                  <span className="text-[#4f5062]">·</span>
                  <span className={snapshot.fps >= 45 ? "text-[#34d399]" : snapshot.fps >= 26 ? "text-[#fbbf24]" : "text-[#fb7185]"}>
                    {snapshot.fps} fps
                  </span>
                </div>
              </div>
            </div>

            <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
              <div className="glass hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.72rem] sm:flex">
                <Coins size={13} className="text-[#fbbf24]" />
                <span className="font-medium">{snapshot.money}</span>
                <span className="text-[0.62rem] text-[#8b8b9e]">cr</span>
              </div>
              <div className="glass hidden items-center gap-2 rounded-full px-3 py-1.5 sm:flex" title="Stamina">
                <Zap size={12} style={{ color: barColour(stamina) }} />
                <span className="h-1.5 w-16 overflow-hidden rounded-full bg-white/10">
                  <span className="block h-full rounded-full transition-all" style={{ width: `${stamina}%`, background: barColour(stamina) }} />
                </span>
              </div>
              <button className="icon-btn h-9 w-9 bg-black/45" onClick={() => engineRef.current?.toggleMutePublic()} aria-label={snapshot.muted ? "Unmute" : "Mute"}>
                {snapshot.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
              <button className="icon-btn h-9 w-9 bg-black/45" onClick={saveGame} aria-label="Save game" disabled={saveState === "saving"}>
                {saveState === "saving" ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              </button>
              <button className="icon-btn h-9 w-9 bg-black/45" onClick={() => engineRef.current?.togglePause()} aria-label="Pause">
                <Pause size={15} />
              </button>
              <button className="icon-btn hidden h-9 w-9 bg-black/45 sm:inline-flex" onClick={openSettings} aria-label="Settings">
                <Settings size={15} />
              </button>
              <button className="icon-btn hidden h-9 w-9 bg-black/45 sm:inline-flex" onClick={fullscreen} aria-label="Fullscreen">
                <Expand size={15} />
              </button>
            </div>
          </div>

          {saveMessage && (
            <div className="pointer-events-none absolute left-1/2 top-[74px] z-20 -translate-x-1/2">
              <span className="chip bg-black/60" style={{ borderColor: saveState === "error" ? "rgba(251,113,133,0.45)" : undefined }}>
                {saveMessage}
              </span>
            </div>
          )}

          {snapshot.toast && (
            <div className="pointer-events-none absolute left-1/2 top-20 z-20 -translate-x-1/2 rounded-full border border-white/10 bg-black/70 px-4 py-2 text-[0.72rem] backdrop-blur">
              {snapshot.toast}
            </div>
          )}

          <aside className="pointer-events-none absolute left-3 top-[84px] z-10 hidden w-[250px] sm:block">
            <div className="glass rounded-2xl p-3.5">
              <div className="flex items-center justify-between">
                <p className="eyebrow text-[0.56rem]">Main story</p>
                {snapshot.questStage >= 3 ? <span className="tag text-[#34d399]">Complete</span> : <span className="tag">Active</span>}
              </div>
              <h2 className="display mt-1.5 text-[0.98rem]">{snapshot.questTitle}</h2>
              <p className="mt-1.5 text-[0.71rem] leading-relaxed text-[#a6a6b8]">{snapshot.questText}</p>
              <div className="mt-2.5 flex gap-1">
                {[0, 1, 2].map((step) => (
                  <span
                    key={step}
                    className="h-[3px] flex-1 rounded-full"
                    style={{ background: snapshot.questStage > step ? "var(--t-accent-2)" : "rgba(255,255,255,0.12)" }}
                  />
                ))}
              </div>

              <div className="mt-3 border-t border-white/[0.07] pt-2.5">
                <p className="eyebrow text-[0.54rem]">Satchel</p>
                {snapshot.inventory.length ? (
                  <ul className="mt-1.5 space-y-1">
                    {snapshot.inventory.slice(0, 5).map((item) => (
                      <li key={item.id} className="flex items-center justify-between text-[0.68rem] text-[#c9c9d8]">
                        <span>{item.name}</span>
                        <span className="text-[#6f7083]">×{item.count}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-[0.66rem] text-[#61627a]">Empty. The konbini is open.</p>
                )}
              </div>

              <div className="mt-3 flex items-center gap-2 rounded-lg bg-black/25 px-2 py-1.5 text-[0.63rem] text-[#8b8b9e]">
                <Heart size={11} className={snapshot.catFollowing ? "text-[#f9a8d4]" : ""} />
                {snapshot.catFollowing ? "Nori is following you." : "A cat watches from the alley."}
              </div>
            </div>

            <div className="glass mt-2 rounded-xl px-3 py-2 text-[0.64rem] text-[#8b8b9e]">
              <span className="flex items-center gap-1.5">
                <ShoppingBag size={11} /> Side nights: feed Nori, coffee at Mira, the ramen cart.
              </span>
            </div>
          </aside>

          <div className="pointer-events-none absolute left-3 top-[84px] z-10 w-[205px] sm:hidden">
            <div className="glass rounded-xl px-3 py-2.5">
              <p className="eyebrow text-[0.52rem]">The Last Train</p>
              <p className="mt-1 line-clamp-3 text-[0.64rem] leading-relaxed text-[#c9c9d8]">{snapshot.questText}</p>
              <div className="mt-1.5 flex gap-1">
                {[0, 1, 2].map((step) => (
                  <span
                    key={step}
                    className="h-[2px] flex-1 rounded-full"
                    style={{ background: snapshot.questStage > step ? "var(--t-accent-2)" : "rgba(255,255,255,0.12)" }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="pointer-events-none absolute bottom-[128px] right-3 z-10 rounded-xl border border-white/10 bg-black/55 p-1.5 backdrop-blur md:bottom-4">
            <canvas ref={mapRef} className="h-[160px] w-[160px] rounded-lg" aria-label="Minimap" />
            <div className="flex items-center justify-between px-1 pt-1 text-[0.55rem] text-[#8b8b9e]">
              <span className="flex items-center gap-1"><Cpu size={9} /> {snapshot.quality}</span>
              <span>{snapshot.raining ? "wet roads" : "dry roads"}</span>
            </div>
          </div>

          {snapshot.prompt && !dialog && (
            <div className="pointer-events-none absolute bottom-[168px] left-1/2 z-10 w-max max-w-[90vw] -translate-x-1/2 md:bottom-10">
              <div className="flex items-center gap-2 rounded-full border border-white/15 bg-black/70 px-3.5 py-2 text-[0.74rem] backdrop-blur">
                <kbd className="rounded border border-white/20 bg-white/10 px-1.5 py-0.5 text-[0.62rem]">E</kbd>
                {snapshot.prompt}
                <ChevronRight size={12} className="text-[#8b8b9e]" />
              </div>
            </div>
          )}

          {!dialog && coarse && (
            <div className="absolute inset-x-0 bottom-5 z-20 flex items-end justify-between px-4">
              <div
                className="relative grid h-[112px] w-[112px] touch-none place-items-center rounded-full border border-white/15 bg-black/40 backdrop-blur"
                onPointerDown={onStickDown}
                onPointerMove={onStickMove}
                onPointerUp={onStickUp}
                onPointerCancel={onStickUp}
                aria-label="Movement joystick"
              >
                <span
                  className="absolute h-11 w-11 rounded-full border border-white/25 bg-white/15"
                  style={{ transform: `translate(${stick.x * 26}px, ${-stick.y * 26}px)` }}
                />
                <span className="pointer-events-none text-[0.55rem] text-[#8b8b9e]">MOVE</span>
              </div>
              <div className="flex items-end gap-2">
                <button
                  className="h-12 w-12 rounded-full border border-white/15 bg-black/45 text-[0.62rem] backdrop-blur active:bg-white/20"
                  onPointerDown={() => engineRef.current?.setTouchSprint(true)}
                  onPointerUp={() => engineRef.current?.setTouchSprint(false)}
                  onPointerCancel={() => engineRef.current?.setTouchSprint(false)}
                >
                  SPRINT
                </button>
                <button className="h-14 w-14 rounded-full border border-white/20 bg-white/15 text-[0.7rem] backdrop-blur active:bg-white/25" onPointerDown={() => engineRef.current?.jump()}>
                  JUMP
                </button>
                <button
                  className="h-16 w-16 rounded-full border border-[color:color-mix(in_srgb,var(--t-accent-2)_55%,transparent)] bg-[color:color-mix(in_srgb,var(--t-accent)_35%,transparent)] text-[0.75rem] backdrop-blur active:bg-white/25"
                  onPointerDown={() => engineRef.current?.requestInteract()}
                >
                  USE
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {dialog && (
        <div className="absolute inset-0 z-40 flex items-end justify-center bg-gradient-to-t from-[#03040a] via-[#03040a]/65 to-transparent p-3 sm:items-center sm:p-6">
          <div className="glass w-full max-w-xl rounded-2xl p-5">
            <div className="flex items-start gap-3">
              <div
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[0.9rem] font-semibold"
                style={{ background: "linear-gradient(135deg, var(--t-accent), var(--t-accent-2))", color: "#07070c" }}
              >
                {dialog.name.slice(0, 1)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[0.92rem] font-medium">{dialog.name}</p>
                <p className="text-[0.66rem] text-[#8b8b9e]">{dialog.role}</p>
              </div>
              <button
                className="icon-btn h-8 w-8"
                aria-label="Leave conversation"
                onClick={() => {
                  engineRef.current?.closeDialogue();
                  engineRef.current?.setPaused(false);
                  refresh();
                }}
              >
                <X size={14} />
              </button>
            </div>

            <p className="mt-4 text-[0.9rem] leading-relaxed text-[#e4e4ef]">{dialog.text}</p>

            {dialog.options.length > 0 ? (
              <div className="mt-4 space-y-1.5">
                {dialog.options.map((option, index) => (
                  <button
                    key={`${option.label}-${index}`}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.035] px-3.5 py-2.5 text-left text-[0.8rem] transition-colors hover:border-white/25 hover:bg-white/[0.075]"
                    onClick={() => {
                      engineRef.current?.chooseDialogue(index);
                      refresh();
                    }}
                  >
                    <span>{option.label}</span>
                    <ChevronRight size={14} className="shrink-0 text-[#8b8b9e]" />
                  </button>
                ))}
              </div>
            ) : (
              <button
                className="btn btn-primary mt-4"
                onClick={() => {
                  engineRef.current?.chooseDialogue(0);
                  refresh();
                }}
              >
                Continue
              </button>
            )}

            <p className="mt-3 text-[0.6rem] text-[#61627a]">Esc steps away. Conversations change with time, trust and the story.</p>
          </div>
        </div>
      )}

      {showPause && snapshot && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#03040a]/80 p-4 backdrop-blur-md">
          <div className="glass w-full max-w-sm rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <p className="eyebrow">Paused · {ZONES[snapshot.zone].label}</p>
              <button className="icon-btn h-8 w-8" onClick={() => engineRef.current?.setPaused(false)} aria-label="Resume">
                <X size={14} />
              </button>
            </div>
            <h2 className="display mt-2 text-3xl">The night waits.</h2>
            <div className="mt-4 grid gap-2">
              <button className="btn btn-primary" onClick={() => engineRef.current?.setPaused(false)}>
                <Play size={15} /> Resume
              </button>
              <button className="btn" onClick={saveGame} disabled={saveState === "saving"}>
                {saveState === "saving" ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Save now
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button className="btn" onClick={openSettings}>
                  <Settings size={14} /> Settings
                </button>
                <button className="btn" onClick={() => setShowHelp(true)}>
                  <HelpCircle size={14} /> Controls
                </button>
              </div>
              <button className="btn" onClick={() => setShowCustomize(true)}>
                <Sparkles size={14} /> Customise character
              </button>
              <button className="btn" onClick={restart}>
                <RotateCcw size={14} /> Restart the story
              </button>
            </div>
            <div className="mt-4 flex items-center gap-2 text-[0.62rem] text-[#8b8b9e]">
              <Coins size={11} className="text-[#fbbf24]" /> {snapshot.money} credits · Day {snapshot.day} · {snapshot.clock}
            </div>
            {saveMessage && <p className="mt-2 text-[0.64rem] text-[#a6a6b8]">{saveMessage}</p>}
            <p className="mt-3 border-t border-white/[0.07] pt-3 text-[0.6rem] leading-relaxed text-[#61627a]">
              {signedIn ? "Saves sync to your Miraveil account." : "You are playing as a guest. Saves stay in this browser."}
            </p>
          </div>
        </div>
      )}

      {showCustomize && snapshot && (
        <div className="pointer-events-none absolute inset-0 z-[55]">
          <div className="pointer-events-auto absolute inset-y-0 right-0 flex w-full max-w-[390px] flex-col border-l border-white/10 bg-[linear-gradient(170deg,rgba(17,18,30,0.97),rgba(6,7,13,0.98))] shadow-[-24px_0_70px_rgba(0,0,0,0.55)]" data-testid="nightfall-customizer">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
              <div>
                <p className="eyebrow text-[0.56rem]">Character creator</p>
                <h2 className="display mt-0.5 text-xl">Make it yours.</h2>
              </div>
              <button
                type="button"
                className="icon-btn h-8 w-8"
                aria-label="Close character creator"
                onClick={() => {
                  setShowCustomize(false);
                  refresh();
                }}
                data-testid="close-customize"
              >
                <X size={14} />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
              <p className="rounded-lg border border-white/10 bg-black/25 px-3 py-2 text-[0.64rem] leading-relaxed text-[#9a9ab0]">
                Changes appear on your character at once. The look saves with your game, to your account when signed in.
              </p>
              <div data-testid="customizer-model">
                <p className="text-[0.72rem] font-medium text-[#c9c9d8]">Character model</p>
                <p className="mt-1 text-[0.6rem] leading-relaxed text-[#8b8b9e]">
                  Wear the colour-customisable Nightfall runner, or bring one of your Miraveil Worlds anime avatars into the ward.
                </p>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {[{ id: "", name: "Nightfall runner", note: "Full colour customisation" }, ...CHARACTER_AVATARS].map((avatar) => {
                    const active = (snapshot.appearance.avatarId || "") === avatar.id;
                    return (
                      <button
                        key={avatar.id || "runner"}
                        type="button"
                        data-avatar={avatar.id || "runner"}
                        aria-pressed={active}
                        onClick={() => setLook({ avatarId: avatar.id })}
                        className="flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors"
                        style={{
                          borderColor: active ? "color-mix(in srgb, var(--t-accent) 65%, transparent)" : "rgba(255,255,255,0.1)",
                          background: active ? "color-mix(in srgb, var(--t-accent) 18%, transparent)" : "rgba(255,255,255,0.03)",
                        }}
                        title={avatar.note}
                      >
                        {"thumb" in avatar && avatar.thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={avatar.thumb} alt="" loading="lazy" className="h-8 w-8 shrink-0 rounded-md object-cover" />
                        ) : (
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-white/[0.06] text-[color:var(--t-accent-2)]"><Sparkles size={14} /></span>
                        )}
                        <span className="min-w-0">
                          <span className="block truncate text-[0.68rem] font-medium text-white">{avatar.name}</span>
                          <span className="block truncate text-[0.55rem] text-[#8b8b9e]">{(avatar.note || "").split("·")[0].trim()}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                {snapshot.avatarLoading && (
                  <p className="mt-1.5 text-[0.62rem] text-[color:var(--t-accent-2)]" data-testid="avatar-loading" role="status">Streaming your Worlds avatar into Nightfall…</p>
                )}
                {snapshot.avatarError && (
                  <p className="mt-1.5 text-[0.62rem] text-[#fca5a5]" role="status">{snapshot.avatarError}</p>
                )}
                {snapshot.appearance.avatarId && snapshot.usingAvatar && (
                  <p className="mt-1.5 text-[0.6rem] leading-relaxed text-[#8b8b9e]" data-testid="avatar-active">
                    Your Miraveil Worlds avatar is live in Nightfall. Hair, colour and accessory options below apply to the Nightfall runner — pick Nightfall runner to use them.
                  </p>
                )}
              </div>
              <div data-testid="customizer-presets">
                <div className="flex items-center justify-between">
                  <p className="text-[0.72rem] font-medium text-[#c9c9d8]">Quick looks</p>
                  <button type="button" onClick={shuffleLook} data-testid="look-random" className="inline-flex items-center gap-1 text-[0.62rem] text-[color:var(--t-accent-2)] underline underline-offset-2">
                    <Dices size={11} /> Shuffle
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      data-testid="look-preset"
                      onClick={() => setLook({ ...preset.look, avatarId: "" })}
                      className="rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[0.64rem] text-[#d4d4e2] transition-colors hover:border-white/30 hover:bg-white/[0.09]"
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>
              <div style={runnerOnly} aria-disabled={Boolean(snapshot.usingAvatar)} data-testid="runner-hair">
                <p className="text-[0.72rem] font-medium text-[#c9c9d8]">Hair style</p>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {HAIR_STYLES.map((style) => (
                    <button
                      key={style}
                      type="button"
                      className="rounded-lg border px-1.5 py-2 text-[0.64rem] transition-colors"
                      style={{
                        borderColor: snapshot.appearance.hairStyle === style ? "color-mix(in srgb, var(--t-accent) 60%, transparent)" : "rgba(255,255,255,0.1)",
                        background: snapshot.appearance.hairStyle === style ? "color-mix(in srgb, var(--t-accent) 18%, transparent)" : "rgba(255,255,255,0.03)",
                      }}
                      onClick={() => setLook({ hairStyle: style })}
                      data-hair={style}
                    >
                      {HAIR_LABELS[style]}
                    </button>
                  ))}
                </div>
              </div>
              {COLOUR_GROUPS.map((group) => {
                const raw = snapshot.appearance[group.key];
                const value = typeof raw === "number" ? raw : 0;
                return (
                  <div key={group.key} style={runnerOnly} aria-disabled={Boolean(snapshot.usingAvatar)}>
                    <div className="flex items-center justify-between">
                      <p className="text-[0.72rem] font-medium text-[#c9c9d8]">{group.label}</p>
                      <label className="flex items-center gap-1.5 text-[0.6rem] text-[#8b8b9e]">
                        <input
                          type="color"
                          value={hex(value)}
                          onChange={(event) => setLook({ [group.key]: event.target.value } as Partial<CharacterAppearance>)}
                          className="h-6 w-7 cursor-pointer rounded border border-white/15 bg-transparent p-0"
                          aria-label={`${group.label} custom colour`}
                        />
                        {hex(value).toUpperCase()}
                      </label>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {group.swatches.map((swatch) => (
                        <button
                          key={swatch}
                          type="button"
                          className="h-7 w-7 rounded-full border transition-transform hover:scale-110"
                          style={{
                            background: hex(swatch),
                            borderColor: value === swatch ? "#fff" : "rgba(255,255,255,0.22)",
                            boxShadow: value === swatch ? "0 0 0 2px color-mix(in srgb, var(--t-accent-2) 70%, transparent)" : undefined,
                          }}
                          onClick={() => setLook({ [group.key]: swatch } as Partial<CharacterAppearance>)}
                          aria-label={`${group.label} ${hex(swatch)}`}
                          data-swatch={`${String(group.key)}-${hex(swatch)}`}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
              <label className="block">
                <span className="flex items-center justify-between text-[0.72rem] font-medium text-[#c9c9d8]">
                  Height <span className="text-[#8b8b9e]">{snapshot.appearance.height.toFixed(2)} m</span>
                </span>
                <input
                  type="range"
                  min={1.5}
                  max={2}
                  step={0.01}
                  value={snapshot.appearance.height}
                  onChange={(event) => setLook({ height: Number(event.target.value) })}
                  className="mt-2 w-full"
                  data-testid="look-height"
                />
              </label>
              <div style={runnerOnly} aria-disabled={Boolean(snapshot.usingAvatar)} data-testid="runner-accessories">
                <p className="text-[0.72rem] font-medium text-[#c9c9d8]">Accessories</p>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {TOGGLES.map((toggle) => {
                    const active = Boolean(snapshot.appearance[toggle.key]);
                    return (
                      <button
                        key={toggle.key}
                        type="button"
                        className="rounded-lg border px-2.5 py-2 text-left text-[0.7rem] transition-colors"
                        style={{
                          borderColor: active ? "color-mix(in srgb, var(--t-accent) 60%, transparent)" : "rgba(255,255,255,0.1)",
                          background: active ? "color-mix(in srgb, var(--t-accent) 18%, transparent)" : "rgba(255,255,255,0.03)",
                        }}
                        onClick={() => setLook({ [toggle.key]: !active } as Partial<CharacterAppearance>)}
                        aria-pressed={active}
                        data-toggle={String(toggle.key)}
                      >
                        {toggle.label} {active ? "· on" : "· off"}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="border-t border-white/[0.07] px-4 py-3">
              <button type="button" className="btn btn-primary w-full" onClick={() => { setShowCustomize(false); refresh(); }}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {showSettings && snapshot && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#03040a]/85 p-4 backdrop-blur-md">
          <div className="glass w-full max-w-md rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <p className="eyebrow">Nightfall settings</p>
              <button className="icon-btn h-8 w-8" onClick={() => setShowSettings(false)} aria-label="Close settings">
                <X size={14} />
              </button>
            </div>

            <div className="mt-4">
              <p className="text-[0.75rem] text-[#c9c9d8]">Graphics quality</p>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {QUALITIES.map((quality) => (
                  <button
                    key={quality.id}
                    className="rounded-lg border px-2 py-2 text-[0.72rem] transition-colors"
                    style={{
                      borderColor: snapshot.quality === quality.id ? "color-mix(in srgb, var(--t-accent) 55%, transparent)" : "rgba(255,255,255,0.1)",
                      background: snapshot.quality === quality.id ? "color-mix(in srgb, var(--t-accent) 16%, transparent)" : "rgba(255,255,255,0.03)",
                    }}
                    onClick={() => applySetting({ quality: quality.id })}
                    title={quality.hint}
                  >
                    {quality.label}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[0.6rem] text-[#61627a]">
                {QUALITIES.find((quality) => quality.id === snapshot.quality)?.hint}
              </p>
            </div>

            <label className="mt-4 block">
              <span className="flex items-center justify-between text-[0.75rem] text-[#c9c9d8]">
                Look sensitivity <span className="text-[#8b8b9e]">{snapshot.settings.sensitivity.toFixed(2)}×</span>
              </span>
              <input
                type="range"
                min={0.3}
                max={2.5}
                step={0.05}
                value={snapshot.settings.sensitivity}
                onChange={(event) => applySetting({ sensitivity: Number(event.target.value) })}
                className="mt-2 w-full"
              />
            </label>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div>
                <p className="text-[0.72rem] text-[#c9c9d8]">Rain</p>
                <div className="mt-1.5 flex gap-1">
                  {(["auto", "on", "off"] as const).map((mode) => (
                    <button
                      key={mode}
                      className={`chip flex-1 justify-center ${snapshot.settings.rain === mode ? "chip-accent" : ""}`}
                      onClick={() => applySetting({ rain: mode })}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[0.72rem] text-[#c9c9d8]">Sound</p>
                <button className="btn btn-sm mt-1.5 w-full" onClick={() => engineRef.current?.toggleMutePublic()}>
                  {snapshot.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                  {snapshot.muted ? "Muted" : "On"}
                </button>
              </div>
            </div>

            <label className="mt-3 flex items-center justify-between rounded-lg border border-white/10 px-3 py-2 text-[0.73rem]">
              <span>Show FPS</span>
              <input
                type="checkbox"
                checked={snapshot.settings.showFps}
                onChange={(event) => applySetting({ showFps: event.target.checked })}
                className="h-4 w-4 accent-[color:var(--t-accent)]"
              />
            </label>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button className="btn" onClick={fullscreen}>
                <Expand size={13} /> Fullscreen
              </button>
              <button className="btn btn-primary" onClick={() => setShowSettings(false)}>
                Done
              </button>
            </div>
            <p className="mt-3 text-[0.6rem] leading-relaxed text-[#61627a]">
              Refresh rate is limited by your display and GPU. Low quality reduces pixel ratio, rain and shadows.
            </p>
          </div>
        </div>
      )}

      {showHelp && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#03040a]/85 p-4 backdrop-blur-md">
          <div className="glass max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <p className="eyebrow">How to play Nightfall</p>
              <button className="icon-btn h-8 w-8" onClick={() => setShowHelp(false)} aria-label="Close help">
                <X size={14} />
              </button>
            </div>
            <h2 className="display mt-2 text-2xl">A small night, a living ward.</h2>
            <div className="mt-4 space-y-2.5 text-[0.78rem] leading-relaxed text-[#b9b9c9]">
              <p><strong className="text-white">Move</strong> with WASD or the arrow keys. Hold Shift to sprint; stamina drains and recovers.</p>
              <p><strong className="text-white">Look</strong> by dragging with the mouse. Zoom with the wheel. On a phone, use the joystick and TALK button.</p>
              <p><strong className="text-white">Interact</strong> with E. Doors open, characters talk, lockers open, vending machines work.</p>
              <p><strong className="text-white">The main story</strong> starts with Sora, usually near the station or the plaza. Find locker 09 on the south platform and return the parcel before the 00:40 train.</p>
              <p><strong className="text-white">Side nights</strong> are not markers on a checklist: buy fish at Akari Mart and feed Nori, order coffee at Mira Café, try the ramen cart, talk to the same people on different days.</p>
              <p><strong className="text-white">Saves</strong> are written to this browser at every interaction and every hour. Use Save to write to your account too (when signed in).</p>
            </div>
            <div className="mt-4 rounded-xl border border-white/10 bg-black/25 p-3 text-[0.68rem] leading-relaxed text-[#8b8b9e]">
              This is a vertical slice with 7 named NPCs, 4 locations (street, café, lobby, konbini), a day/night clock, rain and one
              main story. Vehicles, combat and the full open world are not in this build. No copyrighted anime characters, names or
              assets appear in the game.
            </div>
            <button className="btn btn-primary mt-4 w-full" onClick={() => setShowHelp(false)}>
              Back to the ward
            </button>
          </div>
        </div>
      )}

      {ready && snapshot && !snapshot.started && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2 sm:hidden">
          <span className="chip bg-black/50 text-[0.6rem]">
            <Ban size={10} /> Best with a keyboard and mouse
          </span>
        </div>
      )}

      {started && !coarse && (
        <p className="pointer-events-none absolute bottom-2 left-1/2 z-10 hidden -translate-x-1/2 text-[0.56rem] text-[#4f5062] md:block">
          WASD move · Shift sprint · Space jump · E interact · drag look · Esc pause
        </p>
      )}
    </div>
  );
}
