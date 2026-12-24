"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Poi } from "./city-types";
import type { DistrictDef } from "./defs";
import type { WorldEngine } from "./engine";
import { FURNITURE_CATALOG, FURNITURE_MAX, FURNITURE_SLOTS } from "./furniture";
import { allMissionsDone, dailyMissions, missionDone, normalizeDaily, progressOf, todayKey } from "./missions";
import {
  QUALITY_INFO,
  WORLD_CHARACTERS,
  type CameraMode,
  type MissionEvent,
  type QualityLevel,
  type WorldHud,
  type WorldSave,
  type WorldSettings,
} from "./types";

/* ------------------------------------------------------------------ */
/* shared bits                                                         */
/* ------------------------------------------------------------------ */

function DrawerHead({ eyebrow, title, onClose }: { eyebrow: string; title: string; subtitle?: string; onClose: () => void }) {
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

function Bar({ value, max }: { value: number; max: number }) {
  const pct = Math.max(0, Math.min(100, Math.round((value / Math.max(1, max)) * 100)));
  return (
    <div style={{ height: 6, borderRadius: 999, background: "rgba(255,255,255,0.1)", overflow: "hidden", marginTop: 6 }}>
      <div style={{ width: `${pct}%`, height: "100%", borderRadius: 999, background: "linear-gradient(90deg, #f472b6, #fbbf24)" }} />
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
  def,
}: {
  hud: WorldHud;
  pois: Poi[];
  visited: Set<string>;
  shards: number[];
  shardsAt: { id: number; x: number; z: number }[];
  def: DistrictDef;
}) {
  const map = def.map;
  const toX = (x: number) => 48 + Math.max(-map.xHalf, Math.min(map.xHalf, x)) * map.xScale;
  const toY = (z: number) => 130 + Math.max(-map.zHalf, Math.min(map.zHalf, z - map.zCenter)) * map.zScale;
  const px = toX(hud.x);
  const py = toY(hud.z);
  const deg = ((Math.PI - hud.facing) * 180) / Math.PI;
  const sakura = def.id === "sakura-district";
  const loft = def.id === "rooftop-loft";
  const aether = def.id === "aetherveil";
  return (
    <div className="mvw-minimap mvw-glass" aria-hidden="true">
      <div className="mvw-minimap-title"><span>District Map</span><span>{map.streetTop}</span></div>
      <svg viewBox="0 0 96 260" role="presentation">
        <defs>
          <linearGradient id="mvw-map-street" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={sakura ? "#3a2030" : loft ? "#2a2138" : aether ? "#1d1840" : "#15102c"} />
            <stop offset="1" stopColor={sakura ? "#241726" : loft ? "#191428" : aether ? "#101438" : "#0b0a1d"} />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="88" height="252" rx="14" fill="rgba(8,8,20,0.55)" stroke="rgba(255,255,255,0.08)" />
        {/* side blocks: neon buildings or sakura tree line */}
        <rect x="8" y="12" width="7" height="236" rx="2" fill={sakura ? "rgba(244,114,182,0.2)" : "rgba(139,92,246,0.16)"} />
        <rect x="81" y="12" width="7" height="236" rx="2" fill={sakura ? "rgba(251,191,36,0.16)" : "rgba(56,189,248,0.14)"} />
        {/* street */}
        <rect x="15" y="12" width="66" height="236" rx="3" fill="url(#mvw-map-street)" stroke="rgba(255,255,255,0.1)" />
        <line x1="48" y1="16" x2="48" y2="244" stroke="rgba(255,255,255,0.14)" strokeWidth="1" strokeDasharray="4 5" />
        {loft && (
          <>
            {/* the loft interior and the pool on the rooftop map */}
            <rect x={toX(-9.5)} y={toY(-38)} width={toX(9.5) - toX(-9.5)} height={toY(-16) - toY(-38)} rx="3" fill="rgba(251,191,36,0.16)" stroke="rgba(253,230,138,0.42)" />
            <rect x={toX(-2.4)} y={toY(-16.4)} width={toX(2.4) - toX(-2.4)} height="4" fill="rgba(253,230,138,0.75)" />
            <rect x={toX(-6.4)} y={toY(8)} width={toX(-2.2) - toX(-6.4)} height={toY(21) - toY(8)} rx="3" fill="rgba(56,189,248,0.32)" />
            <circle cx={toX(4.4)} cy={toY(4)} r="2.6" fill="rgba(251,146,60,0.65)" />
          </>
        )}
        {sakura && (
          <>
            {/* stream and bridge on the sakura map */}
            <rect x="15" y={toY(26.1) - 5} width="66" height="10" fill="rgba(103,232,249,0.28)" />
            <rect x={toX(-3.2)} y={toY(26.1) - 6} width={toX(3.2) - toX(-3.2)} height="12" rx="2" fill="rgba(251,113,133,0.85)" />
            {/* shrine marker at the north end */}
            <rect x={toX(0) - 6} y={toY(-54) - 4} width="12" height="8" rx="1.5" fill="rgba(251,191,36,0.55)" />
          </>
        )}
        {/* guide rings */}
        {pois.map((p) => (
          <g key={p.id}>
            <circle cx={toX(p.x)} cy={toY(p.z)} r="5" fill={p.color} opacity={visited.has(p.id) ? 0.95 : 0.55} />
            <circle cx={toX(p.x)} cy={toY(p.z)} r="8" fill="none" stroke={p.color} strokeOpacity={visited.has(p.id) ? 0.6 : 0.22} strokeWidth="1" />
          </g>
        ))}
        {/* shard markers come from the city itself so the map can never drift from the real pickups */}
        {shardsAt.map((shard) => {
          if (shards.includes(shard.id)) return null;
          const sx = toX(shard.x);
          const sy = toY(shard.z);
          const fill = sakura ? "#ffc2da" : loft ? "#ffe08a" : aether ? "#a5f3fc" : "#fef08a";
          return <rect key={shard.id} x={sx - 2} y={sy - 2} width="4" height="4" fill={fill} transform={`rotate(45 ${sx} ${sy})`} opacity="0.9" />;
        })}
        {/* player arrow */}
        <circle cx={px} cy={py} r="9" fill="rgba(103,232,249,0.14)" />
        <g transform={`translate(${px} ${py}) rotate(${deg})`}>
          <path d="M0 -6 L4.4 4.6 L0 2.4 L-4.4 4.6 Z" fill={sakura ? "#ffb7d5" : loft ? "#fde68a" : aether ? "#c4b5fd" : "#67e8f9"} stroke="#04121a" strokeWidth="0.8" />
        </g>
      </svg>
      <div className="mvw-minimap-foot"><span>{map.footLeft}</span><span>◆ {shards.length}/{def.shardCount}</span></div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* panel props                                                         */
/* ------------------------------------------------------------------ */

export type PanelProps = {
  def: DistrictDef;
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
  onMission: (event: MissionEvent, amount?: number) => void;
};

/* ------------------------------------------------------------------ */
/* Neon Downtown: Midnight Ramen                                       */
/* ------------------------------------------------------------------ */

const RAMEN_MENU = [
  { name: "Tonkotsu Ramen", note: "12-hour pork broth · chashu · ajitama", price: "¥1,200" },
  { name: "Spicy Miso Ramen", note: "Roasted miso · chili oil · corn", price: "¥1,300" },
  { name: "Shoyu Deluxe", note: "Clear soy broth · wonton · naruto", price: "¥1,150" },
  { name: "Gyoza Set", note: "Six pan-fried dumplings", price: "¥650" },
  { name: "Matcha Float", note: "Uji matcha · vanilla soft serve", price: "¥550" },
];

function RamenPanel(p: PanelProps) {
  const aether = p.def.id === "aetherveil";
  return (
    <>
      <DrawerHead eyebrow={aether ? "屋台ラーメン · Night market" : "深夜ラーメン · Food stop"} title={aether ? "Night Market Ramen" : "Midnight Ramen"} onClose={p.onClose} />
      <p className="lead">
        {aether
          ? "A steaming stall on the Aetherveil terrace, under red lanterns at dusk. The chef nods as the maglev passes below. Order a bowl — your order count is saved with your world progress."
          : "A counter seat under the amber lantern. Steam rolls off the pot, the chef nods, and the rain keeps falling outside. Order a bowl — your order count is saved with your world progress."}
      </p>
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
                  p.onMission("order", 1);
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

/* ------------------------------------------------------------------ */
/* Neon Arcade: High / Low cards and Neon Reflex                       */
/* ------------------------------------------------------------------ */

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

function HighLowGame({ p }: { p: PanelProps }) {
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
      p.onMission("arcade", 1);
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
      <p>Each correct call adds one to your streak and counts towards the daily arcade mission. A wrong call ends the round. Your best streak is stored in your Miraveil Worlds save.</p>
    </>
  );
}

function ReflexGame({ p }: { p: PanelProps }) {
  const [phase, setPhase] = useState<"idle" | "waiting" | "go" | "done" | "early">("idle");
  const [result, setResult] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const goAtRef = useRef(0);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const start = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setResult(0);
    setPhase("waiting");
    timerRef.current = setTimeout(() => {
      goAtRef.current = performance.now();
      setPhase("go");
    }, 1400 + Math.random() * 1600);
  };

  const handleClick = () => {
    if (phase === "idle" || phase === "done" || phase === "early") {
      start();
      return;
    }
    if (phase === "waiting") {
      if (timerRef.current) clearTimeout(timerRef.current);
      setPhase("early");
      return;
    }
    // phase === "go": record the reaction time
    const ms = Math.max(1, Math.round(performance.now() - goAtRef.current));
    setResult(ms);
    setPhase("done");
    const best = p.save.reflexBest;
    if (best === 0 || ms < best) p.onUpdate({ reflexBest: ms });
    if (ms <= 500) p.onMission("reflex", 1);
    p.onToast(ms <= 500 ? `Neon Reflex: ${ms} ms — daily mission counts it` : `Neon Reflex: ${ms} ms`);
  };

  const label = phase === "idle" ? "Start round" : phase === "waiting" ? "Wait for green…" : phase === "go" ? "GO!" : phase === "early" ? "Too early — try again" : "Tap to try again";
  const msg =
    phase === "idle"
      ? "Press start, wait for the pad to turn green, then tap as fast as you can."
      : phase === "waiting"
        ? "Not yet… wait for green."
        : phase === "go"
          ? "GO! Tap now!"
          : phase === "early"
            ? "You tapped before green. That round does not count."
            : result > 0
              ? `Reaction: ${result} ms${result <= 500 ? " — daily mission counts it." : " — 500 ms or faster counts for the daily mission."}`
              : "";

  return (
    <>
      <div className="mvw-arcade-stage">
        <button
          type="button"
          className="mvw-reflex-pad"
          data-reflex-state={phase}
          onClick={handleClick}
          style={{
            width: "100%",
            minHeight: 132,
            borderRadius: 18,
            border: "1px solid rgba(255,255,255,0.16)",
            cursor: "pointer",
            fontFamily: "var(--font-display), monospace",
            fontSize: 16,
            fontWeight: 800,
            letterSpacing: "0.06em",
            color: phase === "go" ? "#04140a" : "#eef0ff",
            background: phase === "go" ? "linear-gradient(135deg, #4ade80, #a3e635)" : phase === "waiting" ? "rgba(190, 24, 60, 0.45)" : phase === "early" ? "rgba(120, 53, 15, 0.5)" : "rgba(255,255,255,0.06)",
            transition: "background .12s ease",
          }}
        >
          {label}
        </button>
        <div className="mvw-reflex-msg mvw-arcade-msg" role="status">{msg}</div>
        <div className="mvw-arcade-score">
          <span>BEST<b>{p.save.reflexBest > 0 ? `${p.save.reflexBest} ms` : "—"}</b></span>
          <span>GOAL<b>≤500 ms</b></span>
        </div>
      </div>
      <h3>How Neon Reflex works</h3>
      <p>The pad turns red while it waits, then green. Tap once when it turns green. Your fastest reaction is saved as your best. A finished run in 500 ms or faster counts towards the daily &quot;Neon Reflex&quot; mission.</p>
    </>
  );
}

function ArcadePanel(p: PanelProps) {
  const [tab, setTab] = useState<"cards" | "reflex">("cards");
  return (
    <>
      <DrawerHead eyebrow={p.def.id === "aetherveil" ? "ヴェイル・アーケード · Two games" : "ゲームセンター · Two games"} title={p.def.id === "aetherveil" ? "Veil Arcade" : "Neon Arcade"} onClose={p.onClose} />
      <div className="mvw-seg two" style={{ marginBottom: 12 }}>
        <button type="button" className={tab === "cards" ? "on" : ""} onClick={() => setTab("cards")}>High / Low</button>
        <button type="button" className={tab === "reflex" ? "on" : ""} onClick={() => setTab("reflex")}>Neon Reflex</button>
      </div>
      {tab === "cards" ? (
        <>
          <p className="lead">One card is on the table. Call the next card higher or lower. Ties are a push — you guess again. Your best streak is saved.</p>
          <HighLowGame p={p} />
        </>
      ) : (
        <ReflexGame p={p} />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* fast travel (station / rickshaw)                                    */
/* ------------------------------------------------------------------ */

function RidePanel({ p, eyebrow, title, lead }: { p: PanelProps; eyebrow: string; title: string; lead: string }) {
  return (
    <>
      <DrawerHead eyebrow={eyebrow} title={title} onClose={p.onClose} />
      <p className="lead">{lead}</p>
      <div className="mvw-menu-list" style={{ marginTop: 14 }}>
        {p.def.stops.map((stop) => (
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

function StationPanel(p: PanelProps) {
  return <RidePanel p={p} eyebrow="ループ線 · Fast travel" title="Loop Line Station" lead="The elevated loop train is waiting. Pick a stop to travel along the district in a moment." />;
}

/* ------------------------------------------------------------------ */
/* viewpoint / bridge (cinematic camera + photo)                       */
/* ------------------------------------------------------------------ */

function ViewpointPanel({ p, eyebrow, title, lead }: { p: PanelProps; eyebrow: string; title: string; lead: string }) {
  const cinematic = p.hud.cinematic;
  return (
    <>
      <DrawerHead eyebrow={eyebrow} title={title} onClose={p.onClose} />
      <p className="lead">{lead}</p>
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
        <button type="button" className="mvw-btn mvw-btn-ghost" onClick={() => p.onPhoto()}>
          Take photo
        </button>
      </div>
      <h3>Photo mode</h3>
      <p>Photos capture the 3D scene only (no HUD) as JPEG. Photos taken so far: <b style={{ color: "#67e8f9" }}>{p.save.photoCount}</b>.</p>
      <h3>Camera settings</h3>
      <div className="mvw-btn-row">
        <button type="button" className="mvw-btn mvw-btn-ghost" onClick={() => p.engine?.setCameraMode("third")}>Third person</button>
        <button type="button" className="mvw-btn mvw-btn-ghost" onClick={() => p.engine?.setCameraMode("first")}>First person</button>
        <button type="button" className="mvw-btn mvw-btn-ghost" onClick={() => p.onOpenSettings()}>All settings</button>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Smart Vending                                                       */
/* ------------------------------------------------------------------ */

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
      <DrawerHead eyebrow="自動販売機 · 24H" title={p.def.id === "aetherveil" ? "Aether Vending" : "Smart Vending"} onClose={p.onClose} />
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
                  p.onMission("order", 1);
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

/* ------------------------------------------------------------------ */
/* Sakura District: dango stall, tea house, omikuji shrine             */
/* ------------------------------------------------------------------ */

const DANGO_MENU = [
  { name: "Hanami Dango", note: "Pink, white and matcha skewer", price: "¥300" },
  { name: "Mitarashi Dango", note: "Sweet soy glaze · warm", price: "¥300" },
  { name: "Matcha Dango", note: "Uji matcha dusted", price: "¥350" },
  { name: "Yaki Dango", note: "Grilled over charcoal", price: "¥320" },
  { name: "Sakura Mochi", note: "Pickled blossom wrap", price: "¥380" },
];

function DangoPanel(p: PanelProps) {
  return (
    <>
      <DrawerHead eyebrow="花見団子 · Street sweets" title="Hanami Dango Stall" onClose={p.onClose} />
      <p className="lead">A wooden cart under a pink-and-white awning. Skewers turn slowly over warm coals while petals drift across the counter. Order a skewer — every order counts towards your daily mission and your tab.</p>
      <h3>On the grill</h3>
      <div className="mvw-menu-list">
        {DANGO_MENU.map((item) => (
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
                  p.onMission("order", 1);
                  p.onToast(`${item.name} wrapped warm · order #${count}`);
                }}
              >
                Order
              </button>
            </div>
          </div>
        ))}
      </div>
      <h3>Your tab</h3>
      <p>Skewers and drinks ordered across visits: <b style={{ color: "#f9a8d4" }}>{p.save.drinks}</b></p>
    </>
  );
}

const TEA_MENU = [
  { name: "Matcha Usucha", note: "Whisked thin tea · stone-ground", price: "¥600" },
  { name: "Matcha Latte", note: "Oat milk · warm", price: "¥650" },
  { name: "Hojicha", note: "Roasted green tea · toasty", price: "¥550" },
  { name: "Sakura Mochi Set", note: "Two mochi with usucha", price: "¥800" },
  { name: "Mizu Yokan", note: "Chilled red bean jelly", price: "¥450" },
];

function TeaPanel(p: PanelProps) {
  return (
    <>
      <DrawerHead eyebrow="お茶屋 · Tea house" title="Sakura Tea House" onClose={p.onClose} />
      <p className="lead">A tatami room behind warm shoji panels. The host whisks matcha to order and the noren sways in the dusk breeze. Pick something for the walk.</p>
      <h3>Tea menu</h3>
      <div className="mvw-menu-list">
        {TEA_MENU.map((item) => (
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
                  p.onMission("order", 1);
                  p.onToast(`${item.name} whisked fresh · order #${count}`);
                }}
              >
                Order
              </button>
            </div>
          </div>
        ))}
      </div>
      <h3>Your tab</h3>
      <p>Tea and sweets ordered across visits: <b style={{ color: "#f9a8d4" }}>{p.save.drinks}</b></p>
    </>
  );
}

const FORTUNES: { luck: string; note: string; weight: number; colour: string }[] = [
  { luck: "Daikichi · Great blessing", note: "A bold step today opens a door you did not see last week.", weight: 3, colour: "#fde68a" },
  { luck: "Kichi · Blessing", note: "A small kindness returns to you before nightfall.", weight: 5, colour: "#f9a8d4" },
  { luck: "Chukichi · Fair fortune", note: "A steady pace brings the petals your way.", weight: 4, colour: "#a7f3d0" },
  { luck: "Shokichi · Small fortune", note: "A quiet walk and an early sleep refresh the mind.", weight: 3, colour: "#bae6fd" },
  { luck: "Kyo · Care needed", note: "Look twice before you leap, and keep an umbrella close.", weight: 2, colour: "#fdba74" },
];

function drawFortune(): (typeof FORTUNES)[number] {
  const total = FORTUNES.reduce((sum, f) => sum + f.weight, 0);
  let roll = Math.random() * total;
  for (const f of FORTUNES) {
    roll -= f.weight;
    if (roll <= 0) return f;
  }
  return FORTUNES[0];
}

function FortunePanel(p: PanelProps) {
  const last = FORTUNES.find((f) => f.luck === p.save.fortuneLuck);
  const draw = () => {
    const f = drawFortune();
    const count = p.save.fortunes + 1;
    p.onUpdate({ fortunes: count, fortuneLuck: f.luck });
    p.onMission("fortune", 1);
    p.onToast(`Omikuji #${count}: ${f.luck}`);
  };
  return (
    <>
      <DrawerHead eyebrow="おみくじ · Fortune" title={p.def.id === "aetherveil" ? "Aetherveil Shrine" : "Omikuji Shrine"} onClose={p.onClose} />
      <p className="lead">
        {p.def.id === "aetherveil"
          ? "Shake the wooden box at the lantern shrine, pull one paper slip, and read your fortune for the day. Every draw counts towards the daily shrine mission."
          : "Shake the wooden box, pull one paper slip, and read your fortune for the day. Every draw counts towards the daily shrine mission."}
      </p>
      <div className="mvw-arcade-stage">
        <div className="mvw-fortune-result" role="status" style={{ textAlign: "center", width: "100%" }}>
          {last ? (
            <>
              <div className="mvw-eyebrow" style={{ color: last.colour }}>Today&apos;s fortune</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: last.colour, marginTop: 4 }}>{last.luck}</div>
              <p style={{ margin: "8px 0 0", fontSize: 13, color: "#d7d9f0" }}>{last.note}</p>
            </>
          ) : (
            <p style={{ margin: 0, fontSize: 13, color: "#a9b4dd" }}>No fortune drawn yet. The box is waiting.</p>
          )}
          {p.save.fortuneLuck && !last && <p style={{ margin: "6px 0 0", fontSize: 12, color: "#a9b4dd" }}>Last luck: {p.save.fortuneLuck}</p>}
        </div>
        <button type="button" className="mvw-btn wide" onClick={draw}>
          Draw omikuji
        </button>
        <div className="mvw-arcade-score">
          <span>FORTUNES DRAWN<b>{p.save.fortunes}</b></span>
        </div>
      </div>
      <h3>About omikuji</h3>
      <p>Fortunes are drawn fresh each time from five luck levels, from Daikichi (great blessing) to Kyo (care needed). Your last fortune and total draws are saved with your district progress.</p>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Holo / Yukata Gallery (avatars)                                     */
/* ------------------------------------------------------------------ */

function GalleryPanel(p: PanelProps) {
  const aether = p.def.id === "aetherveil";
  const place = p.def.id === "sakura-district" ? "at the Yukata Gallery" : aether ? "at the Cast Hall" : "at the Holo Gallery";
  return (
    <>
      <DrawerHead eyebrow={aether ? "キャスト · Original cast" : "着物 · Characters"} title={p.def.id === "sakura-district" ? "Yukata Gallery" : aether ? "Cast Hall" : "Holo Gallery"} onClose={p.onClose} />
      <p className="lead">
        {aether
          ? "Choose who you play in Aetherveil. Seven original Aetherveil cast figures are built in your browser with real bones (Hayate, Lilith, Sumire, Ren, Kaguya, Souji and Noa), and five CC0 VRM avatars also join the hall. Walking, sprinting, jumping, blinking and idle breathing all work. Switch any time, including at the Cast Hall."
          : `Choose the runner you control in ${p.def.name}. Every avatar is a CC0 VRM model with real bones, idle breathing, blinking, walking and jump poses. You can switch any time, including ${place}.`}
      </p>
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
      <p>
        {aether ? "Aetherveil cast: original Miraveil characters built in the browser from the supplied Aetherveil art direction. " : ""}
        VRM avatars by VRoid Project and Polygonal Mind (CC0 1.0). Scenes, buildings, vehicles, signs and sound are original Miraveil work, rendered live with Three.js.
      </p>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Rooftop Loft: lounge, decor studio, kitchen and poolside bar        */
/* ------------------------------------------------------------------ */

const LOFT_ACTIVITIES = [
  { id: "lights", label: "Watch the city lights", note: "Kick back on the lounge rug and let the skyline blink back at you.", toast: "You watch the skyline lights drift by" },
  { id: "lofi", label: "Lo-fi listening session", note: "Let the chord pad loop while the kettle warms up.", toast: "Lo-fi session on the lounge speakers" },
  { id: "catnap", label: "Cat nap on the cushions", note: "Ten quiet minutes with the string lights on.", toast: "Short cat nap, fully recharged" },
  { id: "plan", label: "Plan tomorrow's route", note: "Sketch the next district stop on your phone notes.", toast: "You plan tomorrow's city route" },
];

function LoftPanel(p: PanelProps) {
  const count = p.save.hangouts;
  const hang = (activity: (typeof LOFT_ACTIVITIES)[number]) => {
    const next = count + 1;
    p.onUpdate({ hangouts: next });
    p.onMission("hangout", 1);
    p.onToast(`${activity.toast} · hangout #${next}`);
  };
  return (
    <>
      <DrawerHead eyebrow="屋上ラウンジ · Private loft" title="The Loft Lounge" onClose={p.onClose} />
      <p className="lead">
        Your own lounge above the city. The loft keeps a real count of every time you hang out here, and the furniture you
        place at the Decor Studio stays exactly where you put it.
      </p>
      <h3>Hang out</h3>
      <div className="mvw-menu-list">
        {LOFT_ACTIVITIES.map((activity) => (
          <div key={activity.id} className="mvw-menu-row">
            <div>
              <b>{activity.label}</b>
              <small>{activity.note}</small>
            </div>
            <button type="button" className="mvw-btn" data-testid={`loft-hangout-${activity.id}`} onClick={() => hang(activity)}>
              Hang out
            </button>
          </div>
        ))}
      </div>
      <h3>Lounge record</h3>
      <p>
        Times you hung out in the loft: <b style={{ color: "#fbbf24" }} data-testid="loft-hangouts">{count}</b>
      </p>
      <div className="mvw-btn-row">
        <button type="button" className="mvw-btn mvw-btn-ghost" onClick={() => p.onPhoto()}>Take a photo</button>
      </div>
    </>
  );
}

function DecorPanel(p: PanelProps) {
  const placed = p.save.furniture;
  const used = new Set(placed.map((item) => item.slot));
  const firstFree = FURNITURE_SLOTS.findIndex((_, index) => !used.has(index));
  const [slot, setSlot] = useState(firstFree >= 0 ? firstFree : 0);
  useEffect(() => {
    if (used.has(slot) && firstFree >= 0) setSlot(firstFree);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slot, placed.length, firstFree]);

  const place = (itemId: string, name: string) => {
    if (used.has(slot)) {
      p.onToast("That spot is taken. Pick a free spot first.");
      return;
    }
    if (placed.length >= FURNITURE_MAX) {
      p.onToast(`The loft holds ${FURNITURE_MAX} pieces. Remove one first.`);
      return;
    }
    const next = [...placed, { uid: `f-${Date.now().toString(36)}-${slot}`, itemId, slot, rot: 0 }];
    p.onUpdate({ furniture: next });
    p.onMission("decor", 1);
    p.onToast(`${name} placed · ${FURNITURE_SLOTS[slot].label}`);
    const nextFree = FURNITURE_SLOTS.findIndex((_, index) => !next.some((piece) => piece.slot === index));
    if (nextFree >= 0) setSlot(nextFree);
  };

  const rotate = (index: number) => {
    const next = placed.map((piece, i) => (i === index ? { ...piece, rot: (piece.rot + 1) % 4 } : piece));
    p.onUpdate({ furniture: next });
    p.onToast("Rotated 90°");
  };

  const remove = (index: number) => {
    const piece = placed[index];
    const next = placed.filter((_, i) => i !== index);
    p.onUpdate({ furniture: next });
    p.onToast("Piece returned to storage");
    if (piece) setSlot(piece.slot);
  };

  return (
    <>
      <DrawerHead eyebrow="家具スタジオ · Furniture" title="Decor Studio" onClose={p.onClose} />
      <p className="lead">
        Pick a floor spot, place a piece, then rotate or remove it. The room updates live and your layout is saved with your
        account, so it is still there when you come back.
      </p>
      <h3>Placement spot</h3>
      <select
        className="input w-full"
        data-testid="furniture-slot"
        aria-label="Placement spot"
        value={slot}
        onChange={(event) => setSlot(Number(event.target.value))}
      >
        {FURNITURE_SLOTS.map((spot, index) => (
          <option key={spot.label} value={index} disabled={used.has(index)}>
            {spot.label}{used.has(index) ? " · taken" : ""}
          </option>
        ))}
      </select>
      <h3>Furniture catalog</h3>
      <div className="mvw-menu-list">
        {FURNITURE_CATALOG.map((item) => (
          <div key={item.id} className="mvw-menu-row">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ width: 10, height: 26, borderRadius: 4, background: item.color, boxShadow: `0 0 12px ${item.color}`, display: "inline-block", flex: "none" }} />
              <div>
                <b>{item.name}</b>
                <small>{item.note}</small>
              </div>
            </div>
            <button type="button" className="mvw-btn" data-testid={`furniture-place-${item.id}`} onClick={() => place(item.id, item.name)}>
              Place
            </button>
          </div>
        ))}
      </div>
      <h3>In your loft · <span data-testid="furniture-count">{placed.length}</span>/{FURNITURE_MAX}</h3>
      {placed.length === 0 ? (
        <p data-testid="furniture-empty">Nothing placed yet. The loft comes empty — put your first piece down above.</p>
      ) : (
        <div className="mvw-menu-list">
          {placed.map((piece, index) => {
            const def = FURNITURE_CATALOG.find((item) => item.id === piece.itemId);
            return (
              <div key={piece.uid} className="mvw-menu-row" data-testid={`furniture-placed-${index}`}>
                <div>
                  <b>{def?.name ?? piece.itemId}</b>
                  <small>{FURNITURE_SLOTS[piece.slot]?.label} · facing {piece.rot * 90}°</small>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button type="button" className="mvw-btn mvw-btn-ghost" data-testid={`furniture-rotate-${index}`} onClick={() => rotate(index)}>
                    Rotate
                  </button>
                  <button type="button" className="mvw-btn mvw-btn-ghost" data-testid={`furniture-remove-${index}`} onClick={() => remove(index)}>
                    Remove
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

const KITCHEN_MENU = [
  { name: "Midnight Miso Soup", note: "Wakame, tofu and spring onion", price: "¥380" },
  { name: "Yakisoba Pan", note: "Fried noodles in a soft roll", price: "¥520" },
  { name: "Tamago Sando", note: "Fluffy egg sandwich, cut thick", price: "¥480" },
  { name: "Iced Matcha Latte", note: "Uji matcha over oat milk", price: "¥450" },
  { name: "Ramune Float", note: "Melon soda with a vanilla scoop", price: "¥560" },
];

function KitchenPanel(p: PanelProps) {
  return (
    <>
      <DrawerHead eyebrow="キッチン · 24H" title="Loft Kitchen" onClose={p.onClose} />
      <p className="lead">The kettle clicks on and the counter lights glow warm. Cook something quick for the walk — every order is saved to your tab.</p>
      <h3>Late-night menu</h3>
      <div className="mvw-menu-list">
        {KITCHEN_MENU.map((item, index) => (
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
                data-testid={`kitchen-order-${index}`}
                onClick={() => {
                  const count = p.save.drinks + 1;
                  p.onUpdate({ drinks: count });
                  p.onMission("order", 1);
                  p.onToast(`${item.name} ready · order #${count}`);
                }}
              >
                Order
              </button>
            </div>
          </div>
        ))}
      </div>
      <h3>Your tab</h3>
      <p>Snacks and drinks ordered across visits: <b style={{ color: "#86efac" }} data-testid="kitchen-orders">{p.save.drinks}</b></p>
    </>
  );
}

const BAR_MENU = [
  { name: "Yuzu Highball", note: "Yuzu soda, lots of ice, no alcohol", price: "¥500" },
  { name: "Blue Lagoon Soda", note: "Citrus and blue curacao syrup", price: "¥520" },
  { name: "Peach Iced Tea", note: "Cold-brewed hojicha with peach", price: "¥420" },
  { name: "Strawberry Milk", note: "Chilled, shaken, cloud-white", price: "¥450" },
];

function ChillPanel(p: PanelProps) {
  return (
    <>
      <DrawerHead eyebrow="プールサイド · Poolside bar" title="Poolside Bar" onClose={p.onClose} />
      <p className="lead">Blue water, a cold glass and the whole city below. Grab a drink for the loungers — your order count is saved with your loft progress.</p>
      <h3>Cold drinks</h3>
      <div className="mvw-menu-list">
        {BAR_MENU.map((item, index) => (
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
                data-testid={`bar-order-${index}`}
                onClick={() => {
                  const count = p.save.drinks + 1;
                  p.onUpdate({ drinks: count });
                  p.onMission("order", 1);
                  p.onToast(`${item.name} poured · order #${count}`);
                }}
              >
                Order
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="mvw-btn-row">
        <button type="button" className="mvw-btn mvw-btn-ghost" onClick={() => p.onPhoto()}>Take a photo of the pool</button>
      </div>
      <h3>Your tab</h3>
      <p>Snacks and drinks ordered across visits: <b style={{ color: "#7dd3fc" }}>{p.save.drinks}</b></p>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* panel router                                                        */
/* ------------------------------------------------------------------ */

export function PoiPanel(p: PanelProps) {
  switch (p.poi.kind) {
    case "ramen":
      return <RamenPanel {...p} />;
    case "arcade":
      return <ArcadePanel {...p} />;
    case "station":
      if (p.def.id === "aetherveil") {
        return <RidePanel p={p} eyebrow="マグレヴ · Fast travel" title="Maglev Platform" lead="The elevated maglev glides along the terrace rail. Pick a stop to travel along Aetherveil in a moment." />;
      }
      return <StationPanel {...p} />;
    case "viewpoint":
      if (p.def.id === "aetherveil") {
        return <ViewpointPanel p={p} eyebrow="天空の展望台 · Camera" title="Sky Ring Overlook" lead="The whole floating-ring city opens below the glass deck: pagodas, torii, the river and the ASV-9 on the terrace behind you. Ride the cinematic camera or take a clean high-resolution photo." />;
      }
      return <ViewpointPanel p={p} eyebrow="展望台 · Camera" title="Skyline Viewpoint" lead="The best seat above the neon. Ride the cinematic camera or take a clean high-resolution photo of the street." />;
    case "vending":
      return <VendingPanel {...p} />;
    case "gallery":
      return <GalleryPanel {...p} />;
    case "dango":
      return <DangoPanel {...p} />;
    case "tea":
      return <TeaPanel {...p} />;
    case "fortune":
      return <FortunePanel {...p} />;
    case "rickshaw":
      return <RidePanel p={p} eyebrow="人力車 · Fast travel" title="Rickshaw Stand" lead="The rickshaw is parked and ready. Pick a stop and the runner will carry you along the lantern lane in a moment." />;
    case "bridge":
      return <ViewpointPanel p={p} eyebrow="太鼓橋 · Camera" title="Vermilion Bridge" lead="Koi circle in the stream below and petals drift over the red railings. Ride the cinematic camera across the district or take a clean photo." />;
    case "loft":
      return <LoftPanel {...p} />;
    case "decor":
      return <DecorPanel {...p} />;
    case "kitchen":
      return <KitchenPanel {...p} />;
    case "chill":
      return <ChillPanel {...p} />;
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* daily missions                                                      */
/* ------------------------------------------------------------------ */

export function DailyPanel({
  def,
  save,
  claiming = false,
  onClose,
  onToast,
  onClaim,
}: {
  def: DistrictDef;
  save: WorldSave;
  claiming?: boolean;
  onClose: () => void;
  onToast: (text: string) => void;
  onClaim: () => void;
}) {
  const today = todayKey();
  const daily = normalizeDaily(save.daily, today);
  const missions = dailyMissions(def.id, today);
  const allDone = allMissionsDone(def.id, daily);
  return (
    <>
      <DrawerHead eyebrow="デイリーミッション · Daily" title="Daily Missions" onClose={onClose} />
      <p className="lead">
        Three missions for {def.name}, the same for every player today. Finish all three and claim one aura badge. Missions reset at local midnight.
      </p>
      <div className="mvw-menu-list" style={{ marginTop: 14 }}>
        {missions.map((m) => {
          const done = missionDone(daily, m);
          const current = Math.min(m.target, progressOf(daily, m.id));
          return (
            <div key={m.id} className="mvw-menu-row" data-daily-mission={m.id} data-daily-done={done ? "1" : "0"} style={{ alignItems: "stretch", flexDirection: "column", gap: 4 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
                <b style={{ fontSize: 13, fontWeight: 700 }}>{m.label}</b>
                <span style={{ fontSize: 12, fontWeight: 700, color: done ? "#86efac" : "#f9a8d4", flex: "none" }}>{done ? "Done ✓" : `${current}/${m.target}`}</span>
              </div>
              <Bar value={current} max={m.target} />
            </div>
          );
        })}
      </div>
      <h3>Aura badges</h3>
      <p>
        Badges claimed: <b style={{ color: "#fde68a" }}>{save.badges}</b>. Badges appear next to your name on the <a href={`/worlds/leaderboard?world=${def.id}`} style={{ color: "#67e8f9", textDecoration: "underline" }}>Worlds leaderboard</a>.
      </p>
      <div className="mvw-btn-row">
        {daily.claimed ? (
          <button type="button" className="mvw-btn mvw-btn-ghost" disabled>
            Badge claimed today — new missions tomorrow
          </button>
        ) : (
          <button
            type="button"
            className="mvw-btn"
            data-testid="daily-claim"
            disabled={!allDone || claiming}
            onClick={() => {
              if (allDone) {
                onClaim();
            } else {
                onToast("Finish all three missions first.");
              }
            }}
            title={allDone ? "Claim one aura badge" : "Finish all three missions to claim"}
          >
            {claiming ? "Claiming…" : allDone ? "Claim aura badge" : "Finish all three to claim"}
          </button>
        )}
      </div>
      <div className="mvw-field-note" style={{ marginTop: 10 }}>
        Daily progress is stored in your district save, so it follows your account to other devices.
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* settings                                                            */
/* ------------------------------------------------------------------ */

export function SettingsPanel({
  def,
  settings,
  save,
  saveState,
  onSettings,
  onClose,
  onSaveNow,
  onResetPosition,
}: {
  def: DistrictDef;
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
  const weatherWord = def.id === "sakura-district" ? "petals" : "rain";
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
        <div className="mvw-field-note">{quality.note}. Resolution, bloom, {weatherWord} and shadows change live. Low keeps the same detailed models and district.</div>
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
        <span>District ambience<small>{def.ambienceNote}</small></span>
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
      <p>
        {(def.shardNoun.split(" ")[1] || "shards").replace(/^./, (c) => c.toUpperCase())} recovered: <b style={{ color: "#67e8f9" }}>{save.shards.length}/{def.shardCount}</b> · Play time: <b style={{ color: "#67e8f9" }}>{minutes}m {String(seconds).padStart(2, "0")}s</b> · Photos: <b style={{ color: "#67e8f9" }}>{save.photoCount}</b> · Aura badges: <b style={{ color: "#fde68a" }}>{save.badges}</b>
      </p>
      <div className="mvw-btn-row">
        <button type="button" className="mvw-btn" onClick={onSaveNow}>Save now</button>
        <button type="button" className="mvw-btn mvw-btn-ghost" onClick={onResetPosition}>{def.resetLabel}</button>
        <a className="mvw-btn mvw-btn-ghost" href={`/worlds/leaderboard?world=${def.id}`}>Worlds leaderboard</a>
      </div>
      <div className="mvw-field-note" style={{ marginTop: 10 }}>{label}. Progress is saved in this browser and synced to your account.</div>
    </>
  );
}
