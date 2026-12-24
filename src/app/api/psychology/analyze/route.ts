import { getSessionUser } from "@/lib/auth";
import { AiError, jsonError, rateLimit } from "@/lib/ai";
import {
  animeDetailFor,
  assertUsageAvailable,
  buildGrounding,
  bumpUsage,
  enforceSpoilerFilter,
  isSpoilerLevel,
  resolveIntelModel,
  runIntelligence,
  saveHistory,
  searchAnimeTitles,
  type SpoilerProgress,
} from "@/lib/intel";
import {
  PSYCH_DISCLAIMER,
  focusPsychResult,
  isPsychMode,
  isPsychResultUseful,
  parsePsychJsonLoose,
  psychModeKeys,
  psychModeLabel,
  psychSystemPrompt,
  sanitisePsychResult,
  type PsychResult,
} from "@/lib/psych-lab";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

/** Real AniList cast for the selected anime, so character names are picked, not guessed. */
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  try {
    const id = Number(new URL(request.url).searchParams.get("animeId"));
    if (!Number.isInteger(id) || id <= 0) return Response.json({ title: null, characters: [] });
    const detail = await animeDetailFor(id);
    return Response.json({
      title: detail?.title ?? null,
      characters: (detail?.characters ?? []).slice(0, 24).map((c) => ({ name: c.name, role: c.role, image: c.image })),
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to use the Character Psychology Lab." }, { status: 401 });

  const limited = rateLimit(`psychology:${user.id}`, 20, 5 * 60_000);
  if (!limited.ok) {
    return Response.json({ error: `Slow down. Try again in ${limited.retryAfter} seconds.` }, { status: 429 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const mode = isPsychMode(body.mode) ? body.mode : "profile";
    const character = typeof body.character === "string" ? body.character.trim().slice(0, 80) : "";
    if (character.length < 2) throw new AiError("Name the character to analyse.", 400);
    const characterB = typeof body.characterB === "string" ? body.characterB.trim().slice(0, 80) : "";
    if (mode === "comparison" && characterB.length < 2) throw new AiError("Comparison mode needs a second character.", 400);
    const scenario = typeof body.scenario === "string" ? body.scenario.trim().slice(0, 600) : "";
    if (mode === "whatif" && scenario.length < 10) throw new AiError("Describe the hypothetical scenario first.", 400);
    if (!isSpoilerLevel(body.level)) throw new AiError("Choose a spoiler setting.", 400);

    const progress: SpoilerProgress = {
      level: body.level,
      currentEpisode: clampInt(body.currentEpisode, 0, 5000, 0),
      season: body.season === null || body.season === undefined || body.season === "" ? null : clampInt(body.season, 1, 100, 1),
      mangaChapter:
        body.mangaChapter === null || body.mangaChapter === undefined || body.mangaChapter === ""
          ? null
          : clampInt(body.mangaChapter, 0, 20000, 0),
    };
    if (body.level === "episode" && progress.currentEpisode < 1) {
      throw new AiError("Enter the episode you are on for current-episode spoiler mode.", 400);
    }

    const usage = await assertUsageAvailable(user.id, "psychology");

    let animeId = Number(body.animeId);
    const animeTitle = typeof body.animeTitle === "string" ? body.animeTitle.trim().slice(0, 120) : "";
    if (!Number.isFinite(animeId) || animeId <= 0) {
      if (!animeTitle) throw new AiError("Pick an anime first.", 400);
      const matches = await searchAnimeTitles(animeTitle, 1);
      animeId = matches[0]?.id ?? 0;
    }
    const detail = animeId > 0 ? await animeDetailFor(animeId) : null;
    const { grounding, blockedTitles } = buildGrounding(detail, progress);
    const label = grounding.anime?.title || animeTitle || "Anime";

    const model = await resolveIntelModel(user.id);
    const system = psychSystemPrompt(grounding, mode, progress, character, characterB, scenario);
    const subject =
      mode === "comparison"
        ? `Compare ${character} with ${characterB} from ${label}.`
        : mode === "whatif"
          ? `Explore the hypothetical scenario for ${character} from ${label}: ${scenario}`
          : `Analyse ${character} from ${label}. Mode: ${psychModeLabel(mode)}.`;
    const raw = await runIntelligence({
      model: model.connection,
      system,
      messages: [{ role: "user", content: `${subject}\nKeep strictly inside my spoiler boundary. Return only the JSON object.` }],
      temperature: 0.4,
      maxTokens: 2600,
    });
    const filtered = enforceSpoilerFilter(raw, blockedTitles, grounding);
    if (!filtered.text.trim()) throw new AiError("The model returned an empty answer. Try again.", 502);

    // Tolerant parse: the reply may be valid JSON or a JSON object with one malformed field.
    const parsed = parsePsychJsonLoose(filtered.text, psychModeKeys(mode));
    const result: PsychResult = focusPsychResult(sanitisePsychResult(parsed, PSYCH_DISCLAIMER), mode);
    const useful = Boolean(parsed) && isPsychResultUseful(result);
    const fallbackText = useful ? "" : filtered.text;

    await bumpUsage(user.id, "psychology");

    const progressLabel =
      progress.level === "episode"
        ? `Up to EP ${progress.currentEpisode}`
        : progress.level === "none"
          ? "No spoilers"
          : progress.level === "manga"
            ? "Full + manga"
            : "Full series";
    const titleSubject = mode === "comparison" ? `${character} vs ${characterB}` : character;
    const saved = await saveHistory(user.id, "psychology", {
      kind: mode,
      title: `${label} · ${titleSubject}`,
      subtitle: `${psychModeLabel(mode)} · ${progressLabel}${model.builtin ? " · free model" : ""}`,
      payload: {
        animeId: grounding.anime?.id ?? animeId,
        animeTitle: label,
        mode,
        character,
        characterB,
        scenario,
        progress,
        result: useful ? result : null,
        fallbackText,
        redactions: filtered.redactions,
        builtinModel: model.builtin,
      },
    });

    return Response.json({
      mode,
      result: useful ? result : null,
      fallbackText,
      redactions: filtered.redactions,
      model: model.label,
      builtinModel: model.builtin,
      grounding,
      usage: { used: usage.used + 1, limit: usage.limit, remaining: Math.max(0, usage.remaining - 1) },
      savedId: saved.id,
    });
  } catch (error) {
    return jsonError(error);
  }
}
