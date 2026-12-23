"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BrainCircuit,
  Search,
  Sparkles,
  Trash2,
  Download,
  Copy,
  Check,
  RefreshCw,
  Send,
  ShieldCheck,
  History,
  ChevronRight,
  BookOpen,
  AlertCircle,
} from "lucide-react";
import MarkdownLite from "@/components/MarkdownLite";

type SpoilerLevel = "none" | "episode" | "full" | "manga";
type ModeId =
  | "overview"
  | "character"
  | "timeline"
  | "powers"
  | "worldbuilding"
  | "symbolism"
  | "theories"
  | "endings"
  | "adaptation";

type AnimeHit = {
  id: number;
  title: string;
  titleEnglish: string | null;
  cover: string | null;
  format: string | null;
  year: number | null;
  episodes: number | null;
  genres: string[];
};

type ThreadMsg = { role: "user" | "assistant"; content: string };

type Result = {
  analysis: string;
  redactions: number;
  model: string;
  builtinModel: boolean;
  grounding: {
    anime: { id: number; title: string; episodes: number | null } | null;
    allowedThroughEpisode: number | null;
    withheldCount: number;
    redactedTitles: string[];
  };
  usage: { used: number; limit: number; remaining: number };
  savedId: string;
};

type HistoryItem = {
  id: string;
  kind: string;
  title: string;
  subtitle: string;
  updatedAt: string;
  payload: {
    animeId?: number;
    animeTitle?: string;
    question?: string;
    thread?: ThreadMsg[];
    mode?: ModeId;
    progress?: { level: SpoilerLevel; currentEpisode: number; season: number | null; mangaChapter: number | null };
    redactions?: number;
    builtinModel?: boolean;
  };
};

const MODES: { id: ModeId; label: string; hint: string }[] = [
  { id: "overview", label: "Story analysis", hint: "Plot, arcs, themes and structure" },
  { id: "character", label: "Character analysis", hint: "Motivations, growth, relationships" },
  { id: "timeline", label: "Timeline analysis", hint: "Event order, flashbacks, time jumps" },
  { id: "powers", label: "Power system", hint: "Abilities, rules, limits, counters" },
  { id: "worldbuilding", label: "Worldbuilding", hint: "Setting, factions, history, rules" },
  { id: "symbolism", label: "Symbolism & details", hint: "Imagery, foreshadowing, Easter eggs" },
  { id: "theories", label: "Theories", hint: "Reasoned fan theories, labelled as such" },
  { id: "endings", label: "Endings & confusion", hint: "Step-by-step explanation of a twist" },
  { id: "adaptation", label: "Manga vs anime", hint: "Adaptation changes and cut content" },
];

const LEVELS: { id: SpoilerLevel; label: string; note: string }[] = [
  { id: "none", label: "No spoilers", note: "Basic premise only" },
  { id: "episode", label: "Up to my episode", note: "Nothing after the episode you enter" },
  { id: "full", label: "Full series", note: "Whole anime allowed" },
  { id: "manga", label: "Full + manga", note: "Manga events allowed too" },
];

const SUGGESTIONS = [
  "Explain the power system and its limits",
  "Why did the main character make that choice?",
  "What foreshadowing have I missed so far?",
  "Explain the ending without skipping steps",
];

function clock(iso: string) {
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

export default function IntelApp({ signedIn }: { signedIn: boolean }) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<AnimeHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [anime, setAnime] = useState<AnimeHit | null>(null);
  const [level, setLevel] = useState<SpoilerLevel>("episode");
  const [episode, setEpisode] = useState("1");
  const [season, setSeason] = useState("");
  const [chapter, setChapter] = useState("");
  const [mode, setMode] = useState<ModeId>("overview");
  const [question, setQuestion] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [thread, setThread] = useState<ThreadMsg[]>([]);
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadHistory = useCallback(async () => {
    if (!signedIn) return;
    setHistoryBusy(true);
    try {
      const res = await fetch("/api/intel/history?app=intelligence", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { items: HistoryItem[] };
        setHistory(Array.isArray(data.items) ? data.items : []);
      }
    } catch {
      /* history stays as it was */
    } finally {
      setHistoryBusy(false);
    }
  }, [signedIn]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const q = query.trim();
    if (q.length < 2 || anime) {
      setHits([]);
      return;
    }
    searchTimer.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/intel/anime-search?q=${encodeURIComponent(q)}`, { cache: "no-store" });
        const data = (await res.json()) as { results?: AnimeHit[]; error?: string };
        setHits(Array.isArray(data.results) ? data.results : []);
        setSearchOpen(true);
      } catch {
        setHits([]);
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [query, anime]);

  const spoilerSummary = useMemo(() => {
    if (level === "none") return "No spoilers · premise only";
    if (level === "episode") return `Spoilers up to episode ${episode || "?"}`;
    if (level === "manga") return "Full series + manga";
    return "Full series";
  }, [level, episode]);

  async function runAnalysis(opts: { followUpText?: string; regenerate?: boolean; baseThread?: ThreadMsg[]; baseQuestion?: string } = {}) {
    if (loading) return;
    setError("");
    const q = (opts.baseQuestion ?? question).trim();
    if (q.length < 3) {
      setError("Write a question about the anime first.");
      return;
    }
    if (level === "episode" && (!Number(episode) || Number(episode) < 1)) {
      setError("Enter the episode you are on for current-episode spoiler mode.");
      return;
    }
    const priorThread = opts.baseThread ?? thread;
    const isFollow = Boolean(opts.followUpText);
    let outgoingThread: ThreadMsg[];
    let outgoingQuestion: string;
    if (isFollow) {
      outgoingThread = priorThread;
      outgoingQuestion = opts.followUpText!.trim();
    } else if (opts.regenerate && priorThread.length >= 2) {
      outgoingThread = priorThread.slice(0, -1);
      outgoingQuestion = q;
    } else {
      outgoingThread = [];
      outgoingQuestion = q;
    }

    setLoading(true);
    setStage("Reading AniList data…");
    try {
      const timer = setTimeout(() => setStage("Analysing with spoiler guard…"), 1400);
      const res = await fetch("/api/intel/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          animeId: anime?.id,
          animeTitle: anime?.title || q.slice(0, 60),
          mode,
          question: outgoingQuestion,
          level,
          currentEpisode: Number(episode) || 0,
          season: season ? Number(season) : null,
          mangaChapter: chapter ? Number(chapter) : null,
          thread: outgoingThread,
        }),
      });
      clearTimeout(timer);
      const data = (await res.json()) as Result & { error?: string };
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
      setResult(data);
      setThread([...outgoingThread, { role: "user", content: outgoingQuestion }, { role: "assistant", content: data.analysis }]);
      if (isFollow) {
        setFollowUp("");
        setQuestion((prev) => prev || outgoingQuestion);
      } else {
        setThread([{ role: "user", content: outgoingQuestion }, { role: "assistant", content: data.analysis }]);
      }
      setActiveHistoryId(data.savedId);
      void loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setLoading(false);
      setStage("");
    }
  }

  async function regenerate() {
    if (!result) return;
    await runAnalysis({ regenerate: true, baseQuestion: lastQuestion(), baseThread: thread });
  }

  function lastQuestion(): string {
    const firstUser = thread.find((m) => m.role === "user");
    return firstUser?.content || question;
  }

  async function copyAnswer() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.analysis);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Copy failed. Your browser blocked clipboard access.");
    }
  }

  function exportAnswer() {
    if (!result) return;
    const title = result.grounding.anime?.title || anime?.title || "anime";
    const md = [
      `# Miraveil Anime Intelligence — ${title}`,
      `Mode: ${mode} · Spoiler setting: ${spoilerSummary} · Model: ${result.model}`,
      "",
      result.analysis,
      "",
      "---",
      "AI-assisted analysis. Verify details against the source material.",
    ].join("\n");
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `miraveil-intelligence-${title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function openHistory(item: HistoryItem) {
    const p = item.payload || {};
    setResult({
      analysis: [...(p.thread || [])].reverse().find((m) => m.role === "assistant")?.content || "",
      redactions: p.redactions ?? 0,
      model: p.builtinModel ? "Miraveil free model" : "Connected model",
      builtinModel: Boolean(p.builtinModel),
      grounding: {
        anime: p.animeId ? { id: p.animeId, title: p.animeTitle || item.title, episodes: null } : null,
        allowedThroughEpisode:
          p.progress?.level === "episode" ? p.progress.currentEpisode : p.progress?.level === "none" ? 0 : null,
        withheldCount: 0,
        redactedTitles: [],
      },
      usage: { used: 0, limit: 40, remaining: 0 },
      savedId: item.id,
    });
    setThread(p.thread || []);
    if (p.question) setQuestion(p.question);
    if (p.mode) setMode(p.mode);
    if (p.progress) {
      setLevel(p.progress.level);
      setEpisode(p.progress.currentEpisode ? String(p.progress.currentEpisode) : "1");
      setSeason(p.progress.season ? String(p.progress.season) : "");
      setChapter(p.progress.mangaChapter ? String(p.progress.mangaChapter) : "");
    }
    if (p.animeId && p.animeTitle) {
      setAnime({ id: p.animeId, title: p.animeTitle, titleEnglish: null, cover: null, format: null, year: null, episodes: null, genres: [] });
      setQuery(p.animeTitle);
    }
    setActiveHistoryId(item.id);
    setError("");
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function removeHistory(id: string) {
    try {
      const res = await fetch(`/api/intel/history?app=intelligence&id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (res.ok) {
        setHistory((prev) => prev.filter((h) => h.id !== id));
        if (activeHistoryId === id) setActiveHistoryId(null);
      }
    } catch {
      setError("Could not delete that saved analysis.");
    }
  }

  if (!signedIn) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-white/10 bg-[#0b0916] p-8 text-center">
        <BrainCircuit className="mx-auto mb-3 text-[#a78bfa]" size={30} />
        <h1 className="text-lg font-semibold text-white">Anime Intelligence</h1>
        <p className="mt-2 text-sm text-[#a7a5bd]">Sign in to analyse anime with spoiler protection and saved history.</p>
        <Link href="/login" className="btn-primary mt-5 inline-flex px-5 py-2 text-sm">Sign in</Link>
      </div>
    );
  }

  return (
    <div className="mi-root mx-auto w-full max-w-[1400px] pb-16">
      <style>{INTEL_CSS}</style>

      <header className="mi-hero">
        <div>
          <p className="mi-eyebrow"><BrainCircuit size={12} /> MIRAVEIL ANIME INTELLIGENCE</p>
          <h1 className="mi-title">Understand any anime, <span>without getting spoiled.</span></h1>
          <p className="mi-sub">
            Deep analysis of plot, characters, timelines, power systems, symbolism and endings — grounded in AniList data,
            with a spoiler guard enforced on both the data sent to the model and the answer it returns.
          </p>
        </div>
        <div className="mi-legend">
          <div><span className="mi-dot violet" /> Confirmed canon</div>
          <div><span className="mi-dot cyan" /> Interpretation</div>
          <div><span className="mi-dot amber" /> Fan theory</div>
        </div>
      </header>

      <div className="mi-grid">
        {/* CONTROL PANEL */}
        <section className="mi-panel" aria-label="Analysis controls">
          <div className="mi-block">
            <label className="mi-label">Anime</label>
            {anime ? (
              <div className="mi-picked">
                {anime.cover ? <img src={anime.cover} alt="" /> : <div className="mi-picked-ph" />}
                <div className="min-w-0 flex-1">
                  <p className="mi-picked-title">{anime.title}</p>
                  <p className="mi-picked-meta">{[anime.format, anime.year, anime.episodes ? `${anime.episodes} eps` : null].filter(Boolean).join(" · ") || "Selected title"}</p>
                </div>
                <button
                  type="button"
                  className="mi-link"
                  data-testid="intel-change-anime"
                  onClick={() => {
                    setAnime(null);
                    setQuery("");
                    setHits([]);
                    setSearchOpen(true);
                  }}
                >
                  Change
                </button>
              </div>
            ) : (
              <div className="mi-search">
                <Search size={14} />
                <input
                  data-testid="intel-anime-search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onFocus={() => hits.length && setSearchOpen(true)}
                  placeholder="Search a title, e.g. Attack on Titan"
                  autoComplete="off"
                />
                {searching && <span className="mi-mini-spin" />}
                {searchOpen && hits.length > 0 && (
                  <ul className="mi-hits" role="listbox" data-testid="intel-anime-hits">
                    {hits.map((hit) => (
                      <li key={hit.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setAnime(hit);
                            setQuery(hit.title);
                            setSearchOpen(false);
                            setHits([]);
                          }}
                        >
                          {hit.cover ? <img src={hit.cover} alt="" /> : <span className="mi-hit-ph" />}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[0.78rem] text-[#eceaf8]">{hit.title}</span>
                            <span className="block text-[0.64rem] text-[#8e8ca6]">
                              {[hit.titleEnglish, hit.year, hit.format].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {searchOpen && !searching && query.trim().length >= 2 && hits.length === 0 && (
                  <div className="mi-hits mi-hits-empty">No AniList match. You can still ask general questions below.</div>
                )}
              </div>
            )}
          </div>

          <div className="mi-block">
            <label className="mi-label"><ShieldCheck size={12} /> Spoiler protection</label>
            <div className="mi-levels" role="radiogroup" aria-label="Spoiler level">
              {LEVELS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  role="radio"
                  aria-checked={level === l.id}
                  data-testid={`intel-level-${l.id}`}
                  className={`mi-level ${level === l.id ? "active" : ""}`}
                  onClick={() => setLevel(l.id)}
                >
                  <span>{l.label}</span>
                  <small>{l.note}</small>
                </button>
              ))}
            </div>
            <div className="mi-row">
              {level === "episode" && (
                <label className="mi-field">
                  <span>Episode I&apos;m on</span>
                  <input
                    data-testid="intel-episode"
                    type="number"
                    min={1}
                    max={5000}
                    value={episode}
                    onChange={(e) => setEpisode(e.target.value)}
                  />
                </label>
              )}
              {level === "episode" && (
                <label className="mi-field">
                  <span>Season (optional)</span>
                  <input type="number" min={1} value={season} onChange={(e) => setSeason(e.target.value)} placeholder="—" />
                </label>
              )}
              {level === "manga" && (
                <label className="mi-field">
                  <span>Manga chapter (optional)</span>
                  <input type="number" min={0} value={chapter} onChange={(e) => setChapter(e.target.value)} placeholder="—" />
                </label>
              )}
            </div>
          </div>

          <div className="mi-block">
            <label className="mi-label">Deep analysis mode</label>
            <div className="mi-modes">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`intel-mode-${m.id}`}
                  className={`mi-mode ${mode === m.id ? "active" : ""}`}
                  onClick={() => setMode(m.id)}
                  title={m.hint}
                >
                  <span>{m.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="mi-block">
            <label className="mi-label" htmlFor="intel-question">Your question</label>
            <textarea
              id="intel-question"
              data-testid="intel-question"
              className="mi-textarea"
              rows={4}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g. Why did the protagonist refuse the offer in episode 3? Explain the power system rules so far."
            />
            <div className="mi-chips">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" className="mi-chip" onClick={() => setQuestion(s)}>
                  {s}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="mi-run"
              data-testid="intel-run"
              disabled={loading}
              onClick={() => void runAnalysis()}
            >
              {loading ? <span className="mi-mini-spin light" /> : <Sparkles size={15} />}
              {loading ? stage || "Analysing…" : "Analyse"}
            </button>
            <p className="mi-disclosure">
              Answers come from an AI model (your connected model if set, otherwise Miraveil&apos;s free model, which
              allows one reply every 45 seconds). AI can be wrong — check important facts against the source material.
            </p>
          </div>
        </section>

        {/* RESULT */}
        <section className="mi-result" aria-live="polite">
          {error && (
            <div className="mi-error" role="alert" data-testid="intel-error">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}

          {loading && !result && (
            <div className="mi-empty">
              <span className="mi-ring" />
              <p>{stage || "Analysing…"}</p>
            </div>
          )}

          {!loading && !result && !error && (
            <div className="mi-empty">
              <BrainCircuit size={34} />
              <h2>Pick a title, set your spoiler boundary, ask anything.</h2>
              <p>
                Anime Intelligence explains complicated plots, endings, motivations, hidden details and power systems.
                Choose <strong>Up to my episode</strong> and it will not touch anything after the episode you enter.
              </p>
              <ul>
                <li>Episode titles after your boundary are removed before the model sees the data.</li>
                <li>Any later-episode title that still slips through is redacted in the answer.</li>
                <li>Every analysis is saved to your history and can be exported as Markdown.</li>
              </ul>
            </div>
          )}

          {result && (
            <article className="mi-answer" data-testid="intel-answer">
              <div className="mi-answer-head">
                <div>
                  <p className="mi-answer-title">
                    <BookOpen size={14} /> {result.grounding.anime?.title || anime?.title || "General analysis"}
                  </p>
                  <p className="mi-answer-meta">
                    {MODES.find((m) => m.id === mode)?.label || mode} · {spoilerSummary} · {result.model}
                    {result.builtinModel ? " (free)" : ""}
                  </p>
                </div>
                <div className="mi-answer-actions">
                  <button type="button" onClick={() => void copyAnswer()} data-testid="intel-copy" title="Copy answer">
                    {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy"}
                  </button>
                  <button type="button" onClick={exportAnswer} data-testid="intel-export" title="Download as Markdown">
                    <Download size={14} /> Export
                  </button>
                  <button type="button" onClick={() => void regenerate()} disabled={loading} data-testid="intel-regenerate" title="Generate the answer again">
                    <RefreshCw size={14} className={loading ? "spin" : ""} /> Regenerate
                  </button>
                </div>
              </div>

              <div className="mi-chips info">
                <span className="mi-badge"><ShieldCheck size={11} /> {spoilerSummary}</span>
                {result.grounding.anime && result.grounding.anime.episodes ? (
                  <span className="mi-badge">AniList · {result.grounding.anime.episodes} eps</span>
                ) : null}
                {result.grounding.withheldCount > 0 && (
                  <span className="mi-badge">Later data withheld: {result.grounding.withheldCount} eps</span>
                )}
                {result.redactions > 0 && (
                  <span className="mi-badge warn" data-testid="intel-redactions">
                    Spoiler guard hid {result.redactions} later-episode title{result.redactions === 1 ? "" : "s"}
                  </span>
                )}
                <span className="mi-badge">{result.usage.used}/{result.usage.limit} runs today</span>
              </div>

              {loading && (
                <div className="mi-working"><span className="mi-mini-spin light" /> {stage || "Working…"}</div>
              )}

              <MarkdownLite text={result.analysis} />

              <div className="mi-thread">
                {thread.length > 2 && (
                  <details>
                    <summary>Conversation in this analysis ({thread.filter((m) => m.role === "user").length} questions)</summary>
                    {thread.slice(0, -1).map((m, i) => (
                      <p key={i} className={m.role === "user" ? "mi-t-user" : "mi-t-ai"}>
                        <strong>{m.role === "user" ? "You" : "AI"}:</strong> {m.content.slice(0, 400)}{m.content.length > 400 ? "…" : ""}
                      </p>
                    ))}
                  </details>
                )}
                <div className="mi-follow">
                  <input
                    data-testid="intel-follow"
                    value={followUp}
                    onChange={(e) => setFollowUp(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && followUp.trim().length >= 3 && !loading) void runAnalysis({ followUpText: followUp });
                    }}
                    placeholder="Ask a follow-up question about this analysis…"
                  />
                  <button
                    type="button"
                    data-testid="intel-follow-send"
                    disabled={loading || followUp.trim().length < 3}
                    onClick={() => void runAnalysis({ followUpText: followUp })}
                  >
                    <Send size={14} /> Ask
                  </button>
                </div>
              </div>
            </article>
          )}
        </section>

        {/* HISTORY */}
        <aside className="mi-history" aria-label="Saved analyses">
          <div className="mi-history-head">
            <p><History size={13} /> Saved analyses</p>
            <button type="button" onClick={() => void loadHistory()} disabled={historyBusy} title="Refresh saved analyses">
              <RefreshCw size={12} className={historyBusy ? "spin" : ""} />
            </button>
          </div>
          {history.length === 0 && (
            <p className="mi-history-empty">
              Nothing saved yet. Every analysis you run is stored here automatically.
            </p>
          )}
          <ul>
            {history.map((item) => (
              <li key={item.id} className={activeHistoryId === item.id ? "active" : ""}>
                <button type="button" className="mi-history-item" onClick={() => openHistory(item)} data-testid="intel-history-item">
                  <span className="mi-history-title">{item.payload?.animeTitle || item.title}</span>
                  <span className="mi-history-sub">{item.subtitle}</span>
                  <span className="mi-history-meta">
                    {MODES.find((m) => m.id === item.kind)?.label || item.kind} · {clock(item.updatedAt)}
                    <ChevronRight size={11} />
                  </span>
                </button>
                <button
                  type="button"
                  className="mi-history-del"
                  onClick={() => void removeHistory(item.id)}
                  aria-label="Delete saved analysis"
                  data-testid="intel-history-delete"
                >
                  <Trash2 size={12} />
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}

const INTEL_CSS = `
.mi-root { color: #e9e7f5; }
.mi-hero { display:flex; flex-wrap:wrap; gap:18px; justify-content:space-between; align-items:flex-end; padding:10px 4px 22px; }
.mi-eyebrow { display:inline-flex; align-items:center; gap:7px; font-size:.62rem; letter-spacing:.2em; text-transform:uppercase; color:#a78bfa; margin:0 0 10px; }
.mi-title { font-family: var(--font-display, Sora, sans-serif); font-size: clamp(1.5rem, 2.6vw, 2.25rem); line-height:1.1; letter-spacing:-.03em; margin:0; color:#f4f2ff; max-width: 720px; }
.mi-title span { background: linear-gradient(100deg,#a78bfa,#22d3ee); -webkit-background-clip:text; background-clip:text; color:transparent; }
.mi-sub { margin:10px 0 0; max-width: 680px; font-size:.8rem; line-height:1.6; color:#a5a3bd; }
.mi-legend { display:flex; gap:14px; flex-wrap:wrap; font-size:.68rem; color:#a5a3bd; padding:9px 13px; border:1px solid rgba(255,255,255,.08); border-radius:12px; background:rgba(12,10,24,.6); }
.mi-legend > div { display:flex; align-items:center; gap:6px; }
.mi-dot { width:7px; height:7px; border-radius:50%; display:inline-block; }
.mi-dot.violet { background:#a78bfa; } .mi-dot.cyan { background:#22d3ee; } .mi-dot.amber { background:#fbbf24; }
.mi-grid { display:grid; grid-template-columns: 340px minmax(0,1fr) 250px; gap:16px; align-items:start; }
@media (max-width: 1180px) { .mi-grid { grid-template-columns: 320px minmax(0,1fr); } .mi-history { grid-column: 1 / -1; } }
@media (max-width: 820px) { .mi-grid { grid-template-columns: 1fr; } }
.mi-panel, .mi-result, .mi-history { background: linear-gradient(180deg, rgba(22,18,40,.86), rgba(10,9,20,.9)); border:1px solid rgba(167,139,250,.16); border-radius:18px; box-shadow: 0 22px 50px -34px rgba(0,0,0,.9); }
.mi-panel { padding:16px; display:flex; flex-direction:column; gap:16px; }
.mi-result { padding:18px; min-height: 520px; display:flex; flex-direction:column; gap:12px; }
.mi-label { display:flex; align-items:center; gap:6px; font-size:.62rem; letter-spacing:.16em; text-transform:uppercase; color:#9d9bb8; margin-bottom:8px; }
.mi-search { position:relative; display:flex; align-items:center; gap:8px; border:1px solid rgba(255,255,255,.12); background:rgba(5,4,12,.7); border-radius:11px; padding:9px 11px; color:#9d9bb8; }
.mi-search input { flex:1; min-width:0; background:transparent; border:0; outline:none; color:#f0eefa; font-size:.78rem; }
.mi-hits { position:absolute; top:calc(100% + 6px); left:0; right:0; z-index:30; list-style:none; margin:0; padding:6px; background:#120f22; border:1px solid rgba(167,139,250,.3); border-radius:12px; max-height:290px; overflow:auto; box-shadow:0 24px 40px -18px #000; }
.mi-hits li button { display:flex; width:100%; text-align:left; gap:9px; align-items:center; padding:7px; border-radius:8px; border:0; background:transparent; cursor:pointer; color:inherit; }
.mi-hits li button:hover { background:rgba(167,139,250,.13); }
.mi-hits img, .mi-hit-ph { width:34px; height:46px; object-fit:cover; border-radius:5px; flex:none; background:rgba(255,255,255,.06); }
.mi-hits-empty { padding:12px; font-size:.72rem; color:#9d9bb8; position:absolute; top:calc(100% + 6px); left:0; right:0; z-index:30; background:#120f22; border:1px solid rgba(167,139,250,.3); border-radius:12px; }
.mi-picked { display:flex; align-items:center; gap:10px; padding:8px; border-radius:12px; border:1px solid rgba(167,139,250,.3); background:rgba(167,139,250,.08); }
.mi-picked img, .mi-picked-ph { width:40px; height:54px; object-fit:cover; border-radius:6px; flex:none; background:rgba(255,255,255,.06); }
.mi-picked-title { margin:0; font-size:.8rem; font-weight:600; color:#f4f2ff; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.mi-picked-meta { margin:2px 0 0; font-size:.64rem; color:#9d9bb8; }
.mi-link { background:none; border:0; color:#22d3ee; font-size:.68rem; cursor:pointer; padding:4px 6px; }
.mi-levels { display:grid; grid-template-columns:1fr 1fr; gap:6px; }
.mi-level { text-align:left; padding:8px 9px; border-radius:10px; border:1px solid rgba(255,255,255,.1); background:rgba(255,255,255,.03); color:#d7d5e6; cursor:pointer; display:flex; flex-direction:column; gap:2px; }
.mi-level small { font-size:.58rem; color:#8e8ca6; line-height:1.35; }
.mi-level.active { border-color:#a78bfa; background:rgba(167,139,250,.16); box-shadow: inset 0 0 0 1px rgba(167,139,250,.35); }
.mi-level span { font-size:.72rem; font-weight:600; }
.mi-row { display:flex; gap:8px; margin-top:9px; flex-wrap:wrap; }
.mi-field { flex:1; min-width:110px; display:flex; flex-direction:column; gap:4px; font-size:.62rem; color:#9d9bb8; }
.mi-field input { width:100%; background:rgba(5,4,12,.7); border:1px solid rgba(255,255,255,.12); border-radius:8px; padding:7px 9px; color:#f0eefa; font-size:.76rem; outline:none; }
.mi-field input:focus, .mi-textarea:focus, .mi-search:focus-within { border-color:#a78bfa; box-shadow:0 0 0 3px rgba(167,139,250,.16); }
.mi-modes { display:flex; flex-wrap:wrap; gap:6px; }
.mi-mode { padding:6px 10px; border-radius:999px; font-size:.68rem; border:1px solid rgba(255,255,255,.11); background:rgba(255,255,255,.03); color:#c9c7dc; cursor:pointer; transition: all .15s; }
.mi-mode:hover { border-color:rgba(167,139,250,.5); }
.mi-mode.active { background:linear-gradient(110deg, rgba(167,139,250,.28), rgba(34,211,238,.18)); border-color:#a78bfa; color:#fff; }
.mi-textarea { width:100%; resize:vertical; min-height:96px; background:rgba(5,4,12,.7); border:1px solid rgba(255,255,255,.12); border-radius:11px; padding:10px 11px; font-size:.78rem; line-height:1.55; color:#f0eefa; outline:none; }
.mi-chips { display:flex; flex-wrap:wrap; gap:5px; margin-top:8px; }
.mi-chip { font-size:.62rem; padding:4px 8px; border-radius:999px; border:1px dashed rgba(255,255,255,.16); background:transparent; color:#9d9bb8; cursor:pointer; }
.mi-chip:hover { color:#ddd6fe; border-color:#a78bfa; }
.mi-run { margin-top:12px; width:100%; display:flex; align-items:center; justify-content:center; gap:8px; padding:11px 14px; border-radius:12px; border:0; cursor:pointer; font-weight:700; font-size:.8rem; color:#0b0716; background:linear-gradient(100deg,#a78bfa,#22d3ee); box-shadow:0 12px 30px -14px rgba(139,92,246,.8); }
.mi-run:disabled { opacity:.7; cursor:wait; }
.mi-disclosure { margin:9px 0 0; font-size:.6rem; line-height:1.5; color:#7d7b96; }
.mi-error { display:flex; gap:8px; align-items:flex-start; padding:10px 12px; border-radius:11px; border:1px solid rgba(248,113,113,.35); background:rgba(248,113,113,.1); color:#fecaca; font-size:.74rem; }
.mi-empty { flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; color:#8e8ca6; padding:26px; gap:8px; }
.mi-empty h2 { margin:6px 0 0; font-size:1rem; color:#e4e1f6; font-weight:600; }
.mi-empty p { margin:0; max-width:480px; font-size:.76rem; line-height:1.6; }
.mi-empty ul { margin:10px 0 0; padding:0; list-style:none; display:flex; flex-direction:column; gap:5px; font-size:.7rem; text-align:left; color:#a5a3bd; }
.mi-empty li::before { content:"◆ "; color:#22d3ee; font-size:.55rem; }
.mi-ring { width:30px; height:30px; border-radius:50%; border:3px solid rgba(167,139,250,.2); border-top-color:#a78bfa; animation: mi-spin .8s linear infinite; }
.mi-mini-spin { width:12px; height:12px; border-radius:50%; border:2px solid rgba(167,139,250,.25); border-top-color:#a78bfa; animation: mi-spin .7s linear infinite; display:inline-block; flex:none; }
.mi-mini-spin.light { border-color: rgba(11,7,22,.25); border-top-color:#140c2e; }
.spin { animation: mi-spin .9s linear infinite; }
@keyframes mi-spin { to { transform: rotate(360deg); } }
.mi-answer { display:flex; flex-direction:column; gap:10px; }
.mi-answer-head { display:flex; flex-wrap:wrap; gap:10px; justify-content:space-between; align-items:flex-start; padding-bottom:12px; border-bottom:1px solid rgba(255,255,255,.07); }
.mi-answer-title { display:flex; align-items:center; gap:7px; margin:0; font-size:.92rem; font-weight:600; color:#f6f4ff; }
.mi-answer-meta { margin:4px 0 0; font-size:.66rem; color:#9d9bb8; }
.mi-answer-actions { display:flex; gap:6px; flex-wrap:wrap; }
.mi-answer-actions button { display:inline-flex; align-items:center; gap:5px; font-size:.66rem; padding:6px 9px; border-radius:8px; border:1px solid rgba(255,255,255,.12); background:rgba(255,255,255,.04); color:#d7d5e6; cursor:pointer; }
.mi-answer-actions button:hover:not(:disabled) { border-color:#a78bfa; color:#fff; }
.mi-answer-actions button:disabled { opacity:.5; cursor:wait; }
.mi-chips.info { margin-top:0; gap:6px; }
.mi-badge { display:inline-flex; align-items:center; gap:5px; font-size:.62rem; padding:4px 9px; border-radius:999px; border:1px solid rgba(167,139,250,.3); background:rgba(167,139,250,.1); color:#d8ccff; }
.mi-badge.warn { border-color: rgba(251,191,36,.4); background:rgba(251,191,36,.1); color:#fde68a; }
.mi-working { display:flex; align-items:center; gap:8px; font-size:.72rem; color:#c4b5fd; padding:6px 0; }
.mi-md code { font-family: ui-monospace, monospace; font-size:.75rem; background:rgba(255,255,255,.08); padding:1px 5px; border-radius:4px; color:#a5f3fc; }
.mi-thread { border-top:1px solid rgba(255,255,255,.07); padding-top:12px; margin-top:4px; display:flex; flex-direction:column; gap:10px; }
.mi-thread details summary { cursor:pointer; font-size:.68rem; color:#9d9bb8; }
.mi-t-user { margin:8px 0 0; font-size:.72rem; color:#d7d5e6; } .mi-t-ai { margin:6px 0 0; font-size:.72rem; color:#9d9bb8; }
.mi-follow { display:flex; gap:7px; }
.mi-follow input { flex:1; min-width:0; background:rgba(5,4,12,.7); border:1px solid rgba(255,255,255,.12); border-radius:10px; padding:9px 11px; font-size:.76rem; color:#f0eefa; outline:none; }
.mi-follow input:focus { border-color:#a78bfa; }
.mi-follow button { display:inline-flex; align-items:center; gap:6px; padding:0 14px; border-radius:10px; border:0; cursor:pointer; font-size:.72rem; font-weight:600; color:#0b0716; background:linear-gradient(100deg,#a78bfa,#22d3ee); }
.mi-follow button:disabled { opacity:.45; cursor:not-allowed; }
.mi-history { padding:14px; display:flex; flex-direction:column; gap:10px; }
.mi-history-head { display:flex; align-items:center; justify-content:space-between; font-size:.68rem; letter-spacing:.06em; color:#c4b5fd; }
.mi-history-head p { display:flex; align-items:center; gap:6px; margin:0; }
.mi-history-head button { background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.1); border-radius:7px; color:#c9c7dc; padding:4px 6px; cursor:pointer; }
.mi-history-empty { margin:0; font-size:.7rem; line-height:1.55; color:#8e8ca6; }
.mi-history ul { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:6px; max-height:620px; overflow:auto; }
.mi-history li { position:relative; display:flex; gap:4px; align-items:stretch; border-radius:10px; border:1px solid rgba(255,255,255,.07); background:rgba(255,255,255,.025); }
.mi-history li.active { border-color:#a78bfa; background:rgba(167,139,250,.12); }
.mi-history-item { flex:1; min-width:0; text-align:left; background:none; border:0; color:inherit; padding:8px 9px; cursor:pointer; display:flex; flex-direction:column; gap:2px; }
.mi-history-title { font-size:.72rem; font-weight:600; color:#eceaf8; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.mi-history-sub { font-size:.6rem; color:#9d9bb8; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.mi-history-meta { display:flex; align-items:center; gap:3px; font-size:.58rem; color:#7d7b96; margin-top:2px; }
.mi-history-del { background:none; border:0; color:#7d7b96; cursor:pointer; padding:0 8px; border-radius:0 10px 10px 0; }
.mi-history-del:hover { color:#fca5a5; background:rgba(248,113,113,.1); }
`;
