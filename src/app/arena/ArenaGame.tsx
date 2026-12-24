"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  Heart,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import {
  createArena,
  type ArenaHandle,
  type ArenaHud,
  type ArenaQuality,
  type ArenaResult,
  type ArenaTouchAction,
} from "./arena-engine";
import {
  ARENA_DEFAULT_STATE,
  ARENA_MAX_LEVEL,
  ARENA_UPGRADE_KEYS,
  arenaUpgradeBlurb,
  arenaUpgradeCost,
  arenaUpgradeLabel,
  type ArenaState,
  type ArenaUpgradeKey,
} from "@/lib/arena";

type Phase = "ready" | "playing" | "paused" | "over";

const ARENA_CSS = `
.arena-cta { display:inline-flex; align-items:center; gap:.5rem; border-radius:.9rem; background:linear-gradient(90deg,#8b5cf6,#22d3ee); color:#05050a; font-weight:800; font-size:.82rem; padding:.78rem 1.3rem; box-shadow:0 14px 40px -14px rgba(34,211,238,.8); transition:filter .15s, transform .15s; }
.arena-cta:hover { filter:brightness(1.08); transform:translateY(-1px); }
.arena-ghost { display:inline-flex; align-items:center; gap:.45rem; border-radius:.9rem; border:1px solid rgba(255,255,255,.16); background:rgba(255,255,255,.05); color:#ececf8; font-size:.78rem; font-weight:600; padding:.75rem 1.1rem; }
.arena-ghost:hover { background:rgba(255,255,255,.1); }
.arena-icon-btn { display:grid; place-items:center; height:2rem; min-width:2rem; border-radius:.6rem; color:#d4d4e2; background:rgba(255,255,255,.05); font-size:.68rem; font-weight:700; }
.arena-icon-btn:hover { background:rgba(255,255,255,.13); }
.arena-select { background:rgba(8,9,16,.8); border:1px solid rgba(255,255,255,.12); border-radius:.55rem; color:#e7e7f3; font-size:.68rem; padding:.32rem .45rem; }
.arena-buy { border-radius:.6rem; background:linear-gradient(90deg,#8b5cf6,#22d3ee); color:#05050a; font-size:.68rem; font-weight:800; padding:.42rem .7rem; white-space:nowrap; }
.arena-buy:hover:not(:disabled) { filter:brightness(1.08); }
.arena-buy:disabled { opacity:.42; background:rgba(255,255,255,.14); color:#c9c9d8; }
.arena-hurt { position:absolute; inset:0; z-index:15; pointer-events:none; box-shadow:inset 0 0 120px 30px rgba(244,63,94,.75); animation:arenahurt .45s ease-out forwards; }
@keyframes arenahurt { from { opacity:1; } to { opacity:0; } }
.arena-banner { position:absolute; left:50%; top:17%; transform:translateX(-50%); text-align:center; white-space:nowrap; font-family:var(--font-display, Sora, sans-serif); font-size:clamp(1.6rem,4vw,2.8rem); font-weight:800; letter-spacing:.12em; color:#eafcff; text-shadow:0 0 28px rgba(34,211,238,.9), 0 2px 0 rgba(0,0,0,.6); animation:arenabanner 2.3s ease both; }
.arena-banner.boss { color:#ffe4e6; text-shadow:0 0 30px rgba(244,63,94,.95); }
.arena-banner span { display:block; margin-top:.2rem; font-size:.36em; letter-spacing:.24em; color:#fda4af; }
@keyframes arenabanner { 0% { opacity:0; transform:translate(-50%,10px) scale(.94); } 14% { opacity:1; transform:translate(-50%,0) scale(1); } 80% { opacity:1; } 100% { opacity:0; transform:translate(-50%,-8px); } }
.arena-touch { display:none; position:absolute; inset:auto 0 0 0; z-index:20; justify-content:space-between; align-items:flex-end; padding:.9rem; pointer-events:none; }
@media (hover: none), (pointer: coarse) { .arena-touch { display:flex; } }
.arena-dpad { display:grid; grid-template-columns:repeat(3, 2.7rem); grid-template-rows:repeat(3, 2.7rem); gap:.3rem; pointer-events:auto; }
.arena-tbtn { display:flex; align-items:center; justify-content:center; gap:.25rem; border-radius:999px; border:1px solid rgba(255,255,255,.22); background:rgba(8,9,18,.64); color:#fff; font-size:.66rem; font-weight:700; backdrop-filter:blur(8px); -webkit-backdrop-filter:blur(8px); touch-action:none; user-select:none; -webkit-user-select:none; }
.arena-tbtn:active { background:rgba(34,211,238,.38); }
.arena-actions { display:flex; align-items:flex-end; gap:.4rem; pointer-events:auto; }
.arena-tbtn.attack { width:4.4rem; height:4.4rem; flex-direction:column; background:rgba(139,92,246,.6); }
.arena-tbtn.ult { width:3.3rem; height:3.3rem; background:rgba(34,211,238,.35); }
.arena-tbtn.ult.ready { background:rgba(34,211,238,.75); color:#04121a; box-shadow:0 0 22px rgba(34,211,238,.8); }
.arena-tbtn.dash { width:3.3rem; height:3.3rem; background:rgba(244,114,182,.35); }
`;

const KEY_HELP: [string, string][] = [
  ["W A S D / arrows", "Move your runner"],
  ["J / Space / click", "Blade slash (chain hits for more damage)"],
  ["K / Shift", "Dash with brief protection"],
  ["L / Q", "Nova ultimate when the energy bar is full"],
  ["Esc / P", "Pause"],
];

export default function ArenaGame({ signedIn }: { signedIn: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const handleRef = useRef<ArenaHandle | null>(null);
  const stateRef = useRef<ArenaState>(ARENA_DEFAULT_STATE);
  const phaseRef = useRef<Phase>("ready");

  const [phase, setPhase] = useState<Phase>("ready");
  const [hud, setHud] = useState<ArenaHud>({ hp: 100, maxHp: 100, energy: 0, wave: 0, score: 0, combo: 0, enemies: 0, dashPct: 100 });
  const [state, setState] = useState<ArenaState>(ARENA_DEFAULT_STATE);
  const [loaded, setLoaded] = useState(false);
  const [quality, setQuality] = useState<ArenaQuality>("high");
  const [muted, setMuted] = useState(false);
  const [banner, setBanner] = useState<{ text: string; boss: boolean; n: number } | null>(null);
  const [overResult, setOverResult] = useState<(ArenaResult & { coresEarned?: number }) | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveMsg, setSaveMsg] = useState("");
  const [buying, setBuying] = useState("");
  const [notice, setNotice] = useState("");
  const [hurtKey, setHurtKey] = useState(0);

  useEffect(() => {
    stateRef.current = state;
    handleRef.current?.setUpgrades(state.upgrades);
  }, [state]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    handleRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    let dead = false;
    fetch("/api/arena/state", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!dead && data?.ok && data.state) setState(data.state as ArenaState);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!dead) setLoaded(true);
      });
    return () => {
      dead = true;
    };
  }, []);

  useEffect(() => {
    if (!banner) return;
    const timer = window.setTimeout(() => setBanner(null), 2300);
    return () => window.clearTimeout(timer);
  }, [banner]);

  const submitRun = useCallback(async (result: ArenaResult) => {
    setPhase("over");
    setOverResult(result);
    setSaveStatus("saving");
    setSaveMsg("");
    try {
      const res = await fetch("/api/arena/state", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "run", score: result.score, wave: result.wave, kills: result.kills }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; state?: ArenaState; run?: { coresEarned?: number } };
      if (!res.ok) throw new Error(data.error || "Could not save this run.");
      if (data.state) setState(data.state);
      setOverResult({ ...result, coresEarned: data.run?.coresEarned ?? result.cores });
      setSaveStatus("saved");
    } catch (error) {
      setSaveStatus("error");
      setSaveMsg(error instanceof Error ? error.message : "Could not save this run.");
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const coarse =
      typeof window !== "undefined" &&
      (window.matchMedia?.("(pointer: coarse)").matches || (navigator.hardwareConcurrency ?? 8) <= 4);
    const initialQuality: ArenaQuality = coarse ? "medium" : "high";
    setQuality(initialQuality);

    const handle = createArena(canvas, {
      quality: initialQuality,
      muted: false,
      upgrades: stateRef.current.upgrades,
      onHud: (next) => setHud(next),
      onWave: (wave, boss) => setBanner({ text: boss ? `BOSS WAVE ${wave}` : `WAVE ${wave}`, boss, n: Date.now() }),
      onOver: (result) => {
        void submitRun(result);
      },
      onPauseChange: (paused) => setPhase(paused ? "paused" : "playing"),
      onHurt: () => setHurtKey((value) => value + 1),
    });
    handleRef.current = handle;
    handle.setUpgrades(stateRef.current.upgrades);

    return () => {
      handle.dispose();
      handleRef.current = null;
    };
  }, [submitRun]);

  function startRun() {
    setNotice("");
    setOverResult(null);
    setSaveStatus("idle");
    setSaveMsg("");
    setBanner(null);
    handleRef.current?.start();
    setPhase("playing");
  }

  function togglePause() {
    if (phaseRef.current === "playing" || phaseRef.current === "paused") handleRef.current?.togglePause();
  }

  function changeQuality(next: ArenaQuality) {
    setQuality(next);
    handleRef.current?.setQuality(next);
  }

  async function buyUpgrade(key: ArenaUpgradeKey) {
    if (buying || phaseRef.current === "playing" || phaseRef.current === "paused") return;
    setBuying(key);
    setNotice("");
    try {
      const res = await fetch("/api/arena/state", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "upgrade", key }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; state?: ArenaState };
      if (!res.ok) throw new Error(data.error || "Could not buy this upgrade.");
      if (data.state) setState(data.state);
      setNotice(`${arenaUpgradeLabel(key)} upgraded. It applies from your next run.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not buy this upgrade.");
    } finally {
      setBuying("");
    }
  }

  function touchProps(action: ArenaTouchAction) {
    return {
      tabIndex: -1,
      onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
        event.preventDefault();
        event.currentTarget.blur();
        handleRef.current?.touch(action, true);
      },
      onPointerUp: (event: React.PointerEvent<HTMLButtonElement>) => {
        event.preventDefault();
        handleRef.current?.touch(action, false);
      },
      onPointerLeave: () => handleRef.current?.touch(action, false),
      onPointerCancel: () => handleRef.current?.touch(action, false),
    };
  }

  const inRun = phase === "playing" || phase === "paused";
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const upgradingLocked = phase === "playing" || phase === "paused";

  return (
    <div className="pb-12" data-testid="arena-page">
      <style>{ARENA_CSS}</style>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
        <Link href="/worlds" className="inline-flex items-center gap-1.5 text-[0.72rem] text-[#a6a6b8] hover:text-white">
          <ArrowLeft size={13} /> Miraveil Worlds
        </Link>
        <span className="chip">
          <Sparkles size={11} /> Original Miraveil game · Babylon.js 3D
        </span>
      </div>

      <header className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Miraveil Arcade · WebGL2</p>
          <h1 className="display mt-1 text-4xl leading-[0.95] sm:text-5xl">
            NEON <span className="serif text-gradient">ARENA</span>
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#a6a6b8]">
            An original Babylon.js combat game. Dash across a floating neon arena, chain blade slashes, charge the Nova
            ultimate and hold the line against waves of Shade drones and the Overseer boss.
          </p>
        </div>
        <div className="flex gap-2.5">
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-center">
            <p className="text-[0.6rem] font-bold uppercase tracking-[0.16em] text-[#8b8b9e]">Best score</p>
            <p className="display text-xl text-white" data-testid="arena-best-score">
              {state.bestScore.toLocaleString()}
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-center">
            <p className="text-[0.6rem] font-bold uppercase tracking-[0.16em] text-[#8b8b9e]">Best wave</p>
            <p className="display text-xl text-white" data-testid="arena-best-wave">
              {state.bestWave}
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-center">
            <p className="text-[0.6rem] font-bold uppercase tracking-[0.16em] text-[#8b8b9e]">Cores</p>
            <p className="display text-xl text-cyan-200" data-testid="arena-cores">
              {state.cores}
            </p>
          </div>
        </div>
      </header>

      <section
        className="relative mt-5 overflow-hidden rounded-3xl border border-cyan-300/20 bg-black shadow-[0_40px_120px_-50px_rgba(34,211,238,0.55)]"
        data-testid="arena-shell"
      >
        <div className="relative aspect-video w-full">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            data-testid="arena-canvas"
            aria-label="Neon Arena 3D game view"
            className="block h-full w-full touch-none outline-none"
            onClick={() => {
              if (phaseRef.current === "playing") handleRef.current?.touch("attack", true);
            }}
          />

          {hurtKey > 0 && <div key={hurtKey} className="arena-hurt" aria-hidden="true" />}

          {inRun && (
            <div className="pointer-events-none absolute inset-0 z-10 p-3 sm:p-4" data-testid="arena-hud">
              <div className="flex items-start justify-between gap-2">
                <div className="w-[min(52%,340px)] space-y-2 rounded-2xl border border-white/10 bg-black/50 p-3 backdrop-blur-md">
                  <div>
                    <div className="flex justify-between text-[10px] font-bold uppercase tracking-[0.16em] text-pink-200">
                      <span>
                        <Heart size={10} className="mr-1 inline" />
                        HP
                      </span>
                      <span data-testid="arena-hp">
                        {hud.hp} / {hud.maxHp}
                      </span>
                    </div>
                    <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-rose-500 to-pink-300 transition-[width] duration-150"
                        style={{ width: `${hpPct}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] font-bold uppercase tracking-[0.16em] text-cyan-200">
                      <span>
                        <Zap size={10} className="mr-1 inline" />
                        Nova energy
                      </span>
                      <span data-testid="arena-energy">
                        {hud.energy}%{hud.energy >= 100 ? " · READY (L / Q)" : ""}
                      </span>
                    </div>
                    <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-400 transition-[width] duration-150"
                        style={{ width: `${hud.energy}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-zinc-200">
                    <span>
                      Wave <b className="text-white" data-testid="arena-wave">{hud.wave}</b>
                    </span>
                    <span>
                      Score <b className="text-white" data-testid="arena-score">{hud.score}</b>
                    </span>
                    <span>
                      Foes <b className="text-white" data-testid="arena-enemies">{hud.enemies}</b>
                    </span>
                    <span>
                      Dash <b className="text-white">{hud.dashPct}%</b>
                    </span>
                    {hud.combo > 1 && <span className="text-pink-300">Chain ×{hud.combo}</span>}
                  </div>
                </div>
                <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-white/10 bg-black/50 p-1.5 backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => setMuted((value) => !value)}
                    aria-label={muted ? "Unmute game sound" : "Mute game sound"}
                    aria-pressed={muted}
                    className="arena-icon-btn"
                    data-testid="arena-mute"
                  >
                    {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                  </button>
                  <select
                    aria-label="Graphics quality"
                    className="arena-select"
                    data-testid="arena-hud-quality"
                    value={quality}
                    onChange={(event) => changeQuality(event.target.value as ArenaQuality)}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                  <button type="button" onClick={togglePause} className="arena-icon-btn" aria-label="Pause or resume" data-testid="arena-pause">
                    {phase === "paused" ? "▶" : "II"}
                  </button>
                </div>
              </div>
              {banner && (
                <div key={banner.n} className={`arena-banner ${banner.boss ? "boss" : ""}`} data-testid="arena-banner">
                  {banner.text}
                  {banner.boss ? <span>OVERSEER INCOMING</span> : null}
                </div>
              )}
            </div>
          )}

          {phase === "playing" && (
            <div className="arena-touch" data-testid="arena-touch">
              <div className="arena-dpad">
                <button type="button" {...touchProps("up")} className="arena-tbtn col-start-2 row-start-1" aria-label="Move up" data-testid="arena-touch-up">
                  <ChevronUp size={18} />
                </button>
                <button type="button" {...touchProps("left")} className="arena-tbtn col-start-1 row-start-2" aria-label="Move left" data-testid="arena-touch-left">
                  <ChevronLeft size={18} />
                </button>
                <button type="button" {...touchProps("right")} className="arena-tbtn col-start-3 row-start-2" aria-label="Move right" data-testid="arena-touch-right">
                  <ChevronRight size={18} />
                </button>
                <button type="button" {...touchProps("down")} className="arena-tbtn col-start-2 row-start-3" aria-label="Move down" data-testid="arena-touch-down">
                  <ChevronDown size={18} />
                </button>
              </div>
              <div className="arena-actions">
                <button
                  type="button"
                  {...touchProps("ult")}
                  className={`arena-tbtn ult ${hud.energy >= 100 ? "ready" : ""}`}
                  aria-label="Nova ultimate"
                  data-testid="arena-touch-ult"
                >
                  Nova
                </button>
                <button type="button" {...touchProps("dash")} className="arena-tbtn dash" aria-label="Dash" data-testid="arena-touch-dash">
                  Dash
                </button>
                <button type="button" {...touchProps("attack")} className="arena-tbtn attack" aria-label="Slash" data-testid="arena-touch-attack">
                  <Swords size={18} /> Slash
                </button>
              </div>
            </div>
          )}

          {phase === "ready" && (
            <div
              className="absolute inset-0 z-20 flex items-center justify-center bg-[radial-gradient(ellipse_at_center,rgba(6,5,16,0.35),rgba(4,3,10,0.88))] p-4 text-center"
              data-testid="arena-ready"
            >
              <div className="max-w-xl">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/30 bg-cyan-400/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-100">
                  <Swords size={11} /> Babylon.js · WebGL2
                </span>
                <h2 className="display mt-3 text-3xl leading-[0.95] text-white sm:text-4xl">
                  Step into the <span className="serif text-gradient">Neon Arena</span>
                </h2>
                <p className="mx-auto mt-2 max-w-md text-[0.8rem] leading-relaxed text-zinc-300">
                  Cut down Shade drones, chain hits to raise your damage, dash through attacks and unleash Nova when the
                  cyan bar fills.
                </p>
                <div className="mx-auto mt-4 grid max-w-lg gap-1.5 rounded-2xl border border-white/10 bg-black/40 p-3 text-left text-[0.68rem] text-zinc-300 sm:grid-cols-2">
                  {KEY_HELP.map(([keys, text]) => (
                    <p key={keys} className="flex gap-2">
                      <kbd className="shrink-0 rounded border border-white/15 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[0.6rem] text-cyan-100">{keys}</kbd>
                      <span>{text}</span>
                    </p>
                  ))}
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button type="button" onClick={startRun} className="arena-cta" data-testid="arena-start">
                    <Swords size={15} /> Enter arena
                  </button>
                  <button
                    type="button"
                    onClick={() => changeQuality(quality === "high" ? "medium" : quality === "medium" ? "low" : "high")}
                    className="arena-ghost"
                    data-testid="arena-ready-quality"
                  >
                    <Shield size={13} /> Graphics: {quality}
                  </button>
                </div>
                <p className="mt-3 text-[0.68rem] text-zinc-400">
                  Best score {state.bestScore.toLocaleString()} · Best wave {state.bestWave} · Tap the canvas on a phone to
                  slash; touch sticks appear in play.
                </p>
              </div>
            </div>
          )}

          {phase === "paused" && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/65 p-4 text-center backdrop-blur-sm" data-testid="arena-paused">
              <div>
                <p className="eyebrow">Paused</p>
                <h2 className="display mt-1 text-3xl text-white">Take a breath</h2>
                <p className="mt-2 text-[0.78rem] text-zinc-400">The arena waits. Press Esc or P to jump back in.</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                  <button type="button" onClick={togglePause} className="arena-cta" data-testid="arena-resume">
                    Resume run
                  </button>
                  <button type="button" onClick={startRun} className="arena-ghost" data-testid="arena-restart-paused">
                    <RotateCcw size={13} /> Restart run
                  </button>
                </div>
              </div>
            </div>
          )}

          {phase === "over" && overResult && (
            <div
              className="absolute inset-0 z-20 flex items-center justify-center bg-[radial-gradient(ellipse_at_center,rgba(20,6,20,0.55),rgba(4,3,10,0.92))] p-4 text-center"
              data-testid="arena-over"
            >
              <div className="max-w-md">
                <p className="eyebrow text-rose-200">Run complete</p>
                <h2 className="display mt-1 text-3xl text-white sm:text-4xl">
                  The arena <span className="serif text-gradient">remembers</span>
                </h2>
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    ["Score", overResult.score.toLocaleString(), "arena-final-score"],
                    ["Wave", String(overResult.wave), "arena-final-wave"],
                    ["Kills", String(overResult.kills), "arena-final-kills"],
                    ["Cores", `+${overResult.coresEarned ?? overResult.cores}`, "arena-final-cores"],
                  ].map(([label, value, testid]) => (
                    <div key={label} className="rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2">
                      <p className="text-[0.58rem] font-bold uppercase tracking-[0.14em] text-zinc-400">{label}</p>
                      <p className="display text-lg text-white" data-testid={testid}>
                        {value}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="mt-3 min-h-[1.1rem] text-[0.7rem] text-zinc-300" data-testid="arena-save-status" role="status">
                  {saveStatus === "saving"
                    ? "Saving your run to your account…"
                    : saveStatus === "saved"
                      ? "Saved to your account. Spend cores on upgrades below."
                      : saveStatus === "error"
                        ? `Not saved: ${saveMsg}`
                        : ""}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                  <button type="button" onClick={startRun} className="arena-cta" data-testid="arena-restart">
                    <RotateCcw size={15} /> Play again
                  </button>
                  <span className="arena-ghost cursor-default">
                    <Crosshair size={13} /> Upgrades are below
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
        <section className="panel p-5 sm:p-6">
          <p className="eyebrow">How to play</p>
          <h2 className="display mt-1 text-xl text-white">Pilot the arena</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {KEY_HELP.map(([keys, text]) => (
              <p key={keys} className="flex items-start gap-2 text-[0.78rem] leading-relaxed text-[#c9c9d8]">
                <kbd className="mt-0.5 shrink-0 rounded border border-white/15 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[0.62rem] text-cyan-100">{keys}</kbd>
                <span>{text}</span>
              </p>
            ))}
          </div>
          <div className="mt-4 rounded-xl border border-cyan-300/15 bg-cyan-400/[0.05] p-3.5 text-[0.74rem] leading-relaxed text-[#b9c8d6]">
            <p className="mb-1 flex items-center gap-1.5 text-[0.68rem] font-bold uppercase tracking-[0.14em] text-cyan-200">
              <Shield size={12} /> What is real
            </p>
            <p>
              Built with <b className="text-white">Babylon.js</b> on WebGL2: the scene, lights, shadows, glow, models,
              textures, health bars, effects and sound are generated in code for Miraveil — no external asset packs.
              Low, Medium and High change resolution, glow and shadows live; the models stay the same.
            </p>
            <p className="mt-1.5">
              This is a <b className="text-white">single-player</b> game. There is no live multiplayer, no shared
              leaderboard and no daily event yet. Your score is reported by this browser and saved to your account;
              upgrades and core costs are checked on the server. Sign in to keep progress.
            </p>
            {!signedIn && (
              <p className="mt-1.5 text-amber-200">
                You are not signed in, so runs cannot be saved.{" "}
                <Link href="/login?next=%2Farena" className="underline">
                  Sign in
                </Link>
                .
              </p>
            )}
          </div>
        </section>

        <section className="panel p-5 sm:p-6" data-testid="arena-progress">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="eyebrow">Pilot record</p>
              <h2 className="display mt-1 text-xl text-white">Progress &amp; upgrades</h2>
            </div>
            <select
              aria-label="Graphics quality"
              className="arena-select"
              data-testid="arena-quality"
              value={quality}
              onChange={(event) => changeQuality(event.target.value as ArenaQuality)}
              disabled={inRun}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[
              ["Runs", state.totalRuns],
              ["Kills", state.totalKills.toLocaleString()],
              ["Cores", state.cores],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-2 py-2">
                <p className="text-[0.56rem] font-bold uppercase tracking-[0.14em] text-[#8b8b9e]">{label}</p>
                <p className="text-sm font-semibold text-white">{value}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 space-y-2.5">
            {ARENA_UPGRADE_KEYS.map((key) => {
              const level = state.upgrades[key];
              const maxed = level >= ARENA_MAX_LEVEL;
              const cost = arenaUpgradeCost(level);
              const afford = state.cores >= cost;
              const disabled = maxed || !afford || Boolean(buying) || upgradingLocked;
              return (
                <div key={key} className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3" data-testid={`arena-upgrade-row-${key}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[0.78rem] font-semibold text-white">
                        {arenaUpgradeLabel(key)} <span className="text-[0.62rem] text-zinc-500">Lv {level}/{ARENA_MAX_LEVEL}</span>
                      </p>
                      <p className="mt-0.5 text-[0.68rem] text-zinc-400">{arenaUpgradeBlurb(key, level)}</p>
                    </div>
                    <button
                      type="button"
                      className="arena-buy"
                      disabled={disabled}
                      onClick={() => void buyUpgrade(key)}
                      data-testid={`arena-upgrade-${key}`}
                      title={
                        maxed
                          ? "Top level reached"
                          : upgradingLocked
                            ? "Buy upgrades between runs"
                            : !afford
                              ? `Needs ${cost} cores`
                              : `Buy for ${cost} cores`
                      }
                    >
                      {maxed ? "Maxed" : buying === key ? "Buying…" : `${cost} cores`}
                    </button>
                  </div>
                  <div className="mt-2 flex gap-1">
                    {Array.from({ length: ARENA_MAX_LEVEL }).map((_, index) => (
                      <span
                        key={index}
                        className={`h-1.5 flex-1 rounded-full ${index < level ? "bg-gradient-to-r from-cyan-300 to-violet-400" : "bg-white/10"}`}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 min-h-[1rem] text-[0.68rem] text-zinc-400" data-testid="arena-notice" role="status">
            {notice || (!loaded ? "Loading your progress…" : upgradingLocked ? "Finish the run to change upgrades." : "Upgrades apply from your next run.")}
          </p>
        </section>
      </div>
    </div>
  );
}
