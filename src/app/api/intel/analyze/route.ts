import { getSessionUser } from "@/lib/auth";
import { AiError, jsonError, rateLimit } from "@/lib/ai";
import {
  animeDetailFor,
  assertUsageAvailable,
  buildGrounding,
  bumpUsage,
  enforceSpoilerFilter,
  intelligenceSystemPrompt,
  isAnalysisMode,
  isSpoilerLevel,
  resolveIntelModel,
  runIntelligence,
  saveHistory,
  searchAnimeTitles,
  type ChatMessage,
  type SpoilerProgress,
} from "@/lib/intel";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

type Body = {
  animeId?: unknown;
  animeTitle?: unknown;
  mode?: unknown;
  question?: unknown;
  level?: unknown;
  currentEpisode?: unknown;
  season?: unknown;
  mangaChapter?: unknown;
  thread?: unknown;
  historyId?: unknown;
};

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to use Anime Intelligence." }, { status: 401 });

  const limited = rateLimit(`intel:${user.id}`, 20, 5 * 60_000);
  if (!limited.ok) {
    return Response.json({ error: `Slow down. Try again in ${limited.retryAfter} seconds.` }, { status: 429 });
  }

  try {
    const body = (await request.json()) as Body;
    const question = typeof body.question === "string" ? body.question.trim().slice(0, 2000) : "";
    if (question.length < 3) throw new AiError("Write a question first (at least a few words).", 400);
    const mode = isAnalysisMode(body.mode) ? body.mode : "overview";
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

    const usage = await assertUsageAvailable(user.id, "intelligence");

    let animeId = Number(body.animeId);
    const animeTitle = typeof body.animeTitle === "string" ? body.animeTitle.trim().slice(0, 120) : "";
    if (!Number.isFinite(animeId) || animeId <= 0) {
      if (!animeTitle) throw new AiError("Pick an anime first.", 400);
      const matches = await searchAnimeTitles(animeTitle, 1);
      animeId = matches[0]?.id ?? 0;
    }
    const detail = animeId > 0 ? await animeDetailFor(animeId) : null;
    const { grounding, blockedTitles } = buildGrounding(detail, progress);

    const thread: ChatMessage[] = [];
    if (Array.isArray(body.thread)) {
      for (const raw of body.thread.slice(-8)) {
        const item = raw as { role?: unknown; content?: unknown };
        const role = item.role === "assistant" ? "assistant" : item.role === "user" ? "user" : null;
        const content = typeof item.content === "string" ? item.content.trim().slice(0, 4000) : "";
        if (role && content) thread.push({ role, content });
      }
    }

    const model = await resolveIntelModel(user.id);
    const system = intelligenceSystemPrompt(grounding, mode, progress);
    const raw = await runIntelligence({
      model: model.connection,
      system,
      messages: [...thread, { role: "user", content: question }],
    });

    const filtered = enforceSpoilerFilter(raw, blockedTitles, grounding);
    if (!filtered.text.trim()) throw new AiError("The model returned an empty answer. Try again.", 502);

    await bumpUsage(user.id, "intelligence");

    const label = grounding.anime?.title || animeTitle || "Anime";
    const saved = await saveHistory(user.id, "intelligence", {
      kind: mode,
      title: `${label} · ${question.slice(0, 90)}`,
      subtitle: `${progress.level === "episode" ? `Up to EP ${progress.currentEpisode}` : progress.level === "none" ? "No spoilers" : progress.level === "manga" ? "Full + manga" : "Full series"}${model.builtin ? " · free model" : ""}`,
      payload: {
        animeId: grounding.anime?.id ?? animeId,
        animeTitle: label,
        question,
        thread: [...thread, { role: "user" as const, content: question }, { role: "assistant" as const, content: filtered.text }],
        mode,
        progress,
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
