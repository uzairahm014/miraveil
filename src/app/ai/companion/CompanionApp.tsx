"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Brain,
  Briefcase,
  Check,
  Coffee,
  Compass,
  Gamepad2,
  Heart,
  Loader2,
  Moon,
  Music,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { INTERESTS, jsonFetch } from "../client-data";
import {
  ACCESSORY_META,
  BOTTOM_META,
  DEFAULT_CONFIG,
  DEFAULT_STATE,
  DRESS_META,
  HAIR_META,
  OUTFIT_META,
  PERSONALITY_META,
  RELATIONSHIP_META,
  ROOM_META,
  SHOES_META,
  TOP_META,
  type ApiData,
  type ChatLine,
  type CompanionConfig,
  type Personality,
  type Routine,
} from "./types";
const CompanionAvatar = dynamic(() => import("./CompanionAvatar"), { ssr: false, loading: () => <div className="aspect-[4/5] rounded-[20px] border border-white/[0.08] bg-[#080910]" /> });
import { ROOM_ITEMS } from "@/lib/companionCatalog";
import {
  classifyEmotion,
  DEFAULT_VOICE_PREFS,
  EMOTION_META,
  loadVoicePrefs,
  saveVoicePrefs,
  speechSafetyMs,
  type EmotionId,
  type VoicePrefs,
} from "./voice";

// Kept outside the component so React's development remount does not swallow
// the first real notification while the baseline is being seeded.
const notificationWatch = { seeded: false, openedAt: Date.now(), seen: new Set<string>() };

const GARMENT_SHOP: { kind: "top" | "bottom" | "dress" | "shoes" | "hair"; id: string; label: string; slot: string }[] = [
  { kind: "top", id: "tee", label: "Fitted tee", slot: "Top" },
  { kind: "top", id: "hoodie", label: "Oversized hoodie", slot: "Top" },
  { kind: "top", id: "jacket", label: "Cropped jacket", slot: "Top" },
  { kind: "top", id: "cardigan", label: "Long cardigan", slot: "Top" },
  { kind: "bottom", id: "jeans", label: "Jeans", slot: "Bottom" },
  { kind: "bottom", id: "skirt", label: "Pleated skirt", slot: "Bottom" },
  { kind: "bottom", id: "cargo", label: "Cargo trousers", slot: "Bottom" },
  { kind: "dress", id: "dress", label: "Soft dress", slot: "Dress" },
  { kind: "dress", id: "slip", label: "Satin slip dress", slot: "Dress" },
  { kind: "shoes", id: "sneakers", label: "Sneakers", slot: "Shoes" },
  { kind: "shoes", id: "boots", label: "Lace boots", slot: "Shoes" },
  { kind: "shoes", id: "loafers", label: "Leather loafers", slot: "Shoes" },
  { kind: "hair", id: "long", label: "Long hair", slot: "Hair" },
  { kind: "hair", id: "bob", label: "Short bob", slot: "Hair" },
  { kind: "hair", id: "twin", label: "Twin tails", slot: "Hair" },
];

const IDLE_QUESTIONS = [
  "What was the best part of your day?",
  "If we went out tonight, where would we go?",
  "Do you want to watch something with me?",
  "What are you working on at the moment?",
  "Can I ask you something a little personal?",
  "What song have you had on repeat?",
  "Did you eat today? Properly?",
  "What would your perfect quiet night look like?",
  "Do you remember the first thing we talked about?",
  "If you could live anywhere in the city, where would it be?",
  "Want me to make us something? I am not a great cook.",
  "You look tired. Do you want to just sit here for a bit?",
];

const ROUTINE_ICON: Record<Routine["icon"], typeof Moon> = {
  sleep: Moon,
  eat: Coffee,
  study: BookOpen,
  explore: Compass,
  work: Briefcase,
  relax: Music,
  wake: Sun,
};

export default function CompanionApp({ signedIn }: { signedIn: boolean }) {
  const [data, setData] = useState<ApiData | null>(null);
  const [loading, setLoading] = useState(signedIn);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [message, setMessage] = useState("");
  const [talking, setTalking] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatNotice, setChatNotice] = useState<string | null>(null);
  const [roomOpen, setRoomOpen] = useState(false);
  const chatEnd = useRef<HTMLDivElement>(null);
  const messageInput = useRef<HTMLInputElement>(null);
  const [idleAsk, setIdleAsk] = useState<string | null>(null);
  const [shopBusy, setShopBusy] = useState<string | null>(null);
  const [claimBusy, setClaimBusy] = useState(false);
  const [reactionSignal, setReactionSignal] = useState(0);
  const [activitySignal, setActivitySignal] = useState(0);
  const [resting, setResting] = useState(false);
  const [reactionNote, setReactionNote] = useState<string | null>(null);
  const idleCount = useRef(0);
  const restTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (restTimer.current) clearTimeout(restTimer.current);
  }, []);

  const reactionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* ------------------------------------------------------------------ */
  /* voice, lip-sync and animated emotions                               */
  /* ------------------------------------------------------------------ */

  const [voiceSupported, setVoiceSupported] = useState(false);
  const [voicePrefs, setVoicePrefs] = useState<VoicePrefs>({ ...DEFAULT_VOICE_PREFS });
  const voicePrefsRef = useRef<VoicePrefs>({ ...DEFAULT_VOICE_PREFS });
  voicePrefsRef.current = voicePrefs;
  const [voices, setVoices] = useState<{ voiceURI: string; name: string; lang: string }[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [emotion, setEmotion] = useState<EmotionId>("neutral");
  const emotionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speechSafetyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [memoryText, setMemoryText] = useState("");
  const [memoryBusy, setMemoryBusy] = useState(false);

  useEffect(() => {
    const supported =
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      typeof window.SpeechSynthesisUtterance !== "undefined";
    setVoiceSupported(supported);
    setVoicePrefs(loadVoicePrefs());
    if (!supported) return;
    const synth = window.speechSynthesis;
    const refreshVoices = () => {
      try {
        setVoices(synth.getVoices().map((voice) => ({ voiceURI: voice.voiceURI, name: voice.name, lang: voice.lang })));
      } catch {
        setVoices([]);
      }
    };
    refreshVoices();
    try {
      synth.addEventListener("voiceschanged", refreshVoices);
    } catch {
      /* older browsers use onvoiceschanged only */
    }
    const poll = setTimeout(refreshVoices, 600);
    return () => {
      clearTimeout(poll);
      try {
        synth.removeEventListener("voiceschanged", refreshVoices);
      } catch {
        /* ignore */
      }
    };
  }, []);

  const stopSpeaking = useCallback(() => {
    if (speechSafetyTimer.current) {
      clearTimeout(speechSafetyTimer.current);
      speechSafetyTimer.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
    setSpeaking(false);
  }, []);

  useEffect(() => {
    return () => {
      if (emotionTimer.current) clearTimeout(emotionTimer.current);
      if (speechSafetyTimer.current) clearTimeout(speechSafetyTimer.current);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          /* ignore */
        }
      }
    };
  }, []);

  /** Speak one reply through the browser voice. Real audio, no recording leaves the device. */
  const speak = useCallback((text: string) => {
    const clean = String(text ?? "").trim();
    if (!clean || !voicePrefsRef.current.on) return;
    if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof window.SpeechSynthesisUtterance === "undefined") return;
    const synth = window.speechSynthesis;
    if (speechSafetyTimer.current) {
      clearTimeout(speechSafetyTimer.current);
      speechSafetyTimer.current = null;
    }
    try {
      synth.cancel();
    } catch {
      /* ignore */
    }
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (speechSafetyTimer.current) {
        clearTimeout(speechSafetyTimer.current);
        speechSafetyTimer.current = null;
      }
      setSpeaking(false);
    };
    let utterance: SpeechSynthesisUtterance;
    try {
      utterance = new window.SpeechSynthesisUtterance(clean);
    } catch {
      return;
    }
    const prefs = voicePrefsRef.current;
    utterance.lang = "en-US";
    utterance.rate = prefs.rate;
    utterance.pitch = 1;
    try {
      const chosen = synth.getVoices().find((voice) => voice.voiceURI === prefs.voiceURI);
      if (chosen) {
        utterance.voice = chosen;
        utterance.lang = chosen.lang || "en-US";
      }
    } catch {
      /* keep the default voice */
    }
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = finish;
    utterance.onerror = finish;
    setSpeaking(true);
    // Some browsers never fire onend (tab switch, missing voice). This safety
    // timer closes the mouth again so lip-sync can never stay stuck on.
    speechSafetyTimer.current = setTimeout(finish, speechSafetyMs(clean));
    try {
      synth.speak(utterance);
    } catch {
      finish();
    }
  }, []);

  const applyEmotion = useCallback((next: EmotionId, holdMs = 5200) => {
    setEmotion(next);
    if (emotionTimer.current) clearTimeout(emotionTimer.current);
    if (next !== "neutral") {
      emotionTimer.current = setTimeout(() => setEmotion("neutral"), holdMs);
    }
  }, []);

  const updateVoicePrefs = useCallback((patch: Partial<VoicePrefs>) => {
    setVoicePrefs((prev) => {
      const next = { ...prev, ...patch };
      saveVoicePrefs(next);
      return next;
    });
  }, []);

  const load = useCallback(
    async (silent = false) => {
      if (!signedIn) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const hour = new URLSearchParams(window.location.search).get("hour");
        const query = hour && /^\d{1,2}$/.test(hour) ? `?hour=${hour}` : "";
        const next = await jsonFetch<ApiData>(`/api/ai/companion${query}`);
        setData(next);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Could not load your companion.");
      } finally {
        setLoading(false);
      }
    },
    [signedIn],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!signedIn) return;
    const timer = setInterval(() => void load(true), 5 * 60_000);
    return () => clearInterval(timer);
  }, [load, signedIn]);

  useEffect(() => {
    if (!signedIn) return;
    jsonFetch<{ messages: { id: string; role: string; content: string }[] }>("/api/ai/chat?thread=companion")
      .then((history) =>
        setChat(
          history.messages
            .filter((item) => item.role === "user" || item.role === "assistant")
            .map((item) => ({
              id: item.id,
              role: item.role as "user" | "assistant",
              content: item.content,
            })),
        ),
      )
      .catch(() => undefined);
  }, [signedIn]);

  useEffect(() => {
    const node = chatEnd.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [chat, talking]);

  useEffect(() => {
    if (!data?.companion || talking) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible" || idleCount.current >= 3) return;
      setIdleAsk(IDLE_QUESTIONS[Math.floor(Math.random() * IDLE_QUESTIONS.length)]);
      idleCount.current += 1;
    }, 42_000);
    return () => clearInterval(timer);
  }, [data?.companion, talking]);

  const companion = data?.companion ?? null;

  // She notices new activity while the room is open. This is a quiet reaction:
  // one expression and one gesture, plus a small inline line. Nothing opens.
  useEffect(() => {
    if (!signedIn || !companion) return;
    let cancelled = false;
    const look = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch("/api/community/notifications", { cache: "no-store" });
        if (!response.ok) return;
        const payload = (await response.json()) as { notifications?: { id: string }[] };
        const ids = (payload.notifications ?? []).map((item) => item.id);
        if (!notificationWatch.seeded) {
          notificationWatch.seeded = true;
          // Only the first two seconds are a baseline. Anything after that is
          // new activity, even if a remount or a slow request delayed the poll.
          if (Date.now() - notificationWatch.openedAt < 2000) {
            for (const id of ids) notificationWatch.seen.add(id);
            return;
          }
        }
        if (cancelled) return;
        const fresh = ids.filter((id) => !notificationWatch.seen.has(id));
        for (const id of ids) notificationWatch.seen.add(id);
        if (fresh.length) {
          setReactionSignal((value) => value + 1);
          setActivitySignal((value) => value + 1);
          setReactionNote(`${companion.config.name} noticed a new notification.`);
          if (reactionTimer.current) clearTimeout(reactionTimer.current);
          // Keep the line visible long enough for a person to read it and for
          // the visual test to catch it after the next poll.
          reactionTimer.current = setTimeout(() => setReactionNote(null), 12_000);
        }
      } catch {
        /* A notification poll must never break the room. */
      }
    };
    void look();
    const timer = setInterval(() => void look(), 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
      if (reactionTimer.current) clearTimeout(reactionTimer.current);
    };
  }, [companion, signedIn]);

  async function createCompanion(config: CompanionConfig, mode: "create" | "update") {
    setBusyAction("save");
    setError(null);
    try {
      const result = await jsonFetch<{ companion: ApiData["companion"] }>("/api/ai/companion", {
        method: "POST",
        body: JSON.stringify({ action: mode, config }),
      });
      setData((prev) => ({
        companion: result.companion,
        hasModel: prev?.hasModel ?? false,
        account: prev?.account,
      }));
      setEditing(false);
      setToast(mode === "create" ? `${config.name} moved in.` : "Saved.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save your companion.");
    } finally {
      setBusyAction(null);
    }
  }

  function wear(partial: Partial<CompanionConfig>) {
    if (!companion) return;
    setActivitySignal((value) => value + 1);
    void createCompanion({ ...companion.config, ...partial }, "update");
  }

  async function act(which: "feed" | "play" | "rest" | "study") {
    if (!companion) return;
    setBusyAction(which);
    applyEmotion(which === "feed" || which === "play" ? "happy" : which === "rest" ? "relaxed" : "neutral");
    setActivitySignal((value) => value + 1);
    // Rest puts her in the bed for a while. Any other action gets her up.
    if (restTimer.current) clearTimeout(restTimer.current);
    setResting(which === "rest");
    if (which === "rest") restTimer.current = setTimeout(() => setResting(false), 30_000);
    setError(null);
    try {
      const result = await jsonFetch<{ companion: ApiData["companion"]; message?: string }>("/api/ai/companion", {
        method: "POST",
        body: JSON.stringify({ action: "act", which }),
      });
      setData((prev) => (prev ? { ...prev, companion: result.companion } : prev));
      setToast(result.message ?? "Done.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That action failed.");
    } finally {
      setBusyAction(null);
    }
  }

  async function shop(action: "buy" | "place" | "move" | "remove", itemId: string, extra: Record<string, number> = {}) {
    if (!companion) return;
    setShopBusy(itemId);
    setError(null);
    try {
      const result = await jsonFetch<{ companion: ApiData["companion"]; message?: string; account?: ApiData["account"] }>(
        "/api/ai/companion",
        { method: "POST", body: JSON.stringify({ action, itemId, ...extra }) },
      );
      setData((prev) =>
        prev
          ? { ...prev, companion: result.companion, account: result.account ?? prev.account }
          : prev,
      );
      setToast(result.message ?? "Room updated.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The room shop failed.");
    } finally {
      setShopBusy(null);
    }
  }

  async function claimDaily() {
    if (claimBusy) return;
    setClaimBusy(true);
    setError(null);
    try {
      const result = await jsonFetch<{ awarded: boolean; points: number; rewards?: { points: number } }>(
        "/api/community/checkin",
        { method: "POST" },
      );
      setData((prev) =>
        prev?.account
          ? { ...prev, account: { ...prev.account, points: result.rewards?.points ?? prev.account.points } }
          : prev,
      );
      setToast(result.awarded ? "Daily check-in: +5 points." : "Daily check-in already claimed today.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not claim the daily points.");
    } finally {
      setClaimBusy(false);
    }
  }

  async function reset() {
    if (!companion) return;
    if (!window.confirm(`Delete ${companion.config.name} and her saved state? This cannot be undone.`)) return;
    stopSpeaking();
    applyEmotion("neutral");
    setBusyAction("reset");
    try {
      await jsonFetch("/api/ai/companion", { method: "POST", body: JSON.stringify({ action: "reset" }) });
      setData((prev) => (prev ? { ...prev, companion: null } : prev));
      setChat([]);
      setToast("Companion removed.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not remove the companion.");
    } finally {
      setBusyAction(null);
    }
  }

  async function talk(textOverride?: string) {
    const text = (textOverride ?? message).trim();
    if (!text || talking || !companion) return;
    stopSpeaking();
    setTalking(true);
    setActivitySignal((value) => value + 1);
    setIdleAsk(null);
    idleCount.current = 0;
    setChatError(null);
    setChatNotice(null);
    setMessage("");
    const userLine: ChatLine = { id: crypto.randomUUID(), role: "user", content: text };
    setChat((prev) => [...prev, userLine]);
    try {
      const result = await jsonFetch<{
        companion: ApiData["companion"];
        reply: { text: string; source: "model" | "scripted"; notice: string | null; memory?: string | null };
      }>("/api/ai/companion", {
        method: "POST",
        body: JSON.stringify({ action: "talk", message: text }),
      });
      setData((prev) => (prev ? { ...prev, companion: result.companion } : prev));
      setChat((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: result.reply.text,
          source: result.reply.source,
          notice: result.reply.notice,
        },
      ]);
      applyEmotion(classifyEmotion(result.reply.text));
      if (voicePrefsRef.current.on) speak(result.reply.text);
      if (result.reply.notice) setChatNotice(result.reply.notice);
    } catch (caught) {
      setChatError(caught instanceof Error ? caught.message : "She did not answer.");
    } finally {
      setTalking(false);
    }
  }

  async function memoryOp(op: "add" | "remove" | "clear", payload: Record<string, string> = {}) {
    if (!companion || memoryBusy) return;
    setMemoryBusy(true);
    setError(null);
    try {
      const result = await jsonFetch<{ companion: ApiData["companion"]; message?: string }>("/api/ai/companion", {
        method: "POST",
        body: JSON.stringify({ action: "memory", op, ...payload }),
      });
      setData((prev) => (prev ? { ...prev, companion: result.companion } : prev));
      if (result.message) setToast(result.message);
      if (op === "add") {
        setMemoryText("");
        applyEmotion("happy", 3200);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update memories.");
    } finally {
      setMemoryBusy(false);
    }
  }

  if (!signedIn) {
    return (
      <div className="mx-auto max-w-4xl pt-6">
        <div className="grid items-center gap-6 md:grid-cols-[1fr_1fr]">
          <div>
            <p className="eyebrow">AI Companion</p>
            <h1 className="display mt-3 text-4xl">
              Someone who lives <span className="serif text-gradient">after dark.</span>
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#9a9ab0]">
              Create an original companion with a room, a routine, moods and a memory of your last visit. Sign in to
              make her yours — the preview here is not a live character.
            </p>
            <div className="mt-5 flex gap-2">
              <Link href="/login" className="btn btn-primary">
                Sign in
              </Link>
              <Link href="/signup" className="btn">
                Create account
              </Link>
            </div>
            <p className="mt-4 flex items-center gap-1.5 text-[0.68rem] text-[#6f7083]">
              <ShieldCheck size={12} /> No background process runs. Needs are recalculated from saved timestamps.
            </p>
          </div>
          <div className="relative">
            <CompanionAvatar
              config={DEFAULT_CONFIG}
              state={DEFAULT_STATE}
              routine={{ activity: "Preview", detail: "A preview of the 3D room.", icon: "relax" }}
            />
          </div>
        </div>
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4">
        <div className="eclipse-loader" />
        <p className="eyebrow">Waking the room</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="mx-auto mt-8 max-w-lg panel p-6 text-center">
        <AlertTriangle size={20} className="mx-auto text-rose-300" />
        <p className="mt-3 text-sm">{error}</p>
        <button className="btn btn-sm mt-3" onClick={() => void load()}>
          Try again
        </button>
      </div>
    );
  }

  if (!companion && !editing) {
    return (
      <div className="mx-auto max-w-5xl pt-4">
        <header className="mb-5">
          <p className="eyebrow">AI Companion</p>
          <h1 className="display mt-2 text-4xl">Create your companion.</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#9a9ab0]">
            Pick a look, a personality and a room. She keeps a routine, has needs and remembers the last time you were
            here. Everything is stored on your account.
          </p>
        </header>
        <Creator
          initial={DEFAULT_CONFIG}
          submitLabel="Create companion"
          busy={busyAction === "save"}
          error={error}
          onSubmit={(config) => void createCompanion(config, "create")}
        />
      </div>
    );
  }

  if (editing && companion) {
    return (
      <div className="mx-auto max-w-5xl pt-4">
        <header className="mb-5 flex items-center justify-between gap-3">
          <div>
            <p className="eyebrow">Edit companion</p>
            <h1 className="display mt-2 text-3xl">Change her look, bond or room.</h1>
          </div>
          <button className="btn btn-sm" onClick={() => setEditing(false)}>
            Cancel
          </button>
        </header>
        <Creator
          initial={companion.config}
          submitLabel="Save changes"
          busy={busyAction === "save"}
          error={error}
          onCancel={() => setEditing(false)}
          onSubmit={(config) => void createCompanion(config, "update")}
        />
      </div>
    );
  }

  if (!companion) return null;

  const RoutineIcon = ROUTINE_ICON[companion.routine.icon] ?? Moon;

  return (
    <div className="mx-auto max-w-6xl pt-2">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-5">
        <div>
          <p className="eyebrow">AI Companion</p>
          <h1 className="display mt-2 text-4xl sm:text-5xl">{companion.config.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="chip chip-accent">{companion.config.personality}</span>
            <span className="chip">{ROOM_META.find((room) => room.id === companion.config.room)?.label}</span>
            <span className="chip">{data?.hasModel ? "Free-form chat · your model" : "Scripted voice · no model"}</span>
            <span className="chip">
              {RELATIONSHIP_META.find((item) => item.id === companion.config.relationship)?.label ?? "Friend"}
            </span>
            <span className="chip">Bond {companion.state.affection}</span>
          </div>
        </div>
        <div className="flex gap-1.5">
          <button className="btn btn-sm" onClick={() => setEditing(true)}>
            <Pencil size={13} /> Edit
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => void reset()} disabled={busyAction === "reset"}>
            <RotateCcw size={13} /> Start over
          </button>
        </div>
      </header>

      {companion.awaySummary && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5 text-[0.76rem] leading-relaxed text-[#b9b9c9]">
          <Moon size={15} className="mt-0.5 shrink-0 text-[#c4b5fd]" />
          <span className="flex-1">{companion.awaySummary}</span>
          <button
            className="text-[#6f7083] hover:text-white"
            aria-label="Dismiss away summary"
            onClick={() => setData((prev) => (prev?.companion ? { ...prev, companion: { ...prev.companion, awaySummary: null } } : prev))}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {toast && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-3.5 py-2.5 text-[0.76rem] text-emerald-200">
          <Check size={14} /> <span className="flex-1">{toast}</span>
          <button onClick={() => setToast(null)} aria-label="Dismiss" className="text-emerald-200/70 hover:text-white">
            <X size={13} />
          </button>
        </div>
      )}

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-400/[0.06] px-3.5 py-2.5 text-[0.76rem] text-rose-200">
          <AlertTriangle size={14} className="mt-0.5" /> {error}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <div className="relative">
            {roomOpen ? (
              <CompanionAvatar
                config={companion.config}
                state={companion.state}
                routine={companion.routine}
                reactionSignal={reactionSignal}
                activitySignal={activitySignal}
                sleeping={resting}
                speaking={speaking}
                emotionExpression={EMOTION_META[emotion].expression}
              />
            ) : (
              <div
                data-testid="room-placeholder"
                className="grid aspect-[4/5] place-items-center rounded-[20px] border border-white/[0.08] bg-[#080910] p-6 text-center"
              >
                <div>
                  <p className="display text-xl">The room is ready.</p>
                  <p className="mt-2 text-[0.8rem] text-[#c2c2d4]">Load the 3D character when you want to see her.</p>
                  <button type="button" className="btn btn-primary mt-4" onClick={() => setRoomOpen(true)}>
                    Open the room
                  </button>
                </div>
              </div>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span
                data-testid="companion-emotion"
                data-emotion={emotion}
                className="chip"
                title="Animated expression on the 3D character"
              >
                Emotion: {EMOTION_META[emotion].label}
              </span>
              {speaking && (
                <span data-testid="companion-speaking" className="chip chip-accent">
                  Speaking…
                </span>
              )}
            </div>
            {reactionNote && (
              <p
                data-testid="companion-reaction"
                className="mt-2 rounded-full border border-pink-300/20 bg-pink-300/[0.07] px-3 py-1.5 text-[0.66rem] text-pink-100/90"
              >
                {reactionNote}
              </p>
            )}
            {idleAsk && (
              <div className="mt-2 rounded-2xl rounded-tr-sm border border-white/10 bg-[#0d0b18]/95 p-3 text-[0.74rem] leading-relaxed text-[#e4e2f0] shadow-xl">
                <p className="text-[0.58rem] uppercase tracking-[0.16em] text-[color:var(--t-accent-2)]">
                  {companion.config.name} asks
                </p>
                <p className="mt-1">{idleAsk}</p>
                <div className="mt-2 flex gap-2">
                  <button
                    className="chip chip-accent"
                    onClick={() => {
                      setMessage("");
                      messageInput.current?.focus();
                    }}
                  >
                    Reply
                  </button>
                  <button className="chip" onClick={() => setIdleAsk(null)}>
                    Later
                  </button>
                </div>
              </div>
            )}
            <div className="glass mt-2 flex items-center gap-3 rounded-xl px-3.5 py-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: "color-mix(in srgb, var(--t-accent) 22%, transparent)" }}>
                <RoutineIcon size={15} />
              </span>
              <div className="min-w-0">
                <p className="text-[0.78rem]">{companion.routine.activity}</p>
                <p className="truncate text-[0.66rem] text-[#a6a6b8]">{companion.routine.detail}</p>
              </div>
            </div>
          </div>

          <section className="panel flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3">
              <div className="flex items-center gap-2">
                <Heart size={14} style={{ color: "var(--t-accent)" }} />
                <h2 className="text-sm font-medium">Talk to {companion.config.name}</h2>
              </div>
              <span className={`chip ${data?.hasModel ? "chip-accent" : ""}`}>
                {data?.hasModel ? "Model voice" : "Scripted voice"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.07] bg-white/[0.02] px-4 py-2.5" data-testid="companion-voice-bar">
              <button
                type="button"
                className={`chip ${voicePrefs.on ? "chip-accent" : ""}`}
                data-testid="companion-voice-toggle"
                aria-pressed={voicePrefs.on}
                disabled={!voiceSupported}
                title={voiceSupported ? "Speak replies with your browser voice" : "This browser has no speech synthesis"}
                onClick={() => {
                  const next = !voicePrefs.on;
                  updateVoicePrefs({ on: next });
                  if (!next) stopSpeaking();
                }}
              >
                {voicePrefs.on ? <Volume2 size={12} /> : <VolumeX size={12} />} Voice {voicePrefs.on ? "on" : "off"}
              </button>
              <select
                className="rounded-full border border-white/10 bg-black/40 px-2.5 py-1 text-[0.62rem] text-[#e4e2f0] outline-none"
                data-testid="companion-voice-select"
                aria-label="Companion voice"
                value={voicePrefs.voiceURI}
                disabled={!voiceSupported || voices.length === 0}
                onChange={(event) => updateVoicePrefs({ voiceURI: event.target.value })}
              >
                <option value="">System default</option>
                {voices.map((voice) => (
                  <option key={voice.voiceURI} value={voice.voiceURI}>
                    {voice.name} ({voice.lang})
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1.5 text-[0.62rem] text-[#9a9ab0]">
                Rate
                <input
                  type="range"
                  min={0.7}
                  max={1.4}
                  step={0.05}
                  value={voicePrefs.rate}
                  data-testid="companion-voice-rate"
                  aria-label="Voice speed"
                  disabled={!voiceSupported}
                  onChange={(event) => updateVoicePrefs({ rate: Number(event.target.value) || 1 })}
                  className="w-16"
                />
                <span className="w-7 tabular-nums text-[#c2c2d4]">{voicePrefs.rate.toFixed(2)}×</span>
              </label>
              <button type="button" className="chip" data-testid="companion-voice-stop" onClick={stopSpeaking} disabled={!speaking}>
                <Square size={10} /> Stop
              </button>
              <span className="w-full text-[0.58rem] leading-relaxed text-[#6f7083]">
                {voiceSupported
                  ? "Voices come from your browser and operating system. Some devices offer none. Speech stays on this device."
                  : "Speech synthesis is not available in this browser."}
              </span>
            </div>

            <div ref={chatEnd} className="max-h-[380px] min-h-[220px] flex-1 space-y-3 overflow-y-auto p-4">
              {chat.length === 0 && (
                <div className="py-6 text-center">
                  <p className="text-[0.82rem] text-[#b9b9c9]">
                    {companion.config.name} is {companion.routine.activity.toLowerCase()}.
                  </p>
                  <p className="mt-1 text-[0.7rem] text-[#6f7083]">Say hello, ask about her day, or offer food.</p>
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    {["How was your day?", "What are you working on?", "Want to play something?"].map((line) => (
                      <button key={line} className="chip" onClick={() => void talk(line)}>
                        {line}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {chat.map((line) => (
                <div key={line.id} className={`flex gap-2 ${line.role === "user" ? "flex-row-reverse" : ""}`}>
                  <div
                    className="max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[0.8rem] leading-relaxed whitespace-pre-wrap"
                    style={{
                      background:
                        line.role === "assistant"
                          ? "color-mix(in srgb, var(--t-accent) 10%, rgba(255,255,255,0.02))"
                          : "rgba(255,255,255,0.06)",
                      border:
                        line.role === "assistant"
                          ? "1px solid color-mix(in srgb, var(--t-accent) 24%, transparent)"
                          : "1px solid rgba(255,255,255,0.08)",
                    }}
                  >
                    {line.content}
                    {line.role === "assistant" && line.source && (
                      <span className="mt-1.5 block text-[0.58rem] uppercase tracking-[0.14em] text-[#6f7083]">
                        {line.source === "model" ? "Your model" : "Scripted line — not AI-generated"}
                      </span>
                    )}
                  </div>
                </div>
              ))}
              {talking && (
                <p className="flex items-center gap-2 text-[0.68rem] text-[#6f7083]">
                  <Loader2 size={12} className="animate-spin" /> {companion.config.name} is thinking…
                </p>
              )}
            </div>

            {chatError && (
              <p className="mx-4 mb-2 rounded-lg border border-rose-400/20 bg-rose-400/[0.06] px-3 py-2 text-[0.7rem] text-rose-200">
                {chatError}
              </p>
            )}
            {chatNotice && (
              <p className="mx-4 mb-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[0.68rem] text-[#9a9ab0]">
                {chatNotice}
              </p>
            )}

            <div className="flex items-end gap-2 border-t border-white/[0.07] p-3">
              <input
                ref={messageInput}
                className="input py-2.5 text-[0.82rem]"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void talk();
                  }
                }}
                placeholder={`Message ${companion.config.name}…`}
                aria-label="Message your companion"
                disabled={talking}
              />
              <button className="btn btn-primary px-4 py-2.5" onClick={() => void talk()} disabled={talking || !message.trim()}>
                {talking ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              </button>
            </div>
            <p className="px-4 pb-3 text-[0.62rem] leading-relaxed text-[#5f6074]">
              {data?.hasModel
                ? "Replies come from the model you connected. The persona and current needs are sent as context."
                : "No model is connected, so replies are short scripted lines from her persona. They are not AI-generated. Connect a model in AI Studio for free-form chat."}
            </p>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="panel p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">Needs</h2>
              <span className="text-[0.62rem] text-[#5f6074]">Simulated</span>
            </div>
            <div className="mt-3 space-y-3">
              <Need label="Energy" value={companion.state.energy} colour="#22d3ee" />
              <Need label="Mood" value={companion.state.mood} colour="#a78bfa" />
              <Need label="Fullness" value={100 - companion.state.hunger} colour="#fbbf24" />
              <Need label="Bond" value={companion.state.affection} colour="#f472b6" />
            </div>
            <p className="mt-3 text-[0.64rem] leading-relaxed text-[#5f6074]">
              Needs fall while you are away and are recalculated from her saved timestamp. No background process runs.
            </p>
          </section>

          <section className="panel p-4">
            <h2 className="text-sm font-medium">Spend time</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <ActionButton icon={<Utensils size={14} />} label="Eat" onClick={() => void act("feed")} busy={busyAction === "feed"} />
              <ActionButton icon={<Gamepad2 size={14} />} label="Play" onClick={() => void act("play")} busy={busyAction === "play"} />
              <ActionButton icon={<Moon size={14} />} label="Rest" onClick={() => void act("rest")} busy={busyAction === "rest"} />
              <ActionButton icon={<BookOpen size={14} />} label="Study" onClick={() => void act("study")} busy={busyAction === "study"} />
            </div>
          </section>

          <section className="panel p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium">Room shop</h2>
              <span className="chip chip-accent">{data?.account?.points ?? 0} pts</span>
            </div>
            <p className="mt-1 text-[0.66rem] leading-relaxed text-[#7c7d90]">
              Buy with points, then place the item. The original room stays; placed items are additions. New accounts start with 50 points.
            </p>
            <button className="btn btn-sm mt-2" disabled={claimBusy} onClick={() => void claimDaily()}>
              {claimBusy ? <Loader2 size={11} className="animate-spin" /> : <Sun size={11} />}
              Daily check-in +5
            </button>
            <p className="mt-2 text-[0.6rem] leading-relaxed text-[#6f7083]">
              Earn points: daily sign-in +5, finish a chapter +10, finish an episode +10, first post +10, first upload +20.
              All earned points share a 60-point daily cap. The starter balance does not count toward it.
            </p>
            <div className="mt-3 max-h-[430px] space-y-2 overflow-y-auto pr-1">
              {ROOM_ITEMS.map((item) => {
                const owned = companion.config.ownedItems.includes(item.id);
                const placed = companion.config.roomItems.find((entry) => entry.itemId === item.id);
                const busy = shopBusy === item.id;
                return (
                  <div key={item.id} className="rounded-xl border border-white/[0.07] p-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[0.74rem]">{item.name}</p>
                        <p className="text-[0.6rem] text-[#6f7083]">{item.category} · {item.price} pts</p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {!owned && (
                          <button
                            className="btn btn-sm !px-2"
                            disabled={busy || (data?.account?.points ?? 0) < item.price}
                            onClick={() => void shop("buy", item.id)}
                          >
                            {busy ? <Loader2 size={11} className="animate-spin" /> : "Buy"}
                          </button>
                        )}
                        {owned && !placed && (
                          <button className="btn btn-sm !px-2" disabled={busy} onClick={() => void shop("place", item.id)}>
                            Place
                          </button>
                        )}
                        {placed && (
                          <button className="btn btn-sm !px-2" disabled={busy} onClick={() => void shop("remove", item.id)}>
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                    {placed && (
                      <div className="mt-1.5 flex items-center gap-1 text-[0.6rem] text-[#6f7083]">
                        <span className="mr-1">Move</span>
                        <button className="chip !px-1.5 !py-0.5" disabled={busy} onClick={() => void shop("move", item.id, { x: placed.x - 0.15, z: placed.z })}>←</button>
                        <button className="chip !px-1.5 !py-0.5" disabled={busy} onClick={() => void shop("move", item.id, { x: placed.x + 0.15, z: placed.z })}>→</button>
                        <button className="chip !px-1.5 !py-0.5" disabled={busy} onClick={() => void shop("move", item.id, { x: placed.x, z: placed.z - 0.15 })}>↑</button>
                        <button className="chip !px-1.5 !py-0.5" disabled={busy} onClick={() => void shop("move", item.id, { x: placed.x, z: placed.z + 0.15 })}>↓</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium">Wardrobe shop</h2>
              <span className="chip">15 meshes</span>
            </div>
            <p className="mt-1 text-[0.66rem] leading-relaxed text-[#7c7d90]">
              These are real GLB garments. Wear one here; the preview updates. A top and a bottom can layer. A dress replaces both.
            </p>
            <div className="mt-3 grid max-h-[360px] grid-cols-2 gap-2 overflow-y-auto pr-1">
              {GARMENT_SHOP.map((item) => {
                const active =
                  item.kind === "top"
                    ? companion.config.top === item.id
                    : item.kind === "bottom"
                      ? companion.config.bottom === item.id
                      : item.kind === "dress"
                        ? companion.config.dress === item.id
                        : item.kind === "shoes"
                          ? companion.config.shoes === item.id
                          : companion.config.hair === item.id;
                return (
                  <button
                    key={`${item.kind}-${item.id}`}
                    type="button"
                    className="rounded-xl border p-2 text-left transition-colors"
                    style={{
                      borderColor: active ? "color-mix(in srgb, var(--t-accent-2) 55%, transparent)" : "rgba(255,255,255,0.08)",
                      background: active ? "color-mix(in srgb, var(--t-accent-2) 10%, transparent)" : "transparent",
                    }}
                    onClick={() =>
                      wear(
                        item.kind === "top"
                          ? { top: item.id as CompanionConfig["top"], dress: "original", outfitStyle: "original" }
                          : item.kind === "bottom"
                            ? { bottom: item.id as CompanionConfig["bottom"], dress: "original", outfitStyle: "original" }
                            : item.kind === "dress"
                              ? { dress: item.id as CompanionConfig["dress"], top: "original", bottom: "original", outfitStyle: "original" }
                              : item.kind === "shoes"
                                ? { shoes: item.id as CompanionConfig["shoes"] }
                                : { hair: item.id as CompanionConfig["hair"] },
                      )
                    }
                  >
                    <span className="block text-[0.62rem] uppercase tracking-[0.12em] text-[#6f7083]">{item.slot}</span>
                    <span className="mt-0.5 block text-[0.74rem] text-white">{item.label}</span>
                    <span className="mt-1 block text-[0.6rem] text-[color:var(--t-accent-2)]">{active ? "Wearing" : "Wear"}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="panel p-4">
            <div className="flex items-center gap-2">
              <RoutineIcon size={14} style={{ color: "var(--t-accent-2)" }} />
              <h2 className="text-sm font-medium">Right now</h2>
            </div>
            <p className="mt-2 text-[0.82rem]">{companion.routine.activity}</p>
            <p className="mt-1 text-[0.72rem] leading-relaxed text-[#8b8b9e]">{companion.routine.detail}</p>
            <p className="mt-3 border-t border-white/[0.07] pt-2 text-[0.64rem] leading-relaxed text-[#5f6074]">
              A schedule for her local time, not a running process. She changes activity as the clock moves.
            </p>
          </section>

          <section className="panel p-4">
            <h2 className="text-sm font-medium">Interests</h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {companion.config.interests.length ? (
                companion.config.interests.map((interest) => (
                  <span key={interest} className="chip">
                    {interest}
                  </span>
                ))
              ) : (
                <span className="text-[0.72rem] text-[#6f7083]">None listed.</span>
              )}
            </div>
            <div className="mt-3 flex items-center gap-2 text-[0.64rem] text-[#5f6074]">
              <Sparkles size={11} /> Personality: {companion.config.personality}
            </div>
          </section>

          <section className="panel p-4" data-testid="companion-memories">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-medium">
                <Brain size={14} /> Memories
              </h2>
              <span className="chip">{(companion.state.memories ?? []).length}/24</span>
            </div>
            <p className="mt-1 text-[0.66rem] leading-relaxed text-[#7c7d90]">
              Facts she keeps on your account and uses in chat. Say “remember that …” in a message, or add one here.
            </p>
            <div className="mt-2 flex gap-1.5">
              <input
                className="input py-1.5 text-[0.74rem]"
                data-testid="companion-memory-input"
                value={memoryText}
                maxLength={140}
                placeholder="e.g. My favourite anime is …"
                aria-label="New memory"
                onChange={(event) => setMemoryText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    if (memoryText.trim() && !memoryBusy) void memoryOp("add", { text: memoryText.trim() });
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-sm shrink-0"
                data-testid="companion-memory-add"
                disabled={memoryBusy || !memoryText.trim()}
                onClick={() => void memoryOp("add", { text: memoryText.trim() })}
              >
                {memoryBusy ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Add
              </button>
            </div>
            <div className="mt-2 space-y-1.5">
              {(companion.state.memories ?? []).length === 0 ? (
                <p className="text-[0.68rem] text-[#6f7083]" data-testid="companion-memory-empty">
                  No memories yet. She will remember what you ask her to keep.
                </p>
              ) : (
                (companion.state.memories ?? []).map((memory) => (
                  <div
                    key={memory.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-2"
                    data-testid="companion-memory-item"
                  >
                    <span className="text-[0.7rem] leading-relaxed text-[#d7d7e6]">{memory.text}</span>
                    <button
                      type="button"
                      className="shrink-0 text-[#6f7083] hover:text-rose-200"
                      aria-label={`Delete memory: ${memory.text}`}
                      data-testid="companion-memory-delete"
                      disabled={memoryBusy}
                      onClick={() => void memoryOp("remove", { id: memory.id })}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))
              )}
            </div>
            {(companion.state.memories ?? []).length > 0 && (
              <button
                type="button"
                className="mt-2 text-[0.62rem] text-[#6f7083] hover:text-white"
                data-testid="companion-memory-clear"
                disabled={memoryBusy}
                onClick={() => void memoryOp("clear")}
              >
                Clear all memories
              </button>
            )}
          </section>

          <section className="panel p-4">
            <h2 className="flex items-center gap-2 text-sm font-medium">
              <ShieldCheck size={14} /> What is real
            </h2>
            <ul className="mt-2 space-y-1.5 text-[0.68rem] leading-relaxed text-[#8b8b9e]">
              <li>· Look, room, mood and bond are stored on your account.</li>
              <li>· Chat history is saved. Needs update from timestamps.</li>
              <li>· Memories are saved on your account and sent as chat context.</li>
              <li>· Voice uses your browser speech engine. Lip-sync and emotions are animated on the 3D character.</li>
              <li>· She cannot act on your computer or outside this page.</li>
              <li>· With no model, replies are scripted and labelled.</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Need({ label, value, colour }: { label: string; value: number; colour: string }) {
  return (
    <div>
      <div className="flex items-center justify-between text-[0.68rem]">
        <span className="text-[#9a9ab0]">{label}</span>
        <span className="text-[#5f6074]">{Math.round(value)}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(2, value)}%`, background: colour }} />
      </div>
    </div>
  );
}

function ActionButton({
  icon,
  label,
  onClick,
  busy,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  busy: boolean;
}) {
  return (
    <button className="btn btn-sm justify-start" onClick={onClick} disabled={busy}>
      {busy ? <Loader2 size={13} className="animate-spin" /> : icon}
      {label}
    </button>
  );
}

function Creator({
  initial,
  submitLabel,
  busy,
  error,
  onSubmit,
  onCancel,
}: {
  initial: CompanionConfig;
  submitLabel: string;
  busy: boolean;
  error: string | null;
  onSubmit: (config: CompanionConfig) => void;
  onCancel?: () => void;
}) {
  const [config, setConfig] = useState<CompanionConfig>({ ...initial });

  function patch(partial: Partial<CompanionConfig>) {
    setConfig((prev) => ({ ...prev, ...partial }));
  }

  function toggleInterest(interest: string) {
    setConfig((prev) => ({
      ...prev,
      interests: prev.interests.includes(interest)
        ? prev.interests.filter((item) => item !== interest)
        : prev.interests.length < 6
          ? [...prev.interests, interest]
          : prev.interests,
    }));
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-4">
        <CompanionAvatar
          config={config}
          state={{ ...DEFAULT_STATE, affection: 18 }}
          routine={{ activity: "Preview", detail: "This is how she will look.", icon: "relax" }}
          compact
        />

        <form
          className="panel space-y-4 p-5"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(config);
          }}
        >
          <div>
            <label htmlFor="companion-name">Name</label>
            <input
              id="companion-name"
              className="input mt-1.5"
              value={config.name}
              onChange={(event) => patch({ name: event.target.value.slice(0, 24) })}
              maxLength={24}
              required
              placeholder="Yoru"
            />
          </div>

          <div>
            <p className="text-[0.78rem] text-[#9a9ab0]">Personality</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {PERSONALITY_META.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => patch({ personality: item.id as Personality })}
                  className="rounded-xl border p-2.5 text-left transition-colors"
                  style={{
                    borderColor:
                      config.personality === item.id ? "color-mix(in srgb, var(--t-accent) 55%, transparent)" : "rgba(255,255,255,0.08)",
                    background: config.personality === item.id ? "color-mix(in srgb, var(--t-accent) 12%, transparent)" : "transparent",
                  }}
                >
                  <span className="block text-[0.8rem] text-white">{item.label}</span>
                  <span className="mt-0.5 block text-[0.66rem] leading-snug text-[#7c7d90]">{item.detail}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-[0.78rem] text-[#9a9ab0]">Hair</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {HAIR_META.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="chip"
                    onClick={() => patch({ hair: item.id })}
                    style={{
                      borderColor: config.hair === item.id ? "color-mix(in srgb, var(--t-accent-2) 55%, transparent)" : undefined,
                      color: config.hair === item.id ? "white" : undefined,
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-[0.78rem] text-[#9a9ab0]">Room</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ROOM_META.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="chip"
                    onClick={() => patch({ room: item.id })}
                    style={{
                      borderColor: config.room === item.id ? "color-mix(in srgb, var(--t-accent-2) 55%, transparent)" : undefined,
                      color: config.room === item.id ? "white" : undefined,
                    }}
                    title={item.detail}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-[0.78rem] text-[#9a9ab0]">Tops</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {TOP_META.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="chip"
                    onClick={() =>
                      patch({
                        top: item.id,
                        bottom: item.id !== "original" && config.bottom === "original" ? "jeans" : config.bottom,
                        dress: "original",
                        outfitStyle: "original",
                      })
                    }
                    style={{
                      borderColor: config.top === item.id ? "color-mix(in srgb, var(--t-accent-2) 55%, transparent)" : undefined,
                      color: config.top === item.id ? "white" : undefined,
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-[0.78rem] text-[#9a9ab0]">Bottoms</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {BOTTOM_META.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="chip"
                    onClick={() =>
                      patch({
                        bottom: item.id,
                        top: item.id !== "original" && config.top === "original" ? "tee" : config.top,
                        dress: "original",
                        outfitStyle: "original",
                      })
                    }
                    style={{
                      borderColor: config.bottom === item.id ? "color-mix(in srgb, var(--t-accent-2) 55%, transparent)" : undefined,
                      color: config.bottom === item.id ? "white" : undefined,
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-[0.78rem] text-[#9a9ab0]">Dress</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {DRESS_META.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="chip"
                    onClick={() => patch({ dress: item.id, top: "original", bottom: "original", outfitStyle: "original" })}
                    style={{
                      borderColor: config.dress === item.id ? "color-mix(in srgb, var(--t-accent-2) 55%, transparent)" : undefined,
                      color: config.dress === item.id ? "white" : undefined,
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[0.78rem] text-[#9a9ab0]">Legacy outfit</p>
                <button
                  type="button"
                  className="text-[0.66rem] text-[color:var(--t-accent-2)] hover:underline"
                  onClick={() => patch({ hair: "original", outfitStyle: "original", top: "original", bottom: "original", dress: "original", shoes: "original" })}
                >
                  Natural look
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {OUTFIT_META.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="chip"
                    onClick={() => patch({ outfitStyle: item.id, top: "original", bottom: "original", dress: "original" })}
                    style={{
                      borderColor: config.outfitStyle === item.id ? "color-mix(in srgb, var(--t-accent-2) 55%, transparent)" : undefined,
                      color: config.outfitStyle === item.id ? "white" : undefined,
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-[0.78rem] text-[#9a9ab0]">Accessory</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ACCESSORY_META.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="chip"
                    onClick={() => patch({ accessory: item.id })}
                    style={{
                      borderColor: config.accessory === item.id ? "color-mix(in srgb, var(--t-accent-2) 55%, transparent)" : undefined,
                      color: config.accessory === item.id ? "white" : undefined,
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <p className="text-[0.78rem] text-[#9a9ab0]">Shoes</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SHOES_META.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="chip"
                  onClick={() => patch({ shoes: item.id })}
                  style={{
                    borderColor: config.shoes === item.id ? "color-mix(in srgb, var(--t-accent-2) 55%, transparent)" : undefined,
                    color: config.shoes === item.id ? "white" : undefined,
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[0.78rem] text-[#9a9ab0]">Your relationship</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {RELATIONSHIP_META.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => patch({ relationship: item.id })}
                  className="rounded-xl border p-2.5 text-left transition-colors"
                  style={{
                    borderColor:
                      config.relationship === item.id ? "color-mix(in srgb, var(--t-accent) 55%, transparent)" : "rgba(255,255,255,0.08)",
                    background: config.relationship === item.id ? "color-mix(in srgb, var(--t-accent) 12%, transparent)" : "transparent",
                  }}
                >
                  <span className="block text-[0.8rem] text-white">{item.label}</span>
                  <span className="mt-0.5 block text-[0.66rem] leading-snug text-[#7c7d90]">{item.detail}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {config.hair !== "original" && (
              <ColourField label="Hair" value={config.hairColor} onChange={(value) => patch({ hairColor: value })} />
            )}
            <ColourField label="Eyes" value={config.eyeColor} onChange={(value) => patch({ eyeColor: value })} />
            {config.outfitStyle !== "original" && (
              <ColourField label="Outfit" value={config.outfitColor} onChange={(value) => patch({ outfitColor: value })} />
            )}
          </div>
          {(config.hair === "original" || config.outfitStyle === "original") && (
            <p className="text-[0.66rem] text-[#7c7d90]">
              Natural hair and clothing keep the VRM&apos;s own colours. Pick a styled option to use the colour controls.
            </p>
          )}

          <div>
            <p className="text-[0.78rem] text-[#9a9ab0]">Interests <span className="text-[#5f6074]">(up to 6)</span></p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {INTERESTS.map((interest) => {
                const on = config.interests.includes(interest);
                return (
                  <button
                    key={interest}
                    type="button"
                    className="chip"
                    onClick={() => toggleInterest(interest)}
                    style={{
                      borderColor: on ? "color-mix(in srgb, var(--t-accent) 55%, transparent)" : undefined,
                      background: on ? "color-mix(in srgb, var(--t-accent) 14%, transparent)" : undefined,
                      color: on ? "white" : undefined,
                    }}
                  >
                    {interest}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <p className="flex items-start gap-2 rounded-lg border border-rose-400/25 bg-rose-400/[0.06] p-2.5 text-[0.72rem] text-rose-200">
              <AlertTriangle size={13} className="mt-0.5 shrink-0" /> {error}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              className="btn btn-primary"
              disabled={busy}
              data-testid={submitLabel === "Create companion" ? "companion-create-submit" : "companion-save-submit"}
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
              {submitLabel}
            </button>
            {onCancel && (
              <button type="button" className="btn" onClick={onCancel}>
                Cancel
              </button>
            )}
          </div>
          <p className="text-[0.64rem] leading-relaxed text-[#5f6074]">
            The companion is a 3D character in a 3D room. Four CC0 VRoid characters are built in; import your own VRM
            and it stays in your browser. She is fiction: she does not leave the page or control your device.
          </p>
        </form>
      </div>

      <aside className="space-y-4">
        <div className="panel p-4">
          <h3 className="text-sm font-medium">How she works</h3>
          <ul className="mt-2 space-y-2 text-[0.72rem] leading-relaxed text-[#8b8b9e]">
            <li>· A routine based on local time. She sleeps, studies, explores and winds down.</li>
            <li>· Needs fall while you are away and are recalculated from the saved timestamp.</li>
            <li>· Talking and spending time raise her bond and change her mood.</li>
            <li>· With a model connected, she talks in her own voice. Without one, she uses labelled scripted lines.</li>
          </ul>
        </div>
        <div className="panel p-4">
          <h3 className="flex items-center gap-2 text-sm font-medium">
            <Heart size={14} style={{ color: "var(--t-accent)" }} /> A note on honesty
          </h3>
          <p className="mt-2 text-[0.72rem] leading-relaxed text-[#8b8b9e]">
            She is not running in the background while you are gone, and the page will never say she is. Her offline
            changes are simulated from timestamps, and the summary says so.
          </p>
        </div>
      </aside>
    </div>
  );
}

function ColourField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className="text-[0.72rem] text-[#9a9ab0]">{label}</span>
      <span className="mt-1.5 flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-2 py-1.5">
        <input
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-7 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
          aria-label={`${label} colour`}
        />
        <span className="font-mono text-[0.64rem] text-[#8b8b9e]">{value}</span>
      </span>
    </label>
  );
}
