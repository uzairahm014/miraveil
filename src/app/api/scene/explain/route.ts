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
import { isSceneFocus, sceneFocusLabel, sceneSystemPrompt, sceneUserPrompt } from "@/lib/scene-lab";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

type Body = {
  animeId?: unknown;
  animeTitle?: unknown;
  focus?: unknown;
  level?: unknown;
  currentEpisode?: unknown;
  season?: unknown;
  mangaChapter?: unknown;
  description?: unknown;
  dialogue?: unknown;
  timestamp?: unknown;
  imageNotes?: unknown;
};

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to use Scene Explainer." }, { status: 401 });

  const limited = rateLimit(`scene:${user.id}`, 20, 5 * 60_000);
  if (!limited.ok) {
    return Response.json({ error: `Slow down. Try again in ${limited.retryAfter} seconds.` }, { status: 429 });
  }

  try {
    const body = (await request.json()) as Body;
    const description = typeof body.description === "string" ? body.description.trim().slice(0, 2000) : "";
    if (description.length < 10) throw new AiError("Describe the scene first (at least a few words).", 400);
    const dialogue = typeof body.dialogue === "string" ? body.dialogue.trim().slice(0, 1500) : "";
    const timestamp = typeof body.timestamp === "string" ? body.timestamp.trim().slice(0, 80) : "";
    const imageNotes = typeof body.imageNotes === "string" ? body.imageNotes.trim().slice(0, 500) : "";
    const focus = isSceneFocus(body.focus) ? body.focus : "all";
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

    const usage = await assertUsageAvailable(user.id, "scene");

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
    const system = sceneSystemPrompt(grounding, focus, progress);
    const raw = await runIntelligence({
      model: model.connection,
      system,
      messages: [
        {
          role: "user",
          content: sceneUserPrompt({
            animeTitle: label,
            timestamp,
            description,
            dialogue,
            imageNotes,
            focus,
            progress,
          }),
        },
      ],
    });
    const filtered = enforceSpoilerFilter(raw, blockedTitles, grounding);
    if (!filtered.text.trim()) throw new AiError("The model returned an empty answer. Try again.", 502);

    await bumpUsage(user.id, "scene");

    const focusLabel = sceneFocusLabel(focus);
    const progressLabel =
      progress.level === "episode"
        ? `Up to EP ${progress.currentEpisode}`
        : progress.level === "none"
          ? "No spoilers"
          : progress.level === "manga"
            ? "Full + manga"
            : "Full series";
    const saved = await saveHistory(user.id, "scene", {
      kind: focus,
      title: `${label} · ${timestamp ? `${timestamp} · ` : ""}${description.slice(0, 80)}`,
      subtitle: `${focusLabel} · ${progressLabel}${model.builtin ? " · free model" : ""}`,
      payload: {
        animeId: grounding.anime?.id ?? animeId,
        animeTitle: label,
        focus,
        progress,
        timestamp,
        description,
        dialogue,
        imageNotes,
        analysis: filtered.text,
        redactions: filtered.redactions,
        builtinModel: model.builtin,
      },
    });

    return Response.json({
      analysis: filtered.text,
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
