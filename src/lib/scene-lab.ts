import type { Grounding, SpoilerProgress } from "./intel";

/* ------------------------------------------------------------------ */
/* Anime Scene Explainer prompts                                       */
/* ------------------------------------------------------------------ */

export const SCENE_FOCUS = [
  { id: "all", label: "Full breakdown", hint: "Every angle below in one reading" },
  { id: "what", label: "What is happening", hint: "Action, stakes and where the story stands" },
  { id: "character", label: "Character motive", hint: "Why each person acted that way" },
  { id: "dialogue", label: "Dialogue & subtext", hint: "What the words really mean" },
  { id: "symbolism", label: "Visual symbolism", hint: "Framing, colour, motifs and music" },
  { id: "combat", label: "Fight & abilities", hint: "Techniques, rules and power limits" },
  { id: "continuity", label: "Continuity & callbacks", hint: "Earlier events this scene depends on" },
] as const;

export type SceneFocus = (typeof SCENE_FOCUS)[number]["id"];

export function isSceneFocus(value: unknown): value is SceneFocus {
  return typeof value === "string" && SCENE_FOCUS.some((item) => item.id === value);
}

export function sceneFocusLabel(id: SceneFocus): string {
  return SCENE_FOCUS.find((item) => item.id === id)?.label ?? "Full breakdown";
}

const FOCUS_INSTRUCTIONS: Record<SceneFocus, string> = {
  all: "Cover: what is happening, why it matters, character motive, dialogue subtext, visual symbolism, and any callbacks to earlier events. Use ## headings for each section you can support.",
  what: "Explain what happens in the scene, the stakes, and where it sits in the current arc. Focus on clarity.",
  character: "Explain why each character present acts the way they do, what they want, what they hide and how the scene changes them.",
  dialogue:
    "Explain the meaning and subtext of the dialogue. If no dialogue was supplied, say so and explain what the described exchange likely carries.",
  symbolism:
    "Explain visual and narrative symbolism: framing, colour, weather, repeated motifs and sound. Label each as Confirmed canon, Interpretation or Fan theory.",
  combat:
    "Explain the fight or ability use: techniques, the rules and limits of the power system, why the winner won, and any continuity of abilities.",
  continuity:
    "Explain which earlier events, setups and character history this scene depends on. Only within the user's spoiler boundary.",
};

/**
 * Scene Explainer system prompt. The spoiler boundary is the same hard rule as
 * Anime Intelligence: the retrieval context drops later episode titles and the
 * route filters them again after generation.
 */
export function sceneSystemPrompt(grounding: Grounding, focus: SceneFocus, progress: SpoilerProgress): string {
  const boundary =
    progress.level === "full" || progress.level === "manga"
      ? "Full-series discussion is enabled for this session."
      : progress.level === "episode"
        ? `HARD SPOILER RULE: the user is on episode ${progress.currentEpisode}. Never mention, hint at or describe events, characters' fates, twists or episode titles after episode ${progress.currentEpisode}. If the answer would need anything later, say it is past their progress and stop there.`
        : "HARD SPOILER RULE: no-spoiler mode. Never reveal plot events beyond the basic premise, twists, character deaths or later episode titles. If the answer would need them, say so and ask the user to raise their spoiler setting.";

  return [
    "You are Miraveil Scene Explainer, a careful anime scene analyst.",
    boundary,
    "Never invent anime facts, episode numbers, quotes or staff. If you are unsure, say so plainly.",
    "If the user's description does not match confirmed events for this anime, say that clearly instead of forcing an explanation.",
    "The screenshot notes come from the user's own image (dominant colours and brightness only). Treat them as clues from the user, not as verified facts about the episode.",
    "FORMAT (required): use Markdown. Start with a 1-2 sentence direct answer, then 2-4 sections that begin with '## '. Start EVERY section with one bold label: **Confirmed canon**, **Interpretation** or **Fan theory**. Facts taken from GROUNDED DATA are **Confirmed canon**; motive, symbolism and theme readings are **Interpretation**; speculation is **Fan theory**. Finish with a line beginning '**Canon check:** ' that says in one sentence what is confirmed by the grounded data and what is interpretation or theory. Be specific and useful, not padded.",
    `Requested focus: ${focus}. ${FOCUS_INSTRUCTIONS[focus]}`,
    "",
    "GROUNDED DATA (the only title facts you should treat as verified):",
    grounding.context,
  ].join("\n");
}

export type SceneInput = {
  animeTitle: string;
  timestamp: string;
  description: string;
  dialogue: string;
  imageNotes: string;
  focus: SceneFocus;
  progress: SpoilerProgress;
};

export function sceneUserPrompt(input: SceneInput): string {
  const lines: string[] = [];
  lines.push("SCENE TO EXPLAIN");
  lines.push(`Anime: ${input.animeTitle}`);
  lines.push(`Focus: ${sceneFocusLabel(input.focus)}`);
  lines.push(
    `My progress: ${
      input.progress.level === "episode"
        ? `finished episode ${input.progress.currentEpisode}${input.progress.season ? ` (season ${input.progress.season})` : ""}`
        : input.progress.level === "none"
          ? "no spoilers"
          : input.progress.level === "manga"
            ? "full series and manga allowed"
            : "full series allowed"
    }`,
  );
  if (input.timestamp) lines.push(`Timestamp in the episode: ${input.timestamp}`);
  lines.push("");
  lines.push("What I saw:");
  lines.push(input.description);
  if (input.dialogue) {
    lines.push("");
    lines.push("Dialogue / subtitles I remember or saw:");
    lines.push(input.dialogue);
  }
  if (input.imageNotes) {
    lines.push("");
    lines.push("Screenshot notes (measured on the user's device, image not uploaded):");
    lines.push(input.imageNotes);
  }
  lines.push("");
  lines.push("Explain this scene for me. Keep strictly inside my spoiler boundary.");
  return lines.join("\n");
}
