import type { Grounding, SpoilerProgress } from "./intel";

/* ------------------------------------------------------------------ */
/* Anime Character Psychology Lab: modes, prompt, result shape         */
/* ------------------------------------------------------------------ */

export const PSYCH_MODES = [
  { id: "profile", label: "Personality lab", hint: "Traits, motives, fears and internal conflicts" },
  { id: "relationships", label: "Relationship analyser", hint: "Who matters to them and why" },
  { id: "evolution", label: "Character evolution", hint: "How they change across the story" },
  { id: "decisions", label: "Decision analyser", hint: "Why they chose what they chose" },
  { id: "comparison", label: "Character comparison", hint: "Two characters across key dimensions" },
  { id: "whatif", label: "What-if laboratory", hint: "A clearly labelled hypothetical scenario" },
] as const;

export type PsychMode = (typeof PSYCH_MODES)[number]["id"];

export function isPsychMode(value: unknown): value is PsychMode {
  return typeof value === "string" && PSYCH_MODES.some((item) => item.id === value);
}

export function psychModeLabel(id: PsychMode): string {
  return PSYCH_MODES.find((item) => item.id === id)?.label ?? "Personality lab";
}

export const PSYCH_DISCLAIMER =
  "This is an interpretation of a fictional character for fun and study. It is not a clinical or psychological diagnosis of a real person.";

/** Compact JSON schema per mode: the model only returns the keys the workspace shows. */
const MODE_SCHEMAS: Record<PsychMode, string> = {
  profile: `{ "summary": string, "traits": [{"name": string, "score": number 0-100, "note": string}], "motivations": [string], "strengths": [string], "weaknesses": [string], "fears": [string], "values": [string], "internalConflicts": [string], "interpretation": string }`,
  relationships: `{ "summary": string, "relationships": [{"name": string, "dynamic": string}], "internalConflicts": [string], "interpretation": string }`,
  evolution: `{ "summary": string, "timeline": [{"stage": string, "change": string}], "traits": [{"name": string, "score": number 0-100, "note": string}], "interpretation": string }`,
  decisions: `{ "summary": string, "decisions": [{"decision": string, "why": string}], "internalConflicts": [string], "interpretation": string }`,
  comparison: `{ "summary": string, "comparison": [{"dimension": string, "a": string, "b": string}], "shared": [string], "differences": [string], "interpretation": string }`,
  whatif: `{ "summary": string, "scenario": {"premise": string, "likely": [string], "tensions": [string], "outcome": string}, "interpretation": string }`,
};

/** Top-level keys requested for each mode (used by the tolerant field-repair parser). */
const MODE_KEYS: Record<PsychMode, string[]> = {
  profile: ["summary", "traits", "motivations", "strengths", "weaknesses", "fears", "values", "internalConflicts", "interpretation"],
  relationships: ["summary", "relationships", "internalConflicts", "interpretation"],
  evolution: ["summary", "timeline", "traits", "interpretation"],
  decisions: ["summary", "decisions", "internalConflicts", "interpretation"],
  comparison: ["summary", "comparison", "shared", "differences", "interpretation"],
  whatif: ["summary", "scenario", "interpretation"],
};

export function psychModeKeys(mode: PsychMode): string[] {
  return MODE_KEYS[mode];
}

const MODE_FIELDS: Record<PsychMode, string> = {
  profile:
    "Give 6 traits (score 0-100 and a one-line note each), 4-5 short items for each list, a 60-word summary and the interpretation note.",
  relationships:
    "Give 5-6 relationships (name plus a one-line dynamic that names the bond or tension), 2-4 internalConflicts (inner conflicts that come from those bonds), a 60-word summary and the interpretation note.",
  evolution:
    "Give 4-6 timeline stages (early self, turning points, late self; stage names the period or arc and change says how they changed), 4 traits that shift the most (score = how strong the trait is by the end), a 60-word summary and the interpretation note.",
  decisions:
    "Give 4-5 key decisions (decision names it; why explains motive, pressure and what they gave up), 2-4 internalConflicts, a 60-word summary and the interpretation note.",
  comparison:
    "Give 7 comparison rows across dimensions such as core drive, moral line, leadership, temper, loyalty, flaw, growth (dimension, a = first character, b = second character), 3-5 shared traits, 3-5 core differences, a 60-word summary and the interpretation note.",
  whatif:
    "Give scenario {premise, likely (3-5 plausible developments), tensions (2-3 conflicts that would arise), outcome (one paragraph)}, a 60-word summary and the interpretation note (say this is hypothetical and separate from canon).",
};

export function psychSystemPrompt(
  grounding: Grounding,
  mode: PsychMode,
  progress: SpoilerProgress,
  character: string,
  characterB: string,
  scenario: string,
): string {
  const boundary =
    progress.level === "full" || progress.level === "manga"
      ? "Full-series discussion is enabled for this session."
      : progress.level === "episode"
        ? `HARD SPOILER RULE: the user is on episode ${progress.currentEpisode}. Never mention, hint at or describe events, character fates, twists or episode titles after episode ${progress.currentEpisode}. Describe the character only as they are up to that point.`
        : "HARD SPOILER RULE: no-spoiler mode. Never reveal plot events beyond the basic premise, twists, character fates or later episode titles. Keep to the character's premise-level traits.";

  const extra =
    mode === "comparison"
      ? `Compare ${character} (first) with ${characterB} (second).`
      : mode === "whatif"
        ? `Hypothetical scenario for ${character}: ${scenario}`
        : `Focus character: ${character}.`;

  return [
    "You are Miraveil Character Psychology Lab, a careful analyst of fictional anime characters.",
    boundary,
    "Never invent anime facts, episode numbers, quotes or staff. If you are unsure, say so in the relevant field.",
    "Only analyse fictional characters. Never diagnose real people. Present every trait as an interpretation of a fictional character, not a clinical assessment.",
    "Use plain text inside JSON strings (no markdown, no bullet characters). Keep each list item to one short sentence.",
    "Be compact so the JSON is never cut off: summary max 60 words, each list 4-5 items, each list item max 20 words, each trait note max 16 words, each dynamic/why/change/outcome field max 25 words.",
    `Task mode: ${mode}. ${MODE_FIELDS[mode]}`,
    extra,
    "Return ONLY one valid JSON object with exactly these keys and this shape. Use double quotes for every string and square brackets for every list. No markdown fences, no commentary, no trailing text:",
    MODE_SCHEMAS[mode],
    "The interpretation field must say this is an interpretation of a fictional character, not a clinical diagnosis.",
    "",
    "GROUNDED DATA (the only title facts you should treat as verified):",
    grounding.context,
  ].join("\n");
}

/* ------------------------------------------------------------------ */
/* Result shape and sanitiser                                          */
/* ------------------------------------------------------------------ */

export type PsychTrait = { name: string; score: number; note: string };
export type PsychLink = { name: string; dynamic: string };
export type PsychDecision = { decision: string; why: string };
export type PsychStage = { stage: string; change: string };
export type PsychRow = { dimension: string; a: string; b: string };
export type PsychScenario = { premise: string; likely: string[]; tensions: string[]; outcome: string };

export type PsychResult = {
  summary: string;
  traits: PsychTrait[];
  motivations: string[];
  strengths: string[];
  weaknesses: string[];
  fears: string[];
  values: string[];
  internalConflicts: string[];
  relationships: PsychLink[];
  decisions: PsychDecision[];
  timeline: PsychStage[];
  comparison: PsychRow[];
  shared: string[];
  differences: string[];
  scenario: PsychScenario | null;
  interpretation: string;
};

export function emptyPsychResult(): PsychResult {
  return {
    summary: "",
    traits: [],
    motivations: [],
    strengths: [],
    weaknesses: [],
    fears: [],
    values: [],
    internalConflicts: [],
    relationships: [],
    decisions: [],
    timeline: [],
    comparison: [],
    shared: [],
    differences: [],
    scenario: null,
    interpretation: "",
  };
}

function tryJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    /* try a tolerant pass below */
  }
  try {
    return JSON.parse(text.replace(/,\s*([\]}])/g, "$1"));
  } catch {
    return undefined;
  }
}

/** Returns the balanced [ ... ] or { ... } slice that starts at `start`, or null when it never closes. */
function balancedSlice(text: string, start: number, open: string, close: string): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const c = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') {
      inString = true;
      continue;
    }
    if (c === open) depth += 1;
    else if (c === close) {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

/** Reads one top-level "key": value pair on its own, ignoring the rest of the text. */
function extractField(source: string, key: string): unknown {
  const re = new RegExp(`"${key}"\\s*:\\s*`, "g");
  let match: RegExpExecArray | null;
  while ((match = re.exec(source))) {
    const at = match.index + match[0].length;
    const first = source[at];
    if (first === undefined) continue;
    if (first === '"') {
      let j = at + 1;
      let escaped = false;
      for (; j < source.length; j += 1) {
        const c = source[j];
        if (escaped) escaped = false;
        else if (c === "\\") escaped = true;
        else if (c === '"') break;
      }
      if (j >= source.length) continue;
      const value = tryJson(source.slice(at, j + 1));
      if (typeof value === "string") return value;
    } else if (first === "[" || first === "{") {
      const slice = balancedSlice(source, at, first, first === "[" ? "]" : "}");
      if (!slice) continue;
      const value = tryJson(slice);
      if (value !== undefined) return value;
    } else {
      const bare = source.slice(at).match(/^(?:true|false|null|-?\d+(?:\.\d+)?)/);
      if (bare) {
        const value = tryJson(bare[0]);
        if (value !== undefined) return value;
      }
    }
  }
  return undefined;
}

/**
 * Tolerant parser for Psychology Lab replies. Tries a normal JSON parse first;
 * if one value is malformed (for example a list written with braces), each
 * requested top-level field is read on its own so the rest of the answer survives.
 */
export function parsePsychJsonLoose(raw: string, keys: string[]): Record<string, unknown> | null {
  if (!raw) return null;
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const text = fenced ? fenced[1] : raw;
  const start = text.indexOf("{");
  if (start === -1) return null;
  const end = text.lastIndexOf("}");
  const whole = tryJson(text.slice(start, end > start ? end + 1 : undefined));
  if (whole && typeof whole === "object" && !Array.isArray(whole)) {
    const record = whole as Record<string, unknown>;
    if (keys.some((key) => key in record)) return record;
  }
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    const value = extractField(text, key);
    if (value !== undefined) out[key] = value;
  }
  return Object.keys(out).length > 0 ? out : null;
}

function text(value: unknown, max = 900): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function list(value: unknown, maxItems = 10, maxLen = 320): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => text(item, maxLen))
    .filter((item) => item.length > 1)
    .slice(0, maxItems);
}

function records<T>(value: unknown, maxItems: number, build: (raw: Record<string, unknown>) => T | null): T[] {
  if (!Array.isArray(value)) return [];
  const out: T[] = [];
  for (const item of value.slice(0, maxItems * 2)) {
    if (!item || typeof item !== "object") continue;
    const built = build(item as Record<string, unknown>);
    if (built) out.push(built);
    if (out.length >= maxItems) break;
  }
  return out;
}

/** Keeps only the fields the UI knows, clamped and trimmed. Never trusts model output blindly. */
export function sanitisePsychResult(input: unknown, fallbackInterpretation = PSYCH_DISCLAIMER): PsychResult {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const r = emptyPsychResult();
  r.summary = text(raw.summary, 1200);
  r.traits = records<PsychTrait>(raw.traits, 8, (item) => {
    const name = text(item.name, 60);
    if (!name) return null;
    const scoreRaw = Number(item.score);
    const score = Number.isFinite(scoreRaw) ? Math.max(0, Math.min(100, Math.round(scoreRaw))) : 50;
    return { name, score, note: text(item.note, 220) };
  });
  r.motivations = list(raw.motivations);
  r.strengths = list(raw.strengths);
  r.weaknesses = list(raw.weaknesses);
  r.fears = list(raw.fears);
  r.values = list(raw.values);
  r.internalConflicts = list(raw.internalConflicts);
  r.relationships = records<PsychLink>(raw.relationships, 10, (item) => {
    const name = text(item.name, 80);
    const dynamic = text(item.dynamic, 320);
    if (!name || !dynamic) return null;
    return { name, dynamic };
  });
  r.decisions = records<PsychDecision>(raw.decisions, 8, (item) => {
    const decision = text(item.decision, 220);
    const why = text(item.why, 400);
    if (!decision || !why) return null;
    return { decision, why };
  });
  r.timeline = records<PsychStage>(raw.timeline, 8, (item) => {
    const stage = text(item.stage, 160);
    const change = text(item.change, 400);
    if (!stage || !change) return null;
    return { stage, change };
  });
  r.comparison = records<PsychRow>(raw.comparison, 10, (item) => {
    const dimension = text(item.dimension, 80);
    const a = text(item.a, 320);
    const b = text(item.b, 320);
    if (!dimension || (!a && !b)) return null;
    return { dimension, a, b };
  });
  r.shared = list(raw.shared);
  r.differences = list(raw.differences);
  if (raw.scenario && typeof raw.scenario === "object") {
    const s = raw.scenario as Record<string, unknown>;
    const scenario: PsychScenario = {
      premise: text(s.premise, 600),
      likely: list(s.likely, 6, 280),
      tensions: list(s.tensions, 5, 280),
      outcome: text(s.outcome, 800),
    };
    if (scenario.premise || scenario.likely.length || scenario.tensions.length || scenario.outcome) r.scenario = scenario;
  }
  r.interpretation = text(raw.interpretation, 500) || fallbackInterpretation;
  return r;
}

/**
 * Keeps only the sections that belong to the chosen mode. Models sometimes fill
 * extra fields (for example trait bars inside a comparison); the workspace shows
 * one focused file per mode.
 */
export function focusPsychResult(r: PsychResult, mode: PsychMode): PsychResult {
  const out = emptyPsychResult();
  out.summary = r.summary;
  out.interpretation = r.interpretation;
  if (mode === "profile") {
    out.traits = r.traits;
    out.motivations = r.motivations;
    out.strengths = r.strengths;
    out.weaknesses = r.weaknesses;
    out.fears = r.fears;
    out.values = r.values;
    out.internalConflicts = r.internalConflicts;
  } else if (mode === "relationships") {
    out.relationships = r.relationships;
    out.internalConflicts = r.internalConflicts;
  } else if (mode === "evolution") {
    out.timeline = r.timeline;
    out.traits = r.traits;
  } else if (mode === "decisions") {
    out.decisions = r.decisions;
    out.internalConflicts = r.internalConflicts;
  } else if (mode === "comparison") {
    out.comparison = r.comparison;
    out.shared = r.shared;
    out.differences = r.differences;
  } else {
    out.scenario = r.scenario;
  }
  return out;
}

export function isPsychResultUseful(r: PsychResult): boolean {
  return Boolean(
    r.summary ||
      r.traits.length ||
      r.relationships.length ||
      r.decisions.length ||
      r.timeline.length ||
      r.comparison.length ||
      r.motivations.length ||
      r.strengths.length ||
      r.weaknesses.length ||
      r.fears.length ||
      r.values.length ||
      r.internalConflicts.length ||
      r.shared.length ||
      r.differences.length ||
      r.scenario,
  );
}
