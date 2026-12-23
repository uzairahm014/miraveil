import { getSessionUser } from "@/lib/auth";
import { AiError, completeChat, jsonError, rateLimit } from "@/lib/ai";
import {
  animeDetailFor,
  assertUsageAvailable,
  bumpUsage,
  clueKeywords,
  parseJsonLoose,
  resolveIntelModel,
  saveHistory,
  searchAnimeTitles,
  type AnimeSearchResult,
} from "@/lib/intel";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

type Body = {
  clues?: unknown;
  timeframe?: unknown;
  previousIds?: unknown;
  refinement?: unknown;
};

type Candidate = {
  id: number;
  title: string;
  titleEnglish: string | null;
  cover: string | null;
  year: number | null;
  format: string | null;
  episodes: number | null;
  genres: string[];
  synopsis: string;
  characters: string[];
  via: "guess" | "keyword";
  note?: string;
};

type Verdict = {
  bestId: number | null;
  confidence: "high" | "medium" | "low";
  why: string;
  matches: string[];
  episodes: string;
  alternatives: { id: number; reason: string }[];
  nextQuestion: string;
  source: "model" | "fallback";
};

function confidence(value: unknown): "high" | "medium" | "low" {
  return value === "high" || value === "medium" || value === "low" ? value : "low";
}

function toCandidate(item: AnimeSearchResult, detail: Awaited<ReturnType<typeof animeDetailFor>>, via: Candidate["via"], note?: string): Candidate {
  return {
    id: item.id,
    title: detail?.title || item.title,
    titleEnglish: detail?.titleEnglish ?? item.titleEnglish,
    cover: detail?.cover ?? item.cover,
    year: detail?.year ?? item.year,
    format: detail?.format ?? item.format,
    episodes: detail?.episodeCount ?? item.episodes,
    genres: detail?.genres ?? item.genres ?? [],
    synopsis: (detail?.description ?? "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 520),
    characters: (detail?.characters ?? []).slice(0, 10).map((c) => `${c.name} (${c.role.toLowerCase()})`),
    via,
    ...(note ? { note } : {}),
  };
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to use Anime Detective." }, { status: 401 });

  const limited = rateLimit(`detective:${user.id}`, 15, 5 * 60_000);
  if (!limited.ok) {
    return Response.json({ error: `Slow down. Try again in ${limited.retryAfter} seconds.` }, { status: 429 });
  }

  try {
    const body = (await request.json()) as Body;
    const clues = typeof body.clues === "string" ? body.clues.trim().slice(0, 3000) : "";
    const refinement = typeof body.refinement === "string" ? body.refinement.trim().slice(0, 600) : "";
    const timeframe = typeof body.timeframe === "string" ? body.timeframe.trim().slice(0, 60) : "";
    if (clues.length < 10) throw new AiError("Describe the scene, character or plot in at least a few words.", 400);

    const usage = await assertUsageAvailable(user.id, "detective");

    const previousIds: number[] = Array.isArray(body.previousIds)
      ? body.previousIds
          .map((v) => Number(v))
          .filter((n) => Number.isFinite(n) && n > 0)
          .slice(0, 8)
      : [];

    const fullClues = [
      clues,
      refinement ? `Extra clue from the user: ${refinement}` : "",
      timeframe ? `Approximate release period: ${timeframe}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    // 1. Real AniList lookups from the user's own keywords.
    const keywords = clueKeywords(fullClues);
    const queries = [...keywords.slice(0, 5), keywords.slice(0, 2).join(" ")].filter((q) => q.trim().length >= 3);

    const found = new Map<number, AnimeSearchResult>();
    await Promise.all(
      queries.map(async (q) => {
        try {
          const results = await searchAnimeTitles(q, 5);
          for (const item of results) if (!found.has(item.id)) found.set(item.id, item);
        } catch {
          /* one failing query must not kill the whole search */
        }
      }),
    );

    const candidates: Candidate[] = [];
    const seen = new Set<number>();

    // Previous candidates stay in the pool so refinement narrows instead of restarting.
    const prevItems = await Promise.all(
      previousIds.map(async (id) => {
        try {
          const hit = await searchAnimeTitles(String(id), 1);
          return hit[0]?.id === id ? hit[0] : null;
        } catch {
          return null;
        }
      }),
    );

    const keywordPool = [...prevItems.filter((x): x is AnimeSearchResult => Boolean(x)), ...found.values()].slice(0, 7);
    const keywordDetails = await Promise.all(keywordPool.map((item) => animeDetailFor(item.id)));
    keywordPool.forEach((item, index) => {
      if (seen.has(item.id)) return;
      seen.add(item.id);
      candidates.push(toCandidate(item, keywordDetails[index], "keyword"));
    });

    // 2. One model call: recognise titles from the clues AND rank the AniList candidates.
    const model = await resolveIntelModel(user.id);
    let verdict: Verdict = {
      bestId: candidates[0]?.id ?? null,
      confidence: "low",
      why: candidates.length
        ? "AI ranking was not available. These are AniList title matches for your keywords, shown by relevance."
        : "No AniList title matched your keywords. Add a character name, a studio, a year or a more specific plot detail.",
      matches: [],
      episodes: "",
      alternatives: [],
      nextQuestion: "",
      source: "fallback",
    };

    const candidateBlock = candidates.length
      ? candidates
          .map(
            (c) =>
              `ID ${c.id} | ${c.title}${c.titleEnglish ? ` / ${c.titleEnglish}` : ""} | ${c.year ?? "?"} | ${c.format ?? "?"} | ${c.episodes ?? "?"} eps | genres: ${c.genres.join(", ")}\n  synopsis: ${c.synopsis || "(none)"}\n  characters: ${c.characters.join(", ") || "(none)"}`,
          )
          .join("\n")
      : "(no AniList keyword matches)";

    const system = [
      "You are Anime Detective, an anime identification analyst.",
      "Read what the user remembers and identify the most likely anime.",
      "Every title you guess is checked against AniList by the server, so use official English or romaji titles and never invent a title.",
      "Then rank the AniList candidates supplied below against the clues. You may also pick one of them as bestId.",
      "If nothing fits, set bestId to null and explain which extra detail would narrow it down.",
      "Reply with JSON only, no prose outside the JSON:",
      '{"guesses":[{"title":string,"reason":string}],"bestId":number|null,"confidence":"high"|"medium"|"low","why":string,"matches":string[],"episodes":string,"nextQuestion":string}',
      "guesses: up to 4 titles you believe match, most likely first. why: 2-4 sentences on why the top result was chosen. matches: the specific clues that matched. episodes: episode or arc hints only if confident, otherwise an empty string. nextQuestion: one question that would narrow it down further.",
      "",
      "ANILIST CANDIDATES:",
      candidateBlock,
    ].join("\n");

    let modelNote = "";
    try {
      const raw = await completeChat(
        model.connection,
        [
          { role: "system", content: system },
          { role: "user", content: `What I remember:\n${fullClues}` },
        ],
        { temperature: 0.3, maxTokens: 1000, timeoutMs: 80_000 },
      );
      const parsed = parseJsonLoose<Record<string, unknown>>(raw);
      if (parsed) {
        // Verify model guesses against AniList — only real titles become candidates.
        const guesses = Array.isArray(parsed.guesses)
          ? (parsed.guesses as { title?: unknown; reason?: unknown }[])
              .map((g) => ({ title: String(g.title ?? "").trim().slice(0, 100), reason: String(g.reason ?? "").trim().slice(0, 260) }))
              .filter((g) => g.title.length >= 2)
              .slice(0, 4)
          : [];
        const verified: Candidate[] = [];
        const guessReasons = new Map<number, string>();
        for (const guess of guesses) {
          try {
            const hits = await searchAnimeTitles(guess.title, 1);
            const hit = hits[0];
            if (!hit || seen.has(hit.id)) continue;
            const detail = await animeDetailFor(hit.id);
            seen.add(hit.id);
            verified.push(toCandidate(hit, detail, "guess", guess.reason));
            if (guess.reason) guessReasons.set(hit.id, guess.reason);
          } catch {
            /* ignore a failed verification */
          }
        }
        candidates.unshift(...verified);

        const bestIdRaw = Number(parsed.bestId);
        const bestId = verified[0]?.id ?? (candidates.some((c) => c.id === bestIdRaw) ? bestIdRaw : null);
        const altIds = candidates.filter((c) => c.id !== bestId).slice(0, 4).map((c) => c.id);
        verdict = {
          bestId,
          confidence: confidence(parsed.confidence),
          why: String(parsed.why ?? "").trim().slice(0, 1200) || verdict.why,
          matches: Array.isArray(parsed.matches)
            ? (parsed.matches as unknown[]).map((m) => String(m).trim().slice(0, 200)).filter(Boolean).slice(0, 6)
            : [],
          episodes: String(parsed.episodes ?? "").slice(0, 400),
          alternatives: altIds.map((id) => ({
            id,
            reason:
              candidates.find((c) => c.id === id)?.note ||
              (candidates.find((c) => c.id === id)?.via === "guess"
                ? "Also matched your clues."
                : "Matched the keywords in your description on AniList."),
          })),
          nextQuestion: String(parsed.nextQuestion ?? "").slice(0, 300),
          source: "model",
        };
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      modelNote = message;
      verdict.why = `${verdict.why} (${message || "The model did not answer."})`.slice(0, 400);
    }

    const ordered = [...candidates].sort((a, b) => {
      if (a.id === verdict.bestId) return -1;
      if (b.id === verdict.bestId) return 1;
      if (a.via === "guess" && b.via !== "guess") return -1;
      if (b.via === "guess" && a.via !== "guess") return 1;
      return 0;
    });

    await bumpUsage(user.id, "detective");
    const saved = await saveHistory(user.id, "detective", {
      kind: "search",
      title: clues.slice(0, 100),
      subtitle: ordered[0] ? `Top match: ${ordered[0].title}` : "No match yet",
      payload: { clues, refinement, timeframe, candidates: ordered, verdict, builtinModel: model.builtin },
    });

    return Response.json({
      candidates: ordered,
      verdict,
      model: model.label,
      builtinModel: model.builtin,
      modelNote: modelNote || undefined,
      usage: { used: usage.used + 1, limit: usage.limit, remaining: Math.max(0, usage.remaining - 1) },
      savedId: saved.id,
    });
  } catch (error) {
    return jsonError(error);
  }
}
