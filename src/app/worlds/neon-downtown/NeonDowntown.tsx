"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { WorldEngine } from "./engine";
import type { Poi } from "./city";
import { Minimap, PoiPanel, SettingsPanel } from "./panels";
import {
  defaultSave,
  QUALITY_INFO,
  WORLD_CHARACTERS,
  type QualityLevel,
  type WorldEvent,
  type WorldHud,
  type WorldSave,
  type WorldSettings,
} from "./types";

const STORAGE_KEY = "miraveil.worlds.neon-downtown.v1";

const DEFAULT_HUD: WorldHud = { fps: 0, x: 0, z: 10, facing: Math.PI, speed: 0, shardCount: 0, nearPoiId: null, cinematic: false };

type Toast = { id: number; text: string };

function readLocal(): WorldSave | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WorldSave>;
    if (!parsed || parsed.world !== "neon-downtown") return null;
    return { ...defaultSave(), ...parsed, settings: { ...defaultSave().settings, ...(parsed.settings ?? {}) } } as WorldSave;
  } catch {
    return null;
  }
}

function writeLocal(save: WorldSave) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    /* storage can be full or blocked */
  }
}

function Joystick({ onMove }: { onMove: (x: number, y: number) => void }) {
  const baseRef = useRef<HTMLDivElement>(null);
  const pidRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const update = (ev: React.PointerEvent) => {
    const base = baseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const max = rect.width * 0.36;
    let dx = ev.clientX - cx;
    let dy = ev.clientY - cy;
    const len = Math.hypot(dx, dy);
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / max, -dy / max);
  };
  const end = (ev: React.PointerEvent) => {
    if (pidRef.current !== ev.pointerId) return;
    pidRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div
      ref={baseRef}
      className="mvw-stick"
      onPointerDown={(ev) => {
        pidRef.current = ev.pointerId;
        try {
          ev.currentTarget.setPointerCapture(ev.pointerId);
        } catch {
          /* ignore */
        }
        update(ev);
      }}
      onPointerMove={(ev) => {
        if (pidRef.current === ev.pointerId) update(ev);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      aria-label="Movement joystick"
    >
      <i style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}

export default function NeonDowntown() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<WorldEngine | null>(null);
  const saveRef = useRef<WorldSave>(defaultSave());
  const modeRef = useRef<"intro" | "loading" | "ready">("intro");
  const switchingRef = useRef<string | null>(null);
  const cloudOkRef = useRef(true);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const toastSeq = useRef(0);

  const [portalReady, setPortalReady] = useState(false);
  const [booted, setBooted] = useState(false);
  const [mode, setMode] = useState<"intro" | "loading" | "ready">("intro");
  const [progress, setProgress] = useState(0);
  const [label, setLabel] = useState("Preparing the district…");
  const [save, setSave] = useState<WorldSave>(() => defaultSave());
  const [hud, setHud] = useState<WorldHud>(DEFAULT_HUD);
  const [pois, setPois] = useState<Poi[]>([]);
  const [shardMarks, setShardMarks] = useState<{ id: number; x: number; z: number }[]>([]);
  const [nearPoi, setNearPoi] = useState<Poi | null>(null);
  const [panel, setPanel] = useState<Poi | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [switching, setSwitching] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [introQuality, setIntroQuality] = useState<QualityLevel>("high");
  const [introSound, setIntroSound] = useState(true);

  const panelRef = useRef<Poi | null>(null);
  const settingsRef = useRef(false);
  const photoRef = useRef<string | null>(null);
  panelRef.current = panel;
  settingsRef.current = settingsOpen;
  photoRef.current = photo;

  const overlayOpen = Boolean(panel || settingsOpen || photo);

  /* ---------------------------------------------------------------- */
  /* persistence                                                       */
  /* ---------------------------------------------------------------- */

  const pushToast = useCallback((text: string) => {
    const id = ++toastSeq.current;
    setToasts((prev) => [...prev.slice(-2), { id, text }]);
    const timer = setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
    toastTimers.current.push(timer);
  }, []);

  const sendCloud = useCallback((next: WorldSave) => {
    if (!cloudOkRef.current) return;
    setSaveState("saving");
    fetch("/api/worlds/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ world: "neon-downtown", save: next }),
    })
      .then((res) => {
        if (res.status === 401) {
          cloudOkRef.current = false;
          setSaveState("idle");
          return;
        }
        if (!res.ok) throw new Error("save failed");
        setSaveState("saved");
      })
      .catch(() => {
        setSaveState("error");
      });
  }, []);

  const scheduleCloud = useCallback(
    (next: WorldSave) => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => sendCloud(next), 1300);
    },
    [sendCloud],
  );

  const applySave = useCallback(
    (patch: Partial<WorldSave>, cloud = true) => {
      const prev = saveRef.current;
      const next: WorldSave = {
        ...prev,
        ...patch,
        settings: patch.settings ? { ...patch.settings } : prev.settings,
        savedAt: new Date().toISOString(),
      };
      saveRef.current = next;
      setSave(next);
      writeLocal(next);
      if (patch.characterId && patch.characterId !== prev.characterId) {
        const option = WORLD_CHARACTERS.find((c) => c.id === patch.characterId);
        switchingRef.current = option?.name ?? null;
        setSwitching(switchingRef.current);
        void engineRef.current?.setCharacter(patch.characterId);
      }
      if (cloud) scheduleCloud(next);
    },
    [scheduleCloud],
  );

  const flushSave = useCallback(() => {
    const eng = engineRef.current;
    const base = saveRef.current;
    let next = base;
    if (eng && modeRef.current === "ready") {
      const snap = eng.getSnapshot();
      next = {
        ...base,
        ...snap,
        settings: base.settings,
        drinks: base.drinks,
        arcadeBest: base.arcadeBest,
        characterId: snap.characterId ?? base.characterId,
        savedAt: new Date().toISOString(),
      } as WorldSave;
      saveRef.current = next;
      writeLocal(next);
    }
    if (cloudOkRef.current) {
      try {
        void fetch("/api/worlds/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ world: "neon-downtown", save: next }),
          keepalive: true,
        }).catch(() => undefined);
      } catch {
        /* ignore */
      }
    }
  }, []);

  // The world is full-screen: mount it on <body> so the site shell (side rail,
  // top bar, footer) never shows through or sits above the scene.
  useEffect(() => {
    setPortalReady(true);
  }, []);

  /* ---------------------------------------------------------------- */
  /* boot: load local + cloud save                                     */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    let cancelled = false;
    const local = readLocal();
    const finish = (chosen: WorldSave | null) => {
      if (cancelled) return;
      const base = chosen ?? defaultSave();
      // Older saves may point at an avatar that is no longer in the world roster.
      if (!WORLD_CHARACTERS.some((c) => c.id === base.characterId)) base.characterId = WORLD_CHARACTERS[0].id;
      saveRef.current = base;
      setSave(base);
      setIntroQuality(base.settings.quality);
      setIntroSound(base.settings.soundOn);
      setHud((h) => ({ ...h, shardCount: base.shards.length }));
      setBooted(true);
    };
    finish(local);
    fetch("/api/worlds/save?world=neon-downtown")
      .then(async (res) => {
        if (!res.ok) {
          if (res.status === 401) cloudOkRef.current = false;
          return;
        }
        const data = (await res.json()) as { save?: Partial<WorldSave> | null; savedAt?: string };
        if (!data.save) return;
        const cloudSave: WorldSave = {
          ...defaultSave(),
          ...data.save,
          settings: { ...defaultSave().settings, ...(data.save.settings ?? {}) },
          savedAt: data.save.savedAt ?? data.savedAt,
        } as WorldSave;
        const current = saveRef.current;
        const cloudTime = Date.parse(cloudSave.savedAt ?? "") || 0;
        const localTime = Date.parse(current.savedAt ?? "") || 0;
        if (cloudTime > localTime && !cancelled) {
          saveRef.current = cloudSave;
          setSave(cloudSave);
          setIntroQuality(cloudSave.settings.quality);
          setIntroSound(cloudSave.settings.soundOn);
          setHud((h) => ({ ...h, shardCount: cloudSave.shards.length }));
          writeLocal(cloudSave);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  /* ---------------------------------------------------------------- */
  /* engine events                                                     */
  /* ---------------------------------------------------------------- */

  const openPanel = useCallback(
    (poi: Poi) => {
      setSettingsOpen(false);
      setPanel(poi);
      engineRef.current?.setPaused(true);
      engineRef.current?.markVisited(poi.id);
      const prev = saveRef.current;
      if (!prev.visited.includes(poi.id)) applySave({ visited: [...prev.visited, poi.id] });
    },
    [applySave],
  );

  const closePanel = useCallback(() => {
    setPanel(null);
    if (!photoRef.current && !settingsRef.current) engineRef.current?.setPaused(false);
  }, []);

  const openSettings = useCallback(() => {
    setPanel(null);
    setSettingsOpen(true);
    engineRef.current?.setPaused(true);
  }, []);

  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
    if (!panelRef.current && !photoRef.current) engineRef.current?.setPaused(false);
  }, []);

  const takePhoto = useCallback(() => {
    const data = engineRef.current?.capturePhoto();
    if (!data) {
      pushToast("Could not capture the scene on this device.");
      return;
    }
    setPhoto(data);
    const prev = saveRef.current;
    applySave({ photoCount: prev.photoCount + 1 });
    engineRef.current?.setPaused(true);
  }, [applySave, pushToast]);

  const closePhoto = useCallback(() => {
    setPhoto(null);
    if (!panelRef.current && !settingsRef.current) engineRef.current?.setPaused(false);
  }, []);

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
          if (!pois.length && eng) {
            setPois(eng.getPois());
            setShardMarks(eng.getShardPositions());
          }
          pushToast("Welcome to Neon Downtown. Follow the street lights.");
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
        pushToast(`Neon shard recovered · ${event.count}/6`);
        if (event.count >= 6) pushToast("All 6 neon shards recovered. Neon Downtown complete.");
        break;
      }
      case "camera": {
        applySave({ settings: { ...saveRef.current.settings, cameraMode: event.mode } }, false);
        pushToast(event.mode === "first" ? "First-person camera" : "Third-person camera");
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
    setSave(saveRef.current);
    writeLocal(saveRef.current);
    modeRef.current = "loading";
    setMode("loading");
    setProgress(0.03);
    setLabel("Lighting the signs…");
    try {
      engineRef.current = new WorldEngine(canvas, saveRef.current, (event) => handleEventRef.current(event));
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
    applySave(patch);
  };

  const resetPosition = () => {
    engineRef.current?.teleport("center");
    applySave({ x: 0, z: 6 });
    pushToast("Returned to Center Crossing");
  };

  // Esc closes the topmost overlay.
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      if (photoRef.current) closePhoto();
      else if (settingsRef.current) closeSettings();
      else if (panelRef.current) closePanel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closePanel, closePhoto, closeSettings]);

  // Periodic + page-hide autosave.
  useEffect(() => {
    if (mode !== "ready") return;
    const timer = setInterval(() => flushSave(), 15000);
    const onHide = () => flushSave();
    const onVis = () => {
      if (document.visibilityState === "hidden") flushSave();
    };
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVis);
      flushSave();
    };
  }, [mode, flushSave]);

  // Dispose on unmount.
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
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
  const charName = WORLD_CHARACTERS.find((c) => c.id === save.characterId)?.name ?? WORLD_CHARACTERS[0].name;

  const world = (
    <div className="mvw-root" data-worlds-overlay={overlayOpen ? "open" : undefined}>
      <canvas ref={canvasRef} className="mvw-canvas" aria-label="Neon Downtown interactive 3D district" />

      {!booted && (
        <div className="mvw-loading">
          <div className="mvw-loading-inner">
            <div className="mvw-eyebrow">Miraveil Worlds</div>
            <h2>Opening Neon Downtown…</h2>
          </div>
        </div>
      )}

      {booted && mode === "intro" && (
        <div className="mvw-intro">
          <div className="mvw-intro-card">
            <div className="mvw-eyebrow">Miraveil Worlds · District 01 · Playable</div>
            <h1>Neon Downtown</h1>
            <div className="mvw-jp">ネオン・ダウンタウン</div>
            <p>
              A rain-soaked Japanese night district built in real-time 3D. Walk the neon street as your own anime runner, recover six
              hidden neon shards, visit six spots — ramen counter, arcade, station, viewpoint, vending and the holo gallery — then take a
              photo of the skyline.
            </p>
            {resumeInfo && (
              <div className="mvw-save-line">
                Resuming save · {save.shards.length}/6 shards · {Math.floor(save.playtimeSec / 60)} min played · {charName}
              </div>
            )}

            <h3 style={{ margin: "20px 0 4px", fontSize: 11, letterSpacing: "0.16em", textTransform: "uppercase", color: "#a9b4dd" }}>How to play</h3>
            <div className="mvw-controls-grid">
              <div><span>Move</span><span><span className="mvw-kbd">W</span> <span className="mvw-kbd">A</span> <span className="mvw-kbd">S</span> <span className="mvw-kbd">D</span> or arrows / touch stick</span></div>
              <div><span>Look around</span><span>Drag the scene · scroll to zoom</span></div>
              <div><span>Sprint</span><span><span className="mvw-kbd">Shift</span></span></div>
              <div><span>Jump</span><span><span className="mvw-kbd">Space</span></span></div>
              <div><span>Interact with a spot</span><span><span className="mvw-kbd">E</span></span></div>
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
              <button type="button" className="mvw-btn" onClick={enterWorld}>Enter Neon Downtown →</button>
              <button
                type="button"
                className={`mvw-btn mvw-btn-ghost`}
                onClick={() => setIntroSound((v) => !v)}
                aria-pressed={introSound}
              >
                Sound: {introSound ? "On" : "Off"}
              </button>
              <span className="mvw-enter-note">Runs on your device with Three.js, WebGL and CC0 VRM avatars.<br />Avatar: {charName} — change it at the Holo Gallery in-world.</span>
            </div>
          </div>
        </div>
      )}

      {mode === "loading" && (
        <div className="mvw-loading">
          <div className="mvw-loading-inner">
            <div className="mvw-eyebrow">Neon Downtown · ネオン・ダウンタウン</div>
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
              <Link href="/worlds" className="mvw-brand mvw-glass" onClick={flushSave} title="Back to Miraveil Worlds">
                <span aria-hidden="true">←</span> Worlds <em>Neon Downtown</em>
              </Link>
              <span className="mvw-pill mvw-glass mvw-hide-sm"><i /> Rain · 23:40</span>
              {hud.cinematic && <span className="mvw-pill mvw-glass cine"><i /> Cinematic camera</span>}
            </div>
            <div className="mvw-top-right">
              <span className="mvw-pill mvw-glass" title="Neon shards recovered">◆ {hud.shardCount}/6</span>
              <span className="mvw-pill mvw-glass mvw-hide-sm" title="Frames per second">{hud.fps} FPS</span>
              <span className="mvw-pill mvw-glass mvw-hide-sm" title="Progress is saved automatically">
                {saveState === "saving" ? "Saving…" : saveState === "error" ? "Saved locally" : "Auto-save"}
              </span>
              <button type="button" className="mvw-icon-btn mvw-glass" title="World settings" aria-label="World settings" onClick={openSettings}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1Z" /></svg>
              </button>
              <button type="button" className="mvw-icon-btn mvw-glass" title="Take photo" aria-label="Take photo" onClick={takePhoto}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13" r="3.4" /></svg>
              </button>
              <Link href="/worlds" className="mvw-icon-btn mvw-glass" title="Exit to Miraveil Worlds" aria-label="Exit to Miraveil Worlds" onClick={flushSave}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 17l-5-5 5-5" /><path d="M5 12h11" /></svg>
              </Link>
            </div>
          </header>

          <Minimap hud={hud} pois={pois} visited={new Set(save.visited)} shards={save.shards} shardsAt={shardMarks} />

          <div className="mvw-hint mvw-glass">
            <b>WASD</b> move · <b>Shift</b> sprint · <b>Space</b> jump · <b>E</b> interact · <b>C</b> camera · drag to look · scroll to zoom
          </div>

          {nearPoi && !panel && !settingsOpen && !photo && (
            <button type="button" className="mvw-prompt" onClick={() => engineRef.current?.requestInteract()}>
              <span className="mvw-kbd">E</span>
              <span>
                {nearPoi.title}
                <small>{nearPoi.subtitle}</small>
              </span>
            </button>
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
          />
        </aside>
      )}

      {settingsOpen && (
        <aside className="mvw-drawer" role="dialog" aria-label="World settings">
          <SettingsPanel
            settings={save.settings}
            save={save}
            saveState={saveState}
            onSettings={changeSettings}
            onClose={closeSettings}
            onSaveNow={() => {
              flushSave();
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
                <div className="mvw-eyebrow">Neon Downtown · Photo mode</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: "#fff" }}>Your shot of the district</div>
              </div>
              <button type="button" className="mvw-icon-btn mvw-glass" onClick={closePhoto} aria-label="Close photo">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt="Screenshot of Neon Downtown" style={{ width: "100%", maxHeight: "72vh", objectFit: "contain", borderRadius: 16, border: "1px solid rgba(255,255,255,0.16)", background: "#05030d" }} />
            <div className="mvw-btn-row" style={{ marginTop: 0 }}>
              <a className="mvw-btn" href={photo} download={`miraveil-neon-downtown-${Date.now()}.jpg`}>Download JPEG</a>
              <button type="button" className="mvw-btn mvw-btn-ghost" onClick={closePhoto}>Back to the street</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
  return portalReady ? createPortal(world, document.body) : null;
}
