"use client";

import { useMemo, useState } from "react";
import type { Poi } from "./city";
import type { WorldEngine } from "./engine";
import { QUALITY_INFO, WORLD_CHARACTERS, type CameraMode, type QualityLevel, type WorldHud, type WorldSave, type WorldSettings } from "./types";

/* ------------------------------------------------------------------ */
/* shared bits                                                         */
/* ------------------------------------------------------------------ */

function DrawerHead({ eyebrow, title, subtitle, onClose }: { eyebrow: string; title: string; subtitle?: string; onClose: () => void }) {
  return (
    <div className="mvw-drawer-head">
      <div>
        <div className="mvw-eyebrow">{eyebrow}</div>
        <h2>{title}</h2>
      </div>
      <button type="button" className="mvw-icon-btn mvw-glass sm" onClick={onClose} aria-label="Close panel">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* minimap                                                             */
/* ------------------------------------------------------------------ */

export function Minimap({
  hud,
  pois,
  visited,
  shards,
  shardsAt,
}: {
  hud: WorldHud;
  pois: Poi[];
  visited: Set<string>;
  shards: number[];
  shardsAt: { id: number; x: number; z: number }[];
}) {
  const px = 48 + Math.max(-11.4, Math.min(11.4, hud.x)) * 3.1;
  const py = 130 + Math.max(-78, Math.min(78, hud.z)) * 1.5;
  const deg = ((Math.PI - hud.facing) * 180) / Math.PI;
  return (
    <div className="mvw-minimap mvw-glass" aria-hidden="true">
      <div className="mvw-minimap-title"><span>District Map</span><span>N</span></div>
      <svg viewBox="0 0 96 260" role="presentation">
        <defs>
          <linearGradient id="mvw-map-street" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#15102c" />
            <stop offset="1" stopColor="#0b0a1d" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="88" height="252" rx="14" fill="rgba(8,8,20,0.55)" stroke="rgba(255,255,255,0.08)" />
        {/* building blocks */}
        <rect x="8" y="12" width="7" height="236" rx="2" fill="rgba(139,92,246,0.16)" />
        <rect x="81" y="12" width="7" height="236" rx="2" fill="rgba(56,189,248,0.14)" />
        {/* street */}
        <rect x="15" y="12" width="66" height="236" rx="3" fill="url(#mvw-map-street)" stroke="rgba(255,255,255,0.1)" />
        <line x1="48" y1="16" x2="48" y2="244" stroke="rgba(255,255,255,0.14)" strokeWidth="1" strokeDasharray="4 5" />
        {/* guide rings */}
        {pois.map((p) => (
          <g key={p.id}>
            <circle cx={48 + p.x * 3.1} cy={130 + p.z * 1.5} r="5" fill={p.color} opacity={visited.has(p.id) ? 0.95 : 0.55} />
            <circle cx={48 + p.x * 3.1} cy={130 + p.z * 1.5} r="8" fill="none" stroke={p.color} strokeOpacity={visited.has(p.id) ? 0.6 : 0.22} strokeWidth="1" />
          </g>
        ))}
        {/* shard markers come from the city itself so the map can never drift from the real pickups */}
        {shardsAt.map((shard) => {
          if (shards.includes(shard.id)) return null;
          const sx = 48 + shard.x * 3.1;
          const sy = 130 + shard.z * 1.5;
          return <rect key={shard.id} x={sx - 2} y={sy - 2} width="4" height="4" fill="#fef08a" transform={`rotate(45 ${sx} ${sy})`} opacity="0.9" />;
        })}
        {/* player arrow */}
        <circle cx={px} cy={py} r="9" fill="rgba(103,232,249,0.14)" />
        <g transform={`translate(${px} ${py}) rotate(${deg})`}>
          <path d="M0 -6 L4.4 4.6 L0 2.4 L-4.4 4.6 Z" fill="#67e8f9" stroke="#04121a" strokeWidth="0.8" />
        </g>
      </svg>
      <div className="mvw-minimap-foot"><span>SOUTH</span><span>◆ {shards.length}/6</span></div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* POI panels                                                          */
/* ------------------------------------------------------------------ */

export type PanelProps = {
  poi: Poi;
  save: WorldSave;
  engine: WorldEngine | null;
  hud: WorldHud;
  switching: string | null;
  onClose: () => void;
  onToast: (text: string) => void;
  onUpdate: (patch: Partial<WorldSave>) => void;
  onPhoto: () => void;
  onOpenSettings: () => void;
};

const RAMEN_MENU = [
  { name: "Tonkotsu Ramen", note: "12-hour pork broth · chashu · ajitama", price: "¥1,200" },
  { name: "Spicy Miso Ramen", note: "Roasted miso · chili oil · corn", price: "¥1,300" },
  { name: "Shoyu Deluxe", note: "Clear soy broth · wonton · naruto", price: "¥1,150" },
  { name: "Gyoza Set", note: "Six pan-fried dumplings", price: "¥650" },
  { name: "Matcha Float", note: "Uji matcha · vanilla soft serve", price: "¥550" },
];

function RamenPanel(p: PanelProps) {
  return (
    <>
      <DrawerHead eyebrow="深夜ラーメン · Food stop" title="Midnight Ramen" onClose={p.onClose} />
      <p className="lead">A counter seat under the amber lantern. Steam rolls off the pot, the chef nods, and the rain keeps falling outside. Order a bowl — your order count is saved with your world progress.</p>
      <h3>Tonight&apos;s menu</h3>
      <div className="mvw-menu-list">
        {RAMEN_MENU.map((item) => (
          <div key={item.name} className="mvw-menu-row">
            <div>
              <b>{item.name}</b>
              <small>{item.note}</small>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span className="mvw-price">{item.price}</span>
              <button
                type="button"
                className="mvw-btn"
                onClick={() => {
                  const count = p.save.drinks + 1;
                  p.onUpdate({ drinks: count });
                  p.onToast(`${item.name} served hot · order #${count}`);
                }}
              >
                Order
              </button>
            </div>
          </div>
        ))}
      </div>
      <h3>Your tab</h3>
      <p>Bowls and drinks ordered across visits: <b style={{ color: "#67e8f9" }}>{p.save.drinks}</b></p>
    </>
  );
}

const SUITS = [
  { s: "♠", red: false },
  { s: "♥", red: true },
  { s: "♦", red: true },
  { s: "♣", red: false },
];
const RANK_LABELS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];

type Card = { value: number; suit: (typeof SUITS)[number] };

function drawCard(): Card {
  return { value: Math.floor(Math.random() * 13) + 1, suit: SUITS[Math.floor(Math.random() * SUITS.length)] };
}

function ArcadePanel(p: PanelProps) {
  const [card, setCard] = useState<Card>(() => drawCard());
  const [streak, setStreak] = useState(0);
  const [over, setOver] = useState(false);
  const [msg, setMsg] = useState("Will the next card be higher or lower?");
  const [cardKey, setCardKey] = useState(0);
  const best = Math.max(p.save.arcadeBest, streak);

  const guess = (higher: boolean) => {
    if (over) return;
    const next = drawCard();
    setCardKey((k) => k + 1);
    setCard(next);
    if (next.value === card.value) {
      setMsg(`Push — both ${RANK_LABELS[next.value - 1]}. Guess again.`);
      return;
    }
    const won = higher ? next.value > card.value : next.value < card.value;
    if (won) {
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      setMsg(`Correct. Streak ${nextStreak}.`);
      if (nextStreak > p.save.arcadeBest) p.onUpdate({ arcadeBest: nextStreak });
    } else {
      setOver(true);
      setMsg(`Bust — the next card was ${RANK_LABELS[next.value - 1]}${next.suit.s}. Streak ${streak}.`);
    }
  };

  const reset = () => {
    setCard(drawCard());
    setStreak(0);
    setOver(false);
    setMsg("New deck. Will the next card be higher or lower?");
    setCardKey((k) => k + 1);
  };

  return (
    <>
      <DrawerHead eyebrow="ゲームセンター · High / Low" title="Neon Arcade" onClose={p.onClose} />
      <p className="lead">One card is on the table. Call the next card higher or lower. Ties are a push — you guess again. Your best streak is saved.</p>
      <div className="mvw-arcade-stage">
        <div key={cardKey} className={`mvw-card-face pop ${card.suit.red ? "red" : "black"}`}>
          <span className="corner">{RANK_LABELS[card.value - 1]}</span>
          <span className="rank">{RANK_LABELS[card.value - 1]}</span>
          <span className="suit">{card.suit.s}</span>
        </div>
        <div className="mvw-arcade-msg" role="status">{msg}</div>
        <div className="mvw-arcade-score">
          <span>STREAK<b>{streak}</b></span>
          <span>BEST<b>{best}</b></span>
        </div>
        {over ? (
          <button type="button" className="mvw-btn wide" onClick={reset}>Deal a new round</button>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, width: "100%" }}>
            <button type="button" className="mvw-btn" onClick={() => guess(true)}>Higher ↑</button>
            <button type="button" className="mvw-btn mvw-btn-ghost" onClick={() => guess(false)}>Lower ↓</button>
          </div>
        )}
      </div>
      <h3>How scoring works</h3>
      <p>Each correct call adds one to your streak. A wrong call ends the round. Your best streak is stored in your Miraveil Worlds save.</p>
    </>
  );
}

const STOPS: { key: "south" | "center" | "ramen" | "north"; name: string; note: string }[] = [
  { key: "south", name: "South Gate", note: "Smart Vending · Skyline Viewpoint" },
  { key: "center", name: "Center Crossing", note: "Midnight Ramen · Neon Arcade" },
  { key: "ramen", name: "Midnight Ramen", note: "Step off at the ramen counter" },
  { key: "north", name: "North Gate", note: "Loop Line Station · Holo Gallery" },
];

function StationPanel(p: PanelProps) {
  return (
    <>
      <DrawerHead eyebrow="ループ線 · Fast travel" title="Loop Line Station" onClose={p.onClose} />
      <p className="lead">The elevated loop train is waiting. Pick a stop to travel along the district in a moment.</p>
      <div className="mvw-menu-list" style={{ marginTop: 14 }}>
        {STOPS.map((stop) => (
          <div key={stop.key} className="mvw-menu-row">
            <div>
              <b>{stop.name}</b>
              <small>{stop.note}</small>
            </div>
            <button
              type="button"
              className="mvw-btn"
              onClick={() => {
                p.engine?.teleport(stop.key);
                p.onClose();
              }}
            >
              Ride
            </button>
          </div>
        ))}
      </div>
      <h3>Where am I?</h3>
      <p>Map position: X {p.hud.x.toFixed(1)} · Z {p.hud.z.toFixed(1)}</p>
    </>
  );
}

function ViewpointPanel(p: PanelProps) {
  const cinematic = p.hud.cinematic;
  return (
    <>
      <DrawerHead eyebrow="展望台 · Camera" title="Skyline Viewpoint" onClose={p.onClose} />
      <p className="lead">The best seat above the neon. Ride the cinematic camera or take a clean high-resolution photo of the street.</p>
      <div className="mvw-btn-row">
        <button
          type="button"
          className="mvw-btn"
          onClick={() => {
            p.engine?.setCinematic(!cinematic);
            if (!cinematic) p.onClose();
          }}
        >
          {cinematic ? "Exit cinematic camera" : "Start cinematic camera"}
        </button>
        <button
          type="button"
          className="mvw-btn mvw-btn-ghost"
          onClick={() => {
            p.onPhoto();
          }}
        >
          Take photo
        </button>
      </div>
      <h3>Photo mode</h3>
      <p>Photos capture the 3D scene only (no HUD) as JPEG. Photos taken so far: <b style={{ color: "#67e8f9" }}>{p.save.photoCount}</b>.</p>
      <h3>Camera settings</h3>
      <div className="mvw-btn-row">
        <button type="button" className="mvw-btn mvw-btn-ghost" onClick={() => p.engine?.setCameraMode("third")}>Third person</button>
        <button type="button" className="mvw-btn mvw-btn-ghost" onClick={() => p.engine?.setCameraMode("first")}>First person</button>
        <button type="button" className="mvw-btn mvw-btn-ghost" onClick={p.onOpenSettings}>All settings</button>
      </div>
    </>
  );
}

const VENDING_ITEMS = [
  { name: "Melon Soda", price: "¥160", note: "Ice cold · bright green can", color: "#86efac" },
  { name: "Ramune", price: "¥150", note: "Original marble bottle", color: "#7dd3fc" },
  { name: "Boss Coffee", price: "¥130", note: "Strong · black · warm", color: "#d6b08a" },
  { name: "Yuzu Tea", price: "¥140", note: "Hot can · citrus", color: "#fde68a" },
  { name: "Aqua Neon", price: "¥120", note: "Sports water · cyan label", color: "#67e8f9" },
];

function VendingPanel(p: PanelProps) {
  return (
    <>
      <DrawerHead eyebrow="自動販売機 · 24H" title="Smart Vending" onClose={p.onClose} />
      <p className="lead">The machine hums under the blue light. Pick a drink for the walk — it is saved to your tab.</p>
      <div className="mvw-menu-list" style={{ marginTop: 14 }}>
        {VENDING_ITEMS.map((item) => (
          <div key={item.name} className="mvw-menu-row">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ width: 10, height: 26, borderRadius: 4, background: item.color, boxShadow: `0 0 12px ${item.color}`, display: "inline-block", flex: "none" }} />
              <div>
                <b>{item.name}</b>
                <small>{item.note}</small>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span className="mvw-price">{item.price}</span>
              <button
                type="button"
                className="mvw-btn"
                onClick={() => {
                  const count = p.save.drinks + 1;
                  p.onUpdate({ drinks: count });
                  p.onToast(`${item.name} drops with a clunk · ${count} on your tab`);
                }}
              >
                Buy
              </button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function GalleryPanel(p: PanelProps) {
  return (
    <>
      <DrawerHead eyebrow="ギャラリー · Characters" title="Holo Gallery" onClose={p.onClose} />
      <p className="lead">Choose the runner you control in Neon Downtown. Every avatar is a CC0 VRM model with real bones, idle breathing, blinking, walking and jump poses.</p>
      <div className="mvw-chars" style={{ marginTop: 14 }}>
        {WORLD_CHARACTERS.map((c) => {
          const active = p.save.characterId === c.id;
          const loading = p.switching === c.name;
          return (
            <div key={c.id} className={`mvw-char${active ? " active" : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.thumb} alt={`${c.name} avatar preview`} loading="lazy" />
              <div className="mvw-char-body">
                <b>{c.name}</b>
                <small>{c.note} · {c.licence}</small>
                <button
                  type="button"
                  className={`mvw-btn${active ? " mvw-btn-ghost" : ""}`}
                  disabled={active || Boolean(p.switching)}
                  onClick={() => p.onUpdate({ characterId: c.id })}
                >
                  {active ? "Wearing" : loading ? "Loading…" : "Wear"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <h3>Credits</h3>
      <p>Avatars by VRoid Project and Polygonal Mind (CC0 1.0). Scene, city, signs and sound are original Miraveil work, rendered live with Three.js.</p>
    </>
  );
}

export function PoiPanel(p: PanelProps) {
  switch (p.poi.kind) {
    case "ramen":
      return <RamenPanel {...p} />;
    case "arcade":
      return <ArcadePanel {...p} />;
    case "station":
      return <StationPanel {...p} />;
    case "viewpoint":
      return <ViewpointPanel {...p} />;
    case "vending":
      return <VendingPanel {...p} />;
    case "gallery":
      return <GalleryPanel {...p} />;
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* settings                                                            */
/* ------------------------------------------------------------------ */

export function SettingsPanel({
  settings,
  save,
  saveState,
  onSettings,
  onClose,
  onSaveNow,
  onResetPosition,
}: {
  settings: WorldSettings;
  save: WorldSave;
  saveState: "idle" | "saving" | "saved" | "error";
  onSettings: (patch: Partial<WorldSettings>) => void;
  onClose: () => void;
  onSaveNow: () => void;
  onResetPosition: () => void;
}) {
  const quality = QUALITY_INFO[settings.quality];
  const minutes = Math.floor(save.playtimeSec / 60);
  const seconds = Math.floor(save.playtimeSec % 60);
  const label = useMemo(() => (saveState === "saving" ? "Saving…" : saveState === "saved" ? "Progress saved" : saveState === "error" ? "Saved on this device only" : "Auto-save on"), [saveState]);
  return (
    <>
      <DrawerHead eyebrow="設定 · Settings" title="World Settings" onClose={onClose} />
      <p className="lead">Tune the look and feel for this device. Everything here is saved with your world progress.</p>

      <div className="mvw-field">
        <div className="mvw-field-label"><span>Graphics</span><span style={{ color: "#67e8f9" }}>{quality.label}</span></div>
        <div className="mvw-seg">
          {(["low", "medium", "high", "ultra"] as QualityLevel[]).map((q) => (
            <button key={q} type="button" className={settings.quality === q ? "on" : ""} onClick={() => onSettings({ quality: q })}>
              {QUALITY_INFO[q].label}
            </button>
          ))}
        </div>
        <div className="mvw-field-note">{quality.note}. Resolution, bloom, rain and shadows change live. Low keeps the same detailed models and city.</div>
      </div>

      <div className="mvw-field">
        <div className="mvw-field-label"><span>Camera</span></div>
        <div className="mvw-seg two">
          {(["third", "first"] as CameraMode[]).map((m) => (
            <button key={m} type="button" className={settings.cameraMode === m ? "on" : ""} onClick={() => onSettings({ cameraMode: m })}>
              {m === "third" ? "Third person" : "First person"}
            </button>
          ))}
        </div>
        <div className="mvw-field-note">Press C in the world to switch camera at any time. Drag on the scene to look around, scroll to zoom.</div>
      </div>

      <h3>Audio</h3>
      <div className="mvw-toggle-row" onClick={() => onSettings({ soundOn: !settings.soundOn })} role="switch" aria-checked={settings.soundOn} tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onSettings({ soundOn: !settings.soundOn }); }}>
        <span>City ambience<small>Rain, low city hum and a slow synth pad</small></span>
        <span className={`mvw-switch${settings.soundOn ? " on" : ""}`}><i /></span>
      </div>
      <div className="mvw-field">
        <div className="mvw-field-label"><span>Volume</span><span>{Math.round(settings.volume * 100)}%</span></div>
        <input className="mvw-slider" type="range" min={0} max={1} step={0.05} value={settings.volume} onChange={(e) => onSettings({ volume: Number(e.target.value) })} aria-label="Ambience volume" />
      </div>

      <h3>Accessibility</h3>
      <div className="mvw-toggle-row" onClick={() => onSettings({ reducedMotion: !settings.reducedMotion })} role="switch" aria-checked={settings.reducedMotion} tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onSettings({ reducedMotion: !settings.reducedMotion }); }}>
        <span>Reduced camera motion<small>Closer camera and calmer framing</small></span>
        <span className={`mvw-switch${settings.reducedMotion ? " on" : ""}`}><i /></span>
      </div>

      <h3>Progress</h3>
      <p>Shards recovered: <b style={{ color: "#67e8f9" }}>{save.shards.length}/6</b> · Play time: <b style={{ color: "#67e8f9" }}>{minutes}m {String(seconds).padStart(2, "0")}s</b> · Photos: <b style={{ color: "#67e8f9" }}>{save.photoCount}</b></p>
      <div className="mvw-btn-row">
        <button type="button" className="mvw-btn" onClick={onSaveNow}>Save now</button>
        <button type="button" className="mvw-btn mvw-btn-ghost" onClick={onResetPosition}>Return to crossing</button>
      </div>
      <div className="mvw-field-note" style={{ marginTop: 10 }}>{label}. Signed-in players sync to their account; guests keep progress in this browser.</div>
    </>
  );
}

