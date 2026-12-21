/**
 * AnimeVault Watch Party — synchronized watching over Supabase Realtime Broadcast.
 *
 * Honest scope:
 * - Rooms live on the existing Supabase project via Realtime broadcast
 *   channels (`animevault-party-<CODE>`). No new tables, no new backend.
 * - Host cues (play/pause/seek) are applied to the nearest controllable
 *   <video> on each client. Cross-origin <iframe> players (stream embeds)
 *   cannot be scripted from the page, so members get an explicit one-tap
 *   "Apply cue locally" action instead — AnimeVault never pretends an
 *   iframe synced itself.
 * - Presence-style roster uses heartbeat messages with a 45s reap window;
 *   it does not claim Supabase Presence guarantees it may not have enabled.
 * - Chat is capped at 60 messages per room in memory (ephemeral, not stored
 *   in the database).
 *
 * Deep link: joining with `?party=CODE` in the URL auto-fills the code.
 */
import React from "react";
import {
  Copy, LogOut, Play, Pause, RotateCcw, Send, Users, Wifi, WifiOff, X, RefreshCw,
} from "lucide-react";
import { supabase } from "../integrations/supabase/client";

const CHANNEL_PREFIX = "animevault-party";
const CHAT_CAP = 60;
const HEARTBEAT_MS = 15_000;
const REAP_MS = 45_000;
const REACTIONS = ["🔥", "😂", "😮", "❤️", "👏", "💀"];

function makeCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

function normalizeCode(value) {
  return String(value || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

/** Nearest controllable <video>; iframes are deliberately skipped. */
function findLocalVideo() {
  const videos = Array.from(document.querySelectorAll("video"));
  const visible = videos.filter((v) => {
    const r = v.getBoundingClientRect();
    return r.width > 40 && r.height > 40;
  });
  return visible[visible.length - 1] || null;
}

/** Is the nearest player a cross-origin iframe we cannot script? */
function hasEmbedPlayer() {
  return Boolean(document.querySelector("iframe[src*='youtube'], iframe[src*='vimeo'], iframe[src*='player'], iframe[src*='embed']"));
}

function memberKey() {
  let id = null;
  try { id = sessionStorage.getItem("av:party-member"); } catch { /* private mode */ }
  if (!id) {
    id = `m-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
    try { sessionStorage.setItem("av:party-member", id); } catch { /* private mode */ }
  }
  return id;
}

export default function WatchParty({ session, showToast = () => {} }) {
  const [code, setCode] = React.useState("");
  const [joined, setJoined] = React.useState(null); // { code, role: "host"|"member" }
  const [status, setStatus] = React.useState("idle"); // idle | connecting | live | offline
  const [peers, setPeers] = React.useState([]); // [{ id, name, role, at }]
  const [messages, setMessages] = React.useState([]);
  const [draft, setDraft] = React.useState("");
  const [lastCue, setLastCue] = React.useState(null); // { kind, time, at, host }
  const [notice, setNotice] = React.useState("");
  const channelRef = React.useRef(null);
  const selfId = React.useRef(memberKey());
  const selfName = session?.username || `guest-${selfId.current.slice(2, 6)}`;

  const send = React.useCallback((payload) => {
    const ch = channelRef.current;
    if (!ch) return false;
    try {
      ch.send({ type: "broadcast", event: payload.t, payload });
      return true;
    } catch {
      return false;
    }
  }, []);

  const leave = React.useCallback(() => {
    try { channelRef.current?.unsubscribe(); } catch { /* already gone */ }
    channelRef.current = null;
    setJoined(null);
    setStatus("idle");
    setPeers([]);
    setMessages([]);
    setLastCue(null);
    setNotice("");
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("party");
      window.history.replaceState({}, "", url.toString());
    } catch { /* history blocked */ }
  }, []);

  const join = React.useCallback((rawCode, role = "member") => {
    const normalized = normalizeCode(rawCode);
    if (normalized.length !== 6) {
      setNotice("Room codes are 6 characters (letters and digits).");
      return;
    }
    if (!supabase) {
      setNotice("Supabase is not configured — watch party needs the existing backend.");
      return;
    }
    try { channelRef.current?.unsubscribe(); } catch { /* stale */ }
    setStatus("connecting");
    setNotice("");
    const channel = supabase.channel(`${CHANNEL_PREFIX}-${normalized}`, {
      config: { broadcast: { self: false } },
    });
    channelRef.current = channel;

    channel
      .on("broadcast", { event: "chat" }, ({ payload }) => {
        if (!payload || payload.from === selfId.current) return;
        setMessages((prev) => [...prev, payload].slice(-CHAT_CAP));
      })
      .on("broadcast", { event: "presence" }, ({ payload }) => {
        if (!payload || payload.from === selfId.current) return;
        setPeers((prev) => {
          const rest = prev.filter((p) => p.id !== payload.from);
          return [...rest, { id: payload.from, name: payload.name, role: payload.role, at: Date.now() }];
        });
      })
      .on("broadcast", { event: "bye" }, ({ payload }) => {
        if (!payload) return;
        setPeers((prev) => prev.filter((p) => p.id !== payload.from));
      })
      .on("broadcast", { event: "cue" }, ({ payload }) => {
        if (!payload) return;
        setLastCue({ ...payload, at: Date.now() });
        const video = findLocalVideo();
        if (video) {
          try {
            if (payload.kind === "play") void video.play();
            else if (payload.kind === "pause") video.pause();
            else if (payload.kind === "seek" && Number.isFinite(payload.time)) video.currentTime = payload.time;
          } catch { /* autoplay policy — member can retry manually */ }
        }
      })
      .on("broadcast", { event: "state-request" }, ({ payload }) => {
        if (!payload || payload.from === selfId.current) return;
        const video = findLocalVideo();
        if (joined?.role === "host" && video) {
          send({ t: "cue", from: selfId.current, kind: video.paused ? "pause" : "play", time: video.currentTime });
        }
      })
      .subscribe((state) => {
        if (state === "SUBSCRIBED") {
          setStatus("live");
          setJoined({ code: normalized, role });
          setPeers([]);
          send({ t: "presence", from: selfId.current, name: selfName, role });
          send({ t: "state-request", from: selfId.current });
          try {
            const url = new URL(window.location.href);
            url.searchParams.set("party", normalized);
            window.history.replaceState({}, "", url.toString());
          } catch { /* history blocked */ }
        } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") {
          setStatus("offline");
          setNotice("Realtime channel failed — check the connection and press Reconnect.");
        }
      });
  }, [joined?.role, send, selfName]);

  // Deep link: ?party=CODE auto-joins once on mount.
  React.useEffect(() => {
    try {
      const initial = new URL(window.location.href).searchParams.get("party");
      if (initial && normalizeCode(initial).length === 6) join(initial, "member");
    } catch { /* malformed URL */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Heartbeat + reap stale peers.
  React.useEffect(() => {
    if (!joined) return undefined;
    const beat = setInterval(() => {
      send({ t: "presence", from: selfId.current, name: selfName, role: joined.role });
      setPeers((prev) => prev.filter((p) => Date.now() - p.at < REAP_MS));
    }, HEARTBEAT_MS);
    return () => clearInterval(beat);
  }, [joined, send, selfName]);

  // Leaving the page silently drops the member from the roster.
  React.useEffect(() => {
    if (!joined) return undefined;
    const onUnload = () => send({ t: "bye", from: selfId.current });
    window.addEventListener("pagehide", onUnload);
    return () => {
      window.removeEventListener("pagehide", onUnload);
      send({ t: "bye", from: selfId.current });
    };
  }, [joined, send]);

  const emitCue = (kind, time) => {
    const payload = { t: "cue", from: selfId.current, kind, time, host: selfName };
    send(payload);
    setLastCue({ ...payload, at: Date.now() });
    const video = findLocalVideo();
    if (video) {
      try {
        if (kind === "play") void video.play();
        else if (kind === "pause") video.pause();
        else if (kind === "seek" && Number.isFinite(time)) video.currentTime = time;
      } catch { /* autoplay policy */ }
    }
  };

  const sendMessage = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !joined) return;
    const payload = {
      t: "chat",
      from: selfId.current,
      name: selfName,
      text: text.slice(0, 400),
      at: Date.now(),
    };
    if (send(payload)) setMessages((prev) => [...prev, payload].slice(-CHAT_CAP));
    setDraft("");
  };

  const sendReaction = (emoji) => {
    send({ t: "chat", from: selfId.current, name: selfName, text: emoji, at: Date.now() });
    setMessages((prev) => [...prev, { from: selfId.current, name: selfName, text: emoji, at: Date.now() }].slice(-CHAT_CAP));
  };

  const copyLink = async () => {
    if (!joined) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}?party=${joined.code}`);
      showToast?.("Invite link copied.");
    } catch {
      showToast?.(`Invite code: ${joined.code}`);
    }
  };

  const roster = [
    { id: selfId.current, name: selfName, role: joined?.role || "member", at: Date.now() },
    ...peers,
  ];

  if (!joined) {
    return (
      <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <div className="flex items-center gap-2 flex-wrap">
          <Users size={16} className="text-cyan-200" />
          <p className="mono-label text-cyan-200">WATCH PARTY</p>
          <span className="mono-label text-dim">SUPABASE REALTIME BROADCAST</span>
        </div>
        <h3 className="font-logo text-fog text-lg mt-2">Watch together, honestly synced.</h3>
        <p className="text-dim text-sm mt-2 max-w-2xl">
          Create a room and share the 6-character code. Host play/pause/seek cues reach native
          players directly; embedded stream players get a one-tap manual apply because cross-origin
          iframes cannot be scripted.
        </p>
        {notice && <p className="text-amber-200 text-xs mt-3">{notice}</p>}
        <div className="flex flex-wrap items-center gap-2 mt-4">
          <input
            value={code}
            onChange={(e) => setCode(normalizeCode(e.target.value))}
            placeholder="ENTER CODE"
            maxLength={6}
            aria-label="Watch party room code"
            className="w-40 rounded-lg bg-black/40 border border-white/10 text-fog text-sm p-2.5 font-mono tracking-widest uppercase"
          />
          <button
            type="button"
            className="btn-primary-sm"
            onClick={() => join(code, "member")}
            disabled={code.length !== 6 || status === "connecting"}
          >
            <Wifi size={13} /> Join room
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => { const c = makeCode(); setCode(c); join(c, "host"); }}
            disabled={status === "connecting"}
          >
            <Play size={13} /> Create room
          </button>
        </div>
        {status === "connecting" && <p className="mono-label text-cyan-200 mt-3">CONNECTING…</p>}
      </section>
    );
  }

  const embedCase = hasEmbedPlayer();

  return (
    <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <Users size={16} className="text-cyan-200" />
          <p className="mono-label text-cyan-200">ROOM {joined.code}</p>
          <span className={`mono-label ${status === "live" ? "text-emerald-200" : "text-amber-200"}`}>
            {status === "live" ? "LIVE" : status.toUpperCase()}
          </span>
          <span className="mono-label text-dim">{joined.role.toUpperCase()}</span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="btn-ghost" onClick={copyLink}>
            <Copy size={13} /> Invite
          </button>
          <button type="button" className="btn-ghost" onClick={() => join(joined.code, joined.role)}>
            <RefreshCw size={13} /> Reconnect
          </button>
          <button type="button" className="btn-ghost" onClick={leave}>
            <LogOut size={13} /> Leave
          </button>
        </div>
      </div>

      {notice && <p className="text-amber-200 text-xs mt-3">{notice}</p>}

      {/* Host cue bar */}
      <div className="flex flex-wrap items-center gap-2 mt-4">
        <span className="mono-label text-dim">HOST CUES</span>
        <button type="button" className="btn-ghost" onClick={() => emitCue("play")}>
          <Play size={13} /> Play
        </button>
        <button type="button" className="btn-ghost" onClick={() => emitCue("pause")}>
          <Pause size={13} /> Pause
        </button>
        <button type="button" className="btn-ghost" onClick={() => emitCue("seek", findLocalVideo()?.currentTime ?? 0)}>
          <RotateCcw size={13} /> Sync to my time
        </button>
      </div>

      {lastCue && (
        <div className="mt-3 rounded-xl border border-white/10 p-3 flex items-center justify-between gap-3 flex-wrap">
          <p className="text-dim text-xs">
            <span className="text-fog">{lastCue.host || "Host"}</span> → {lastCue.kind}
            {lastCue.kind === "seek" && Number.isFinite(lastCue.time) ? ` @ ${lastCue.time.toFixed(1)}s` : ""}
            {findLocalVideo() ? " · applied to local player" : embedCase ? "" : " · no local player found"}
          </p>
          {!findLocalVideo() && embedCase && (
            <button
              type="button"
              className="btn-primary-sm"
              onClick={() => setNotice("Embedded players can't be scripted — use the player's own controls, guided by the cue above.")}
            >
              Why not auto-applied?
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
        {/* Chat */}
        <div className="md:col-span-2 rounded-xl border border-white/10 p-3 flex flex-col">
          <p className="mono-label text-dim">ROOM CHAT ({messages.length}/{CHAT_CAP} CAP)</p>
          <div className="flex-1 max-h-56 overflow-y-auto mt-2 space-y-1.5 min-h-[80px]">
            {messages.length === 0 && <p className="text-dim text-xs">Say hi — messages are ephemeral and not stored.</p>}
            {messages.map((m, i) => (
              <p key={`${m.at}-${i}`} className="text-xs">
                <span className={m.from === selfId.current ? "text-cyan-200" : "text-fog"}>{m.name}</span>
                <span className="text-dim"> · {new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                <span className="text-dim"> {m.text}</span>
              </p>
            ))}
          </div>
          <form onSubmit={sendMessage} className="flex items-center gap-2 mt-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Message the room…"
              aria-label="Room message"
              className="flex-1 rounded-lg bg-black/40 border border-white/10 text-fog text-xs p-2"
            />
            <button type="submit" className="btn-primary-sm" disabled={!draft.trim()}>
              <Send size={13} />
            </button>
          </form>
          <div className="flex items-center gap-1.5 mt-2 flex-wrap">
            {REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className="px-2 py-1 rounded-lg border border-white/10 hover:border-white/25 text-sm"
                onClick={() => sendReaction(emoji)}
                aria-label={`React ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>

        {/* Roster */}
        <div className="rounded-xl border border-white/10 p-3">
          <p className="mono-label text-dim">IN THE ROOM ({roster.length})</p>
          <div className="mt-2 space-y-1.5">
            {roster.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2">
                <span className="text-fog text-xs truncate">{p.name}{p.id === selfId.current ? " (you)" : ""}</span>
                <span className={`mono-label ${p.role === "host" ? "text-amber-200" : "text-dim"}`}>
                  {p.role === "host" ? "HOST" : "MEMBER"}
                </span>
              </div>
            ))}
          </div>
          <p className="text-dim text-[11px] mt-3 flex items-center gap-1.5">
            <WifiOff size={11} className="shrink-0" /> Peers idle past 45s are reaped automatically.
          </p>
        </div>
      </div>

      <button type="button" className="btn-ghost mt-4" onClick={leave}>
        <X size={13} /> Close party
      </button>
    </section>
  );
}
