import type { Grounding, SpoilerProgress } from "./intel";

/* ------------------------------------------------------------------ */
/* Anime Character Psychology Lab: modes, prompt, result shape         */
/* ------------------------------------------------------------------ */

export const PSYCH_MODES = [
  { id: "profile", label: "Personality lab", hint: "Traits, motives, fears, conflicts and growth" },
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

export const PSYCH_SCHEMA = `{
  "summary": string,
  "traits": [{"name": string, "score": number 0-100, "note": string}],
  "motivations": [string],
  "strengths": [string],
  "weaknesses": [string],
  "fears": [string],
  "values": [string],
  "internalConflicts": [string],
  "relationships": [{"name": string, "dynamic": string}],
  "decisions": [{"decision": string, "why": string}],
  "timeline": [{"stage": string, "change": string}],
  "comparison": [{"dimension": string, "a": string, "b": string}],
  "shared": [string],
  "differences": [string],
  "scenario": {"premise": string, "likely": [string], "tensions": [string], "outcome": string} | null,
  "interpretation": string
}`;

const MODE_FIELDS: Record<PsychMode, string> = {
  profile:
    "Fill: summary, traits (6 traits with scores 0-100 and a one-line note each), motivations, strengths, weaknesses, fears, values, internalConflicts, interpretation. Set relationships, decisions, timeline, comparison, shared, differences to [] and scenario to null.",
  relationships:
    "Fill: summary, relationships (5-8 key people, each with a one-line dynamic that names the bond or tension), internalConflicts (2-4 inner conflicts that come from those bonds), interpretation. Set traits, decisions, timeline, comparison, shared, differences to [] and scenario to null.",
  evolution:
    "Fill: summary, timeline (4-6 stages: early self, turning points, late self; stage names the period or arc and change says how they changed), traits (4 traits that shift the most, score = how strong the trait is by the end), interpretation. Set motivations, strengths, weaknesses, fears, values, internalConflicts, relationships, decisions, comparison, shared, differences to [] and scenario to null.",
  decisions:
    "Fill: summary, decisions (4-5 key decisions; decision names it, why explains motive, pressure and what they gave up), internalConflicts, interpretation. Set traits, motivations, strengths, weaknesses, fears, values, relationships, timeline, comparison, shared, differences to [] and scenario to null.",
  comparison:
    "Fill: summary, comparison (7 rows across dimensions such as core drive, moral line, leadership, temper, loyalty, flaw, growth; a = first character, b = second character), shared (3-5 shared traits), differences (3-5 core differences), interpretation. Set traits, motivations, strengths, weaknesses, fears, values, internalConflicts, relationships, decisions, timeline to [] and scenario to null.",
  whatif:
    "Fill: summary, scenario {premise, likely (3-5 plausible developments), tensions (2-3 conflicts that would arise), outcome (one paragraph)}, interpretation (remind the reader this is hypothetical and separate it from canon). Set traits, motivations, strengths, weaknesses, fears, values, internalConflicts, relationships, decisions, timeline, comparison, shared, differences to [].",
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
    "Return ONLY one valid JSON object that matches this schema exactly. No markdown fences, no commentary, no trailing text:",
    PSYCH_SCHEMA,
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
