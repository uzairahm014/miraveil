"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { Poi } from "./city-types";
import { DISTRICTS } from "./defs";
import { WorldEngine } from "./engine";
import Joystick from "./Joystick";
import NpcPanel from "./NpcPanel";
import { emptyProgress, npcById, type NpcPrompt, type NpcProgress } from "./npc-data";
import { allMissionsDone, normalizeDaily, todayKey } from "./missions";
import { DailyPanel, Minimap, PoiPanel, SettingsPanel } from "./panels";
import { useWorldSave } from "./useWorldSave";
import {
  QUALITY_INFO,
  WORLD_CHARACTERS,
  type DistrictId,
  type QualityLevel,
  type WorldEvent,
  type WorldHud,
  type WorldSave,
  type WorldSettings,
} from "./types";

type Mode = "intro" | "loading" | "ready";
type Toast = { id: number; text: string };

/**
 * Full-screen 3D district shell shared by every playable district. The
 * district definition (lib/defs.ts) supplies copy, bounds, scene and palette;
 * useWorldSave owns persistence; this component wires the engine events to the
 * HUD, drawers and touch controls.
 */
export default function WorldClient({ district }: { district: DistrictId }) {
  const def = DISTRICTS[district];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<WorldEngine | null>(null);
  const modeRef = useRef<Mode>("intro");
  const switchingRef = useRef<string | null>(null);
  const [switching, setSwitching] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const toastTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const toastSeq = useRef(0);

  const { save, saveRef, booted, status: saveState, applySave, flushSave, bumpMission } = useWorldSave(def);

  const [portalReady, setPortalReady] = useState(false);
  const [mode, setMode] = useState<Mode>("intro");
  const [progress, setProgress] = useState(0);
  const [label, setLabel] = useState("Preparing the district…");
  const [hud, setHud] = useState<WorldHud>({ fps: 0, x: def.spawn.x, z: def.spawn.z, facing: Math.PI, speed: 0, shardCount: 0, nearPoiId: null, cinematic: false, interior: null });
  const [pois, setPois] = useState<Poi[]>([]);
  const [shardMarks, setShardMarks] = useState<{ id: number; x: number; z: number }[]>([]);
  const [nearPoi, setNearPoi] = useState<Poi | null>(null);
  const [nearNpc, setNearNpc] = useState<NpcPrompt | null>(null);
  const [npcOpen, setNpcOpen] = useState<string | null>(null);
  const [interior, setInterior] = useState<string | null>(null);
  const [panel, setPanel] = useState<Poi | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dailyOpen, setDailyOpen] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [introQuality, setIntroQuality] = useState<QualityLevel>("high");
  const [introSound, setIntroSound] = useState(true);

  const panelRef = useRef<Poi | null>(null);
  const settingsRef = useRef(false);
  const dailyRef = useRef(false);
  const photoRef = useRef<string | null>(null);
  const npcRef = useRef<string | null>(null);
  panelRef.current = panel;
  settingsRef.current = settingsOpen;
  dailyRef.current = dailyOpen;
  photoRef.current = photo;
  npcRef.current = npcOpen;

  const overlayOpen = Boolean(panel || settingsOpen || dailyOpen || photo || npcOpen);

  const pushToast = useCallback((text: string) => {
    const id = ++toastSeq.current;
    setToasts((prev) => [...prev.slice(-2), { id, text }]);
    const timer = setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
    toastTimers.current.push(timer);
  }, []);

  /* intro quality/sound follow the loaded save until the world starts */
  useEffect(() => {
    if (mode !== "intro") return;
    setIntroQuality(save.settings.quality);
    setIntroSound(save.settings.soundOn);
  }, [mode, save.settings.quality, save.settings.soundOn]);

  useEffect(() => {
    if (!booted) return;
    setHud((h) => ({ ...h, shardCount: saveRef.current.shards.length }));
  }, [booted, saveRef]);

  // The world is full-screen: mount it on <body> so the site shell never shows through.
  useEffect(() => {
    setPortalReady(true);
  }, []);

  // One owner for pause: the engine is paused whenever any overlay is open.
  useEffect(() => {
    engineRef.current?.setPaused(overlayOpen);
  }, [overlayOpen]);

  /* ---------------------------------------------------------------- */
  /* panel handlers                                                    */
  /* ---------------------------------------------------------------- */

  const openPanel = useCallback(
    (poi: Poi) => {
      setSettingsOpen(false);
      setDailyOpen(false);
      setNpcOpen(null);
      setPanel(poi);
      engineRef.current?.markVisited(poi.id);
      const prev = saveRef.current;
      if (!prev.visited.includes(poi.id)) {
        applySave({ visited: [...prev.visited, poi.id] });
        bumpMission("visit", 1);
      }
    },
    [applySave, bumpMission, saveRef],
  );

  const closePanel = useCallback(() => setPanel(null), []);
  const closeNpc = useCallback(() => setNpcOpen(null), []);
  const openSettings = useCallback(() => {
    setPanel(null);
    setDailyOpen(false);
    setNpcOpen(null);
    setSettingsOpen(true);
  }, []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const openDaily = useCallback(() => {
    setPanel(null);
    setSettingsOpen(false);
    setNpcOpen(null);
    setDailyOpen(true);
  }, []);
  const closeDaily = useCallback(() => setDailyOpen(false), []);

  const saveNpc = useCallback(
    (npcId: string, next: NpcProgress, mission: "talk" | null) => {
      const prev = saveRef.current;
      applySave({ npcs: { ...prev.npcs, [npcId]: next } });
      if (mission === "talk") bumpMission("npc", 1);
    },
    [applySave, bumpMission, saveRef],
  );

  const takePhoto = useCallback(() => {
    const data = engineRef.current?.capturePhoto();
    if (!data) {
      pushToast("Could not capture the scene on this device.");
      return;
    }
    setPhoto(data);
    const prev = saveRef.current;
    applySave({ photoCount: prev.photoCount + 1 });
    bumpMission("photo", 1);
  }, [applySave, bumpMission, pushToast, saveRef]);

  const closePhoto = useCallback(() => setPhoto(null), []);

  const claimDaily = useCallback(async () => {
    const cur = saveRef.current;
    const today = todayKey();
    const daily = normalizeDaily(cur.daily, today);
    if (daily.claimed) {
      pushToast("Today's badge is already claimed. New missions arrive tomorrow.");
      return;
    }
    if (!allMissionsDone(def.id, daily)) {
      pushToast("Finish all three missions first.");
      return;
    }
    if (claiming) return;
    setClaiming(true);
    try {
      // Sync today's progress first, then let the server verify and record the claim once per day.
      const saveRes = await fetch("/api/worlds/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ world: def.id, save: { ...cur, daily } }),
      });
      if (!saveRes.ok) throw new Error(saveRes.status === 401 ? "Sign in again to claim your badge." : "Could not reach the server. Try again.");
      const res = await fetch("/api/worlds/daily", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ world: def.id, date: today }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; badges?: number; already?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || "Could not claim the badge. Try again.");
      const badges = typeof data.badges === "number" ? data.badges : cur.badges + 1;
      applySave({ badges, daily: { ...daily, claimed: true } });
      const gained = Math.max(0, badges - cur.badges) || 1;
      pushToast(data.already ? "Today's badge was already claimed · missions reset tomorrow" : `Daily badge claimed · +${gained} aura badge`);
    } catch (error) {
      pushToast(error instanceof Error ? error.message : "Could not claim the badge. Try again.");
    } finally {
      setClaiming(false);
    }
  }, [applySave, claiming, def.id, pushToast, saveRef]);

  /* ---------------------------------------------------------------- */
  /* engine events                                                     */
  /* ---------------------------------------------------------------- */

  const handleEvent = (event: WorldEvent) => {
    switch (event.type) {
      case "loading": {
        setProgress(event.progress);
        setLabel(event.label);
        if (modeRef.current !== "ready" && event.progress >= 1) setProgress(1);
        break;
      }
      case "ready": {
        const eng = engineRef.current;
        if (modeRef.current !== "ready") {
          modeRef.current = "ready";
          setMode("ready");
          eng?.start();
          const s = saveRef.current.settings;
          if (s.soundOn) eng?.startAudio(s.volume);
          if (eng) {
            setPois(eng.getPois());
            setShardMarks(eng.getShardPositions());
          }
          pushToast(def.welcome);
        } else if (switchingRef.current) {
          const snap = eng?.getSnapshot();
          if (snap?.characterId && snap.characterId !== saveRef.current.characterId) {
            applySave({ characterId: snap.characterId }, false);
          }
          pushToast(`Now wearing ${switchingRef.current}`);
          switchingRef.current = null;
          setSwitching(null);
        }
        break;
      }
      case "hud": {
        setHud(event.hud);
        break;
      }
      case "toast": {
        pushToast(event.text);
        break;
      }
      case "poi": {
        setNearPoi(event.poi);
        break;
      }
      case "interact": {
        openPanel(event.poi);
        break;
      }
      case "shard": {
        const shards = engineRef.current?.getShards() ?? [...new Set([...saveRef.current.shards, event.id])];
        applySave({ shards });
        bumpMission("shard", 1);
        const noun = `${def.shardNoun[0].toUpperCase()}${def.shardNoun.slice(1)}`;
        pushToast(`${noun} recovered · ${event.count}/${def.shardCount}`);
        if (event.count >= def.shardCount) pushToast(def.shardComplete);
        break;
      }
      case "camera": {
        applySave({ settings: { ...saveRef.current.settings, cameraMode: event.mode } }, false);
        pushToast(event.mode === "first" ? "First-person camera" : "Third-person camera");
        break;
      }
      case "npc": {
        setNearNpc(event.npc);
        break;
      }
      case "talk": {
        setPanel(null);
        setSettingsOpen(false);
        setDailyOpen(false);
        setNpcOpen(event.npcId);
        break;
      }
      case "interior": {
        setInterior(event.name);
        break;
      }
      case "error": {
        pushToast(event.message);
        break;
      }
      default:
        break;
    }
  };
  const handleEventRef = useRef(handleEvent);
  handleEventRef.current = handleEvent;

  /* ---------------------------------------------------------------- */
  /* enter world + lifecycle                                           */
  /* ---------------------------------------------------------------- */

  const enterWorld = () => {
    const canvas = canvasRef.current;
    if (!canvas || engineRef.current) return;
    const settings: WorldSettings = { ...saveRef.current.settings, quality: introQuality, soundOn: introSound };
    saveRef.current = { ...saveRef.current, settings };
    applySave({ settings }, false);
    modeRef.current = "loading";
    setMode("loading");
    setProgress(0.03);
    setLabel(def.loadingLabel);
    try {
      engineRef.current = new WorldEngine(canvas, saveRef.current, (event) => handleEventRef.current(event), def);
      // Debug handle for QA only when the page is opened with ?debug=1; removed when the world closes.
      if (new URLSearchParams(window.location.search).has("debug")) {
        (window as unknown as { __mvWorld?: WorldEngine }).__mvWorld = engineRef.current;
      }
    } catch (error) {
      pushToast(`This browser could not start WebGL: ${error instanceof Error ? error.message : "unknown error"}`);
      modeRef.current = "intro";
      setMode("intro");
    }
  };

  const changeSettings = (patch: Partial<WorldSettings>) => {
    const next: WorldSettings = { ...saveRef.current.settings, ...patch };
    applySave({ settings: next });
    engineRef.current?.setSettings(next);
  };

  const updateFromPanel = (patch: Partial<WorldSave>) => {
    if (patch.furniture) {
      engineRef.current?.setFurniture(patch.furniture);
    }
    if (patch.characterId && patch.characterId !== saveRef.current.characterId) {
      const option = WORLD_CHARACTERS.find((c) => c.id === patch.characterId);
      switchingRef.current = option?.name ?? null;
      setSwitching(switchingRef.current);
      applySave(patch);
      void engineRef.current?.setCharacter(patch.characterId);
      return;
    }
    applySave(patch);
  };

  const resetPosition = () => {
    engineRef.current?.warpToCenter();
    applySave({ x: def.center.x, z: def.center.z });
    pushToast(def.resetToast);
  };

  // Esc closes the topmost overlay.
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      if (photoRef.current) closePhoto();
      else if (settingsRef.current) closeSettings();
      else if (dailyRef.current) closeDaily();
      else if (npcRef.current) closeNpc();
      else if (panelRef.current) closePanel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeDaily, closeNpc, closePanel, closePhoto, closeSettings]);

  // Periodic + page-hide autosave.
  useEffect(() => {
    if (mode !== "ready") return;
    const persist = () => flushSave(engineRef.current?.getSnapshot() ?? null);
    const timer = setInterval(persist, 15000);
    const onHide = () => persist();
    const onVis = () => {
      if (document.visibilityState === "hidden") persist();
    };
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVis);
      persist();
    };
  }, [mode, flushSave]);

  // Dispose on unmount.
  useEffect(() => {
    return () => {
      for (const t of toastTimers.current) clearTimeout(t);
      toastTimers.current = [];
      engineRef.current?.dispose();
      engineRef.current = null;
      delete (window as unknown as { __mvWorld?: WorldEngine }).__mvWorld;
    };
  }, []);

  /* ---------------------------------------------------------------- */
  /* render                                                            */
  /* ---------------------------------------------------------------- */

  const resumeInfo = save.shards.length > 0 || save.playtimeSec > 30;
  const openNpc = npcOpen ? npcById(def.id, npcOpen) ?? null : null;
  const charName = WORLD_CHARACTERS.find((c) => c.id === save.characterId)?.name ?? WORLD_CHARACTERS[0].name;
  const dailyClaimable = !normalizeDaily(save.daily, todayKey()).claimed && allMissionsDone(def.id, normalizeDaily(save.daily, todayKey()));

  const world = (
    <div className="mvw-root" data-worlds-overlay={overlayOpen ? "open" : undefined}>
      <canvas ref={canvasRef} className="mvw-canvas" aria-label={def.canvasLabel} />

      {!booted && (
        <div className="mvw-loading">
          <div className="mvw-loading-inner">
            <div className="mvw-eyebrow">Miraveil Worlds</div>
            <h2>Opening {def.name}…</h2>
          </div>
        </div>
      )}

      {booted && mode === "intro" && (
        <div className="mvw-intro" style={{ "--mvw-bg": `url("${def.backdrop}")` } as CSSProperties}>
          <div className="mvw-intro-card">
            <div className="mvw-eyebrow">{def.eyebrow}</div>
            <h1>{def.name}</h1>
            <div className="mvw-jp">{def.jp}</div>
            <p>{def.intro}</p>
            {resumeInfo && (
              <div className="mvw-save-line">
                Resuming save · {save.shards.length}/{def.shardCount} {def.shardNoun.split(" ")[1] ?? "shard"}s · {Math.floor(save.playtimeSec / 60)} min played · {charName}
              </div>
            )}

            <h3 style={{ margin: "20px 0 4px", fontSize: 11, letterSpacing: "0.16em", textTransform: "uppercase", color: "#a9b4dd" }}>How to play</h3>
            <div className="mvw-controls-grid">
              <div><span>Move</span><span><span className="mvw-kbd">W</span> <span className="mvw-kbd">A</span> <span className="mvw-kbd">S</span> <span className="mvw-kbd">D</span> or arrows / touch stick</span></div>
              <div><span>Look around</span><span>Drag the scene · scroll to zoom</span></div>
              <div><span>Sprint</span><span><span className="mvw-kbd">Shift</span></span></div>
              <div><span>Jump</span><span><span className="mvw-kbd">Space</span></span></div>
              <div><span>Interact with a spot</span><span><span className="mvw-kbd">E</span></span></div>
              <div><span>Talk to a resident · step inside a shop</span><span><span className="mvw-kbd">E</span></span></div>
              <div><span>Switch camera · exit overlay</span><span><span className="mvw-kbd">C</span> · <span className="mvw-kbd">Esc</span></span></div>
            </div>

            <div style={{ marginTop: 18 }}>
              <div className="mvw-field-label"><span>Graphics for this device</span><span style={{ color: "#67e8f9" }}>{QUALITY_INFO[introQuality].label}</span></div>
              <div className="mvw-seg">
                {(["low", "medium", "high", "ultra"] as QualityLevel[]).map((q) => (
                  <button key={q} type="button" className={introQuality === q ? "on" : ""} onClick={() => setIntroQuality(q)}>
                    {QUALITY_INFO[q].label}
                  </button>
                ))}
              </div>
              <div className="mvw-field-note">{QUALITY_INFO[introQuality].note}. You can change this at any time in World Settings.</div>
            </div>

            <div className="mvw-enter-row">
              <button type="button" className="mvw-btn" onClick={enterWorld}>Enter {def.name} →</button>
              <button
                type="button"
                className="mvw-btn mvw-btn-ghost"
                onClick={() => setIntroSound((v) => !v)}
                aria-pressed={introSound}
              >
                Sound: {introSound ? "On" : "Off"}
              </button>
              <span className="mvw-enter-note">{def.introNote}<br />Avatar: {charName} — {def.avatarNote}</span>
            </div>
          </div>
        </div>
      )}

      {mode === "loading" && (
        <div className="mvw-loading">
          <div className="mvw-loading-inner">
            <div className="mvw-eyebrow">{def.loadingSub}</div>
            <h2>Loading the district</h2>
            <div className="mvw-progress" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.round(Math.max(4, progress * 100))}%` }} /></div>
            <small>{label} · {Math.round(progress * 100)}%</small>
          </div>
        </div>
      )}

      {mode === "ready" && (
        <>
          <header className="mvw-top">
            <div className="mvw-top-left">
              <Link href="/worlds" className="mvw-brand mvw-glass" onClick={() => flushSave(engineRef.current?.getSnapshot() ?? null)} title="Back to Miraveil Worlds">
                <span aria-hidden="true">←</span> Worlds <em>{def.name}</em>
              </Link>
              <span className="mvw-pill mvw-glass mvw-hide-sm"><i /> {def.timeline}</span>
              {hud.cinematic && <span className="mvw-pill mvw-glass cine"><i /> Cinematic camera</span>}
              {interior && (
                <span className="mvw-pill mvw-glass inner" data-testid="interior-pill">
                  <i /> Inside: {interior}
                </span>
              )}
            </div>
            <div className="mvw-top-right">
              <span className="mvw-pill mvw-glass" title={`${def.shardNoun[0].toUpperCase()}${def.shardNoun.slice(1)}s recovered`}>◆ {hud.shardCount}/{def.shardCount}</span>
              <span className="mvw-pill mvw-glass mvw-hide-sm" title="Frames per second">{hud.fps} FPS</span>
              <span className="mvw-pill mvw-glass mvw-hide-sm" title="Progress is saved automatically">
                {saveState === "saving" ? "Saving…" : saveState === "error" ? "Saved locally" : "Auto-save"}
              </span>
              <button type="button" className="mvw-icon-btn mvw-glass" data-testid="daily-open" title="Daily missions" aria-label="Daily missions" onClick={openDaily} style={{ position: "relative" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" /></svg>
                {dailyClaimable && <i style={{ position: "absolute", top: 6, right: 6, width: 8, height: 8, borderRadius: 999, background: "#f472b6", boxShadow: "0 0 10px #f472b6" }} />}
              </button>
              <button type="button" className="mvw-icon-btn mvw-glass" title="World settings" aria-label="World settings" onClick={openSettings}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1Z" /></svg>
              </button>
              <button type="button" className="mvw-icon-btn mvw-glass" title="Take photo" aria-label="Take photo" onClick={takePhoto}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13" r="3.4" /></svg>
              </button>
              <Link href="/worlds" className="mvw-icon-btn mvw-glass" title="Exit to Miraveil Worlds" aria-label="Exit to Miraveil Worlds" onClick={() => flushSave(engineRef.current?.getSnapshot() ?? null)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 17l-5-5 5-5" /><path d="M5 12h11" /></svg>
              </Link>
            </div>
          </header>

          {!interior && <Minimap hud={hud} pois={pois} visited={new Set(save.visited)} shards={save.shards} shardsAt={shardMarks} def={def} />}

          <div className="mvw-hint mvw-glass">
            <b>WASD</b> move · <b>Shift</b> sprint · <b>Space</b> jump · <b>E</b> interact · <b>C</b> camera · drag to look · scroll to zoom
          </div>

          {nearNpc && !overlayOpen && (
            <button type="button" className="mvw-prompt npc" data-testid="npc-prompt" onClick={() => engineRef.current?.requestInteract()}>
              <span className="mvw-kbd">E</span>
              <span>
                Talk to {nearNpc.name}
                <small>
                  {nearNpc.moving ? `On the way to ${nearNpc.place}` : `${nearNpc.role} · ${nearNpc.activity}`}
                </small>
              </span>
            </button>
          )}

          {nearPoi && !nearNpc && !overlayOpen && (
            <button type="button" className="mvw-prompt" data-testid="poi-prompt" onClick={() => engineRef.current?.requestInteract()}>
              <span className="mvw-kbd">E</span>
              <span>
                {nearPoi.title}
                <small>{nearPoi.subtitle}</small>
              </span>
            </button>
          )}

          {!overlayOpen && (
            <div className="mvw-dock" role="toolbar" aria-label="Game actions" data-testid="game-dock">
              <button
                type="button"
                className={`mvw-dock-btn${nearPoi || nearNpc ? " hot" : ""}`}
                data-testid="dock-interact"
                aria-label="Interact with the nearby place"
                onClick={() => engineRef.current?.requestInteract()}
              >
                <b>Interact</b>
                <span className="mvw-kbd">E</span>
              </button>
              <button type="button" className="mvw-dock-btn" data-testid="dock-jump" aria-label="Jump" onClick={() => engineRef.current?.requestJump()}>
                <b>Jump</b>
                <span className="mvw-kbd">Space</span>
              </button>
              <button
                type="button"
                className="mvw-dock-btn"
                data-testid="dock-sprint"
                aria-label="Hold to sprint"
                onPointerDown={(ev) => {
                  ev.currentTarget.classList.add("on");
                  engineRef.current?.setSprint(true);
                }}
                onPointerUp={(ev) => {
                  ev.currentTarget.classList.remove("on");
                  engineRef.current?.setSprint(false);
                }}
                onPointerCancel={(ev) => {
                  ev.currentTarget.classList.remove("on");
                  engineRef.current?.setSprint(false);
                }}
                onPointerLeave={(ev) => {
                  ev.currentTarget.classList.remove("on");
                  engineRef.current?.setSprint(false);
                }}
              >
                <b>Sprint</b>
                <span className="mvw-kbd">Shift</span>
              </button>
              <button
                type="button"
                className="mvw-dock-btn"
                data-testid="dock-camera"
                aria-label="Switch camera between third person and first person"
                onClick={() => engineRef.current?.toggleCameraMode()}
              >
                <b>Camera</b>
                <span className="mvw-kbd">C</span>
              </button>
              <button type="button" className="mvw-dock-btn" data-testid="dock-missions" aria-label="Daily missions" onClick={openDaily}>
                <b>Missions</b>
              </button>
              <button type="button" className="mvw-dock-btn" data-testid="dock-photo" aria-label="Take a photo" onClick={takePhoto}>
                <b>Photo</b>
              </button>
            </div>
          )}

          <div className="mvw-toasts" aria-live="polite">
            {toasts.map((t) => (
              <div key={t.id} className="mvw-toast mvw-glass">{t.text}</div>
            ))}
          </div>

          <div className="mvw-touch">
            <Joystick onMove={(x, y) => engineRef.current?.setMove(x, y)} />
            <div className="mvw-touch-btns">
              <button type="button" className="mvw-round" onPointerDown={() => engineRef.current?.requestInteract()} aria-label="Interact">Act</button>
              <button
                type="button"
                className="mvw-round"
                onPointerDown={(ev) => {
                  ev.currentTarget.classList.add("on");
                  engineRef.current?.setSprint(true);
                }}
                onPointerUp={(ev) => {
                  ev.currentTarget.classList.remove("on");
                  engineRef.current?.setSprint(false);
                }}
                onPointerCancel={(ev) => {
                  ev.currentTarget.classList.remove("on");
                  engineRef.current?.setSprint(false);
                }}
                onPointerLeave={(ev) => {
                  ev.currentTarget.classList.remove("on");
                  engineRef.current?.setSprint(false);
                }}
                aria-label="Hold to sprint"
              >
                Run
              </button>
              <button type="button" className="mvw-round jump" onPointerDown={() => engineRef.current?.requestJump()} aria-label="Jump">Jump</button>
            </div>
          </div>
        </>
      )}

      {panel && (
        <aside className="mvw-drawer" role="dialog" aria-label={panel.title}>
          <PoiPanel
            def={def}
            poi={panel}
            save={save}
            hud={hud}
            engine={engineRef.current}
            switching={switching}
            onClose={closePanel}
            onToast={pushToast}
            onUpdate={updateFromPanel}
            onPhoto={takePhoto}
            onOpenSettings={openSettings}
            onMission={bumpMission}
          />
        </aside>
      )}

      {openNpc && (
        <aside className="mvw-drawer" role="dialog" aria-label={openNpc.name}>
          <div data-testid="npc-panel">
            <NpcPanel
              def={def}
              npc={openNpc}
              progress={save.npcs[openNpc.id] ?? emptyProgress()}
              all={save.npcs}
              onClose={closeNpc}
              onToast={pushToast}
              onSave={saveNpc}
            />
          </div>
        </aside>
      )}

      {dailyOpen && (
        <aside className="mvw-drawer" role="dialog" aria-label="Daily missions">
          <DailyPanel def={def} save={save} claiming={claiming} onClose={closeDaily} onToast={pushToast} onClaim={claimDaily} />
        </aside>
      )}

      {settingsOpen && (
        <aside className="mvw-drawer" role="dialog" aria-label="World settings">
          <SettingsPanel
            def={def}
            settings={save.settings}
            save={save}
            saveState={saveState}
            onSettings={changeSettings}
            onClose={closeSettings}
            onSaveNow={() => {
              flushSave(engineRef.current?.getSnapshot() ?? null);
              pushToast("Progress saved");
            }}
            onResetPosition={resetPosition}
          />
        </aside>
      )}

      {photo && (
        <div className="mvw-modal" role="dialog" aria-label="Photo preview">
          <div style={{ width: "min(1000px, 100%)", display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <div>
                <div className="mvw-eyebrow">{def.photoEyebrow}</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: "#fff" }}>Your shot of the district</div>
              </div>
              <button type="button" className="mvw-icon-btn mvw-glass" onClick={closePhoto} aria-label="Close photo">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt={def.photoAlt} style={{ width: "100%", maxHeight: "72vh", objectFit: "contain", borderRadius: 16, border: "1px solid rgba(255,255,255,0.16)", background: "#05030d" }} />
            <div className="mvw-btn-row" style={{ marginTop: 0 }}>
              <a className="mvw-btn" href={photo} download={`${def.photoFilePrefix}-${Date.now()}.jpg`}>Download JPEG</a>
              <button type="button" className="mvw-btn mvw-btn-ghost" onClick={closePhoto}>Back to the street</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
  return portalReady ? createPortal(world, document.body) : null;
}
