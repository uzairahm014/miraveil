import type { VrmExpression } from "./VrmStage";

/**
 * Client-side helpers for the companion voice, lip-sync and emotions.
 * Speech uses the browser's own Web Speech API; no audio leaves the device.
 */

export type EmotionId = "neutral" | "happy" | "excited" | "sad" | "angry" | "relaxed" | "shy";

export const EMOTION_META: Record<EmotionId, { label: string; expression: VrmExpression }> = {
  neutral: { label: "Neutral", expression: "neutral" },
  happy: { label: "Happy", expression: "happy" },
  excited: { label: "Excited", expression: "surprised" },
  sad: { label: "Sad", expression: "sad" },
  angry: { label: "Annoyed", expression: "angry" },
  relaxed: { label: "Relaxed", expression: "softSmile" },
  shy: { label: "Shy", expression: "shy" },
};

export type VoicePrefs = {
  on: boolean;
  voiceURI: string;
  rate: number;
};

export const VOICE_PREFS_KEY = "miraveil.companion.voice";
export const DEFAULT_VOICE_PREFS: VoicePrefs = { on: false, voiceURI: "", rate: 1 };

/** Read the saved voice preference. Never throws (private mode can block storage). */
export function loadVoicePrefs(): VoicePrefs {
  try {
    const raw = localStorage.getItem(VOICE_PREFS_KEY);
    if (!raw) return { ...DEFAULT_VOICE_PREFS };
    const parsed = JSON.parse(raw) as Partial<VoicePrefs>;
    const rate = Number(parsed.rate);
    return {
      on: parsed.on === true,
      voiceURI: typeof parsed.voiceURI === "string" ? parsed.voiceURI.slice(0, 200) : "",
      rate: Number.isFinite(rate) ? Math.min(1.4, Math.max(0.7, rate)) : 1,
    };
  } catch {
    return { ...DEFAULT_VOICE_PREFS };
  }
}

export function saveVoicePrefs(prefs: VoicePrefs) {
  try {
    localStorage.setItem(VOICE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* storage can be blocked; the voice still works for this visit */
  }
}

const EMOTION_RULES: { id: EmotionId; weight: number; words: string[]; symbols?: string[] }[] = [
  {
    id: "happy",
    weight: 1,
    words: ["happy", "glad", "love", "loved", "yay", "wonderful", "smile", "smiling", "laugh", "laughing", "fun", "great", "sweet", "awesome", "delight", "enjoy", "enjoyed", "haha", "hehe", "thank", "thanks", "best", "warm", "cozy"],
    symbols: ["😊", "😄", "😁", "❤", "♡", "🥰", "✨", ":)", ":D"],
  },
  {
    id: "excited",
    weight: 1.2,
    words: ["wow", "amazing", "incredible", "whoa", "surprised", "unbelievable", "really", "no way", "exciting", "cannot believe", "can't believe", "lets go", "let's go"],
    symbols: ["!", "!!", "😮", "🎉", "🤩", "😲"],
  },
  {
    id: "sad",
    weight: 1.4,
    words: ["sorry", "sad", "miss", "missed", "cry", "crying", "alone", "lonely", "hurt", "painful", "sigh", "unfortunately", "tired", "down"],
    symbols: ["😢", "😞", "😔", "💧", "…"],
  },
  {
    id: "angry",
    weight: 1.5,
    words: ["angry", "mad", "furious", "hate", "annoyed", "annoying", "stop it", "grr", "unfair", "rude"],
    symbols: ["😠", "😡", "💢"],
  },
  {
    id: "relaxed",
    weight: 1.1,
    words: ["calm", "rest", "resting", "quiet", "tea", "sleep", "sleepy", "gentle", "breathe", "peaceful", "slow", "soft", "easy", "evening", "blanket"],
    symbols: ["😌", "~", "🌙", "☕"],
  },
  {
    id: "shy",
    weight: 1.3,
    words: ["shy", "blush", "blushing", "embarrassed", "um", "uh", "maybe", "nervous"],
    symbols: ["🙈", "///", "…"],
  },
];

/**
 * Deterministic text emotion classifier for replies. Returns one of the seven
 * expressions the VRM stage can animate. No model call, same text -> same result.
 */
export function classifyEmotion(text: string): EmotionId {
  const clean = String(text ?? "").toLowerCase();
  if (!clean.trim()) return "neutral";
  let best: EmotionId = "neutral";
  let bestScore = 0;
  for (const rule of EMOTION_RULES) {
    let score = 0;
    for (const word of rule.words) {
      if (!word) continue;
      if (word.includes(" ") || word.includes("'")) {
        if (clean.includes(word)) score += rule.weight;
      } else {
        const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`).test(clean)) score += rule.weight;
      }
    }
    for (const symbol of rule.symbols ?? []) {
      if (symbol === "!") {
        const bangs = (clean.match(/!/g) ?? []).length;
        if (bangs >= 2) score += rule.weight * 1.2;
        else if (bangs === 1) score += rule.weight * 0.5;
      } else if (clean.includes(symbol)) {
        score += rule.weight;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = rule.id;
    }
  }
  return bestScore > 0 ? best : "neutral";
}

/** A safety duration for speech in case onend never fires (ms). */
export function speechSafetyMs(text: string): number {
  return Math.min(30_000, Math.max(2_500, 1_500 + text.length * 85));
}
