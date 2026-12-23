"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  Trash2,
  Download,
  Copy,
  Check,
  RefreshCw,
  ShieldQuestion,
  History,
  ChevronRight,
  AlertCircle,
  Crosshair,
  HelpCircle,
} from "lucide-react";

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
  via?: "guess" | "keyword";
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

type SearchResult = {
  candidates: Candidate[];
  verdict: Verdict;
  model: string;
  builtinModel: boolean;
  usage: { used: number; limit: number; remaining: number };
  savedId: string;
};

type HistoryItem = {
  id: string;
  title: string;
  subtitle: string;
  updatedAt: string;
  payload: {
    clues?: string;
    refinement?: string;
    timeframe?: string;
    candidates?: Candidate[];
    verdict?: Verdict;
    builtinModel?: boolean;
  };
};

const EXAMPLES = [
  "A white-haired character fought someone in a destroyed city and there was a purple explosion",
  "A boy finds a notebook that can kill anyone whose name he writes in it",
  "Pirates with superpowers search for a legendary treasure",
];

const CONFIDENCE_LABEL: Record<Verdict["confidence"], string> = {
  high: "Strong match",
  medium: "Possible match",
  low: "Weak match",
};

function when(iso: string) {
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

export default function DetectiveApp({ signedIn }: { signedIn: boolean }) {
  const [clues, setClues] = useState("");
  const [timeframe, setTimeframe] = useState("");
  const [refinement, setRefinement] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!signedIn) return;
    setHistoryBusy(true);
    try {
      const res = await fetch("/api/intel/history?app=detective", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { items: HistoryItem[] };
        setHistory(Array.isArray(data.items) ? data.items : []);
      }
    } catch {
      /* keep existing list */
    } finally {
      setHistoryBusy(false);
    }
  }, [signedIn]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  async function search(opts: { refine?: boolean } = {}) {
    if (loading) return;
    setError("");
    const baseClues = clues.trim();
    if (baseClues.length < 10) {
      setError("Describe what you remember in a few more words.");
      return;
    }
    if (opts.refine && refinement.trim().length < 2) {
      setError("Add a detail to narrow the search.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/detective/search", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          clues: baseClues,
          timeframe,
          refinement: opts.refine ? refinement.trim() : "",
          previousIds: opts.refine && result ? result.candidates.map((c) => c.id) : [],
        }),
      });
      const data = (await res.json()) as SearchResult & { error?: string };
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
      setResult(data);
      setSelectedId(data.verdict.bestId ?? data.candidates[0]?.id ?? null);
      setActiveId(data.savedId);
      if (opts.refine) setRefinement("");
      void loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  }

  async function copyTop() {
    if (!result) return;
    const best = result.candidates.find((c) => c.id === result.verdict.bestId) || result.candidates[0];
    if (!best) return;
    const text = [
      `Most likely: ${best.title}${best.year ? ` (${best.year})` : ""}`,
      `Confidence: ${CONFIDENCE_LABEL[result.verdict.confidence]}`,
      result.verdict.why,
      result.verdict.matches.length ? `Matched clues: ${result.verdict.matches.join("; ")}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Copy failed. Your browser blocked clipboard access.");
    }
  }

  function exportResult() {
    if (!result) return;
    const blob = new Blob([JSON.stringify({ clues, timeframe, ...result }, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "miraveil-detective-result.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function openHistory(item: HistoryItem) {
    const p = item.payload || {};
    if (!p.verdict || !p.candidates) return;
    setClues(p.clues || item.title);
    setTimeframe(p.timeframe || "");
    setRefinement("");
    setResult({
      candidates: p.candidates,
      verdict: p.verdict,
      model: p.builtinModel ? "Miraveil free model" : "Connected model",
      builtinModel: Boolean(p.builtinModel),
      usage: { used: 0, limit: 30, remaining: 0 },
      savedId: item.id,
    });
    setSelectedId(p.verdict.bestId ?? p.candidates[0]?.id ?? null);
    setActiveId(item.id);
    setError("");
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function removeHistory(id: string) {
    try {
      const res = await fetch(`/api/intel/history?app=detective&id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (res.ok) {
        setHistory((prev) => prev.filter((h) => h.id !== id));
        if (activeId === id) setActiveId(null);
      }
    } catch {
      setError("Could not delete that saved search.");
    }
  }

  if (!signedIn) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-white/10 bg-[#0b0916] p-8 text-center">
        <Crosshair className="mx-auto mb-3 text-[#22d3ee]" size={30} />
        <h1 className="text-lg font-semibold text-white">Anime Detective</h1>
        <p className="mt-2 text-sm text-[#a7a5bd]">Sign in to identify an anime from the clues you remember.</p>
        <Link href="/login" className="btn-primary mt-5 inline-flex px-5 py-2 text-sm">Sign in</Link>
      </div>
    );
  }

  const best = result?.candidates.find((c) => c.id === result.verdict.bestId) || null;
  const selected = result?.candidates.find((c) => c.id === selectedId) || best || result?.candidates[0] || null;
  const others = result?.candidates.filter((c) => c.id !== (best?.id ?? -1)) ?? [];

  return (
    <div className="det-root mx-auto w-full max-w-[1400px] pb-16">
      <style>{DET_CSS}</style>

      <header className="det-hero">
        <p className="det-eyebrow"><Crosshair size={12} /> MIRAVEIL ANIME DETECTIVE</p>
        <h1 className="det-title">Remember the scene, <span>not the name?</span></h1>
        <p className="det-sub">
          Describe a scene, a character, a fight, a quote or a vague memory. Anime Detective searches real AniList
          titles for your clues, then ranks the candidates and tells you why — and asks the next question that would
          narrow it down.
        </p>
      </header>

      <div className="det-grid">
        <section className="det-panel">
          <label className="det-label" htmlFor="det-clues">What do you remember?</label>
          <textarea
            id="det-clues"
            data-testid="det-clues"
            className="det-textarea"
            rows={6}
            value={clues}
            onChange={(e) => setClues(e.target.value)}
            placeholder="e.g. I remember an anime where a white-haired character fought someone in a destroyed city and there was a purple explosion. The art style looked like 2010s."
          />
          <div className="det-examples">
            {EXAMPLES.map((ex) => (
              <button key={ex} type="button" className="det-example" onClick={() => setClues(ex)}>
                {ex.length > 48 ? `${ex.slice(0, 48)}…` : ex}
              </button>
            ))}
          </div>

          <label className="det-label" htmlFor="det-year">Approximate release period (optional)</label>
          <input
            id="det-year"
            data-testid="det-timeframe"
            className="det-input"
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value)}
            placeholder="e.g. 2012–2016 or early 2000s"
          />

          <button type="button" className="det-run" data-testid="det-run" disabled={loading} onClick={() => void search()}>
            {loading ? <span className="det-spin light" /> : <Sparkles size={15} />}
            {loading ? "Searching AniList and ranking…" : result ? "Search again" : "Identify this anime"}
          </button>

          {error && (
            <div className="det-error" role="alert" data-testid="det-error">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="det-refine">
              <label className="det-label" htmlFor="det-refine">Narrow it down (optional)</label>
              <p className="det-refine-note">
                Add one more detail. The search keeps the current candidates and checks your new clue against them
                plus fresh AniList matches.
              </p>
              <div className="det-refine-row">
                <input
                  id="det-refine"
                  data-testid="det-refine"
                  className="det-input"
                  value={refinement}
                  onChange={(e) => setRefinement(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && refinement.trim().length >= 2 && !loading) void search({ refine: true });
                  }}
                  placeholder="e.g. the main character used a sword, it had 24 episodes"
                />
                <button
                  type="button"
                  className="det-refine-btn"
                  data-testid="det-refine-run"
                  disabled={loading || refinement.trim().length < 2}
                  onClick={() => void search({ refine: true })}
                >
                  Refine
                </button>
              </div>
            </div>
          )}

          <p className="det-disclosure">
            Anime Detective matches text clues against AniList metadata with an AI model. Screenshot identification is
            not available in this version. AI can be wrong — confirm the result before you start watching. The free
            Miraveil model allows one reply every 45 seconds; connect your own model in AI Studio for instant searches.
          </p>
        </section>

        <section className="det-result" aria-live="polite">
          {!result && !loading && (
            <div className="det-empty">
              <ShieldQuestion size={34} />
              <h2>Give it whatever you remember.</h2>
              <p>
                A hair colour, a power, a fight in a ruined city, a notebook, a quote, a year. Vague memories work —
                the detective turns your words into AniList searches, reads the most promising records and ranks them.
              </p>
              <ul>
                <li>Real candidates from AniList — the model can only choose from titles that exist.</li>
                <li>Confidence, matching clues and alternative possibilities.</li>
                <li>Refine the result with one more clue, then export or revisit it from history.</li>
              </ul>
            </div>
          )}

          {loading && !result && (
            <div className="det-empty">
              <span className="det-ring" />
              <p>Reading clues, searching AniList, ranking candidates…</p>
            </div>
          )}

          {result && (
            <div className="det-found" data-testid="det-result">
              <div className="det-verdict">
                <div className="det-verdict-top">
                  <p className="det-verdict-eyebrow">Most likely answer</p>
                  <span className={`det-conf ${result.verdict.confidence}`} data-testid="det-confidence">
                    {CONFIDENCE_LABEL[result.verdict.confidence]}
                  </span>
                </div>
                {best ? (
                  <div className="det-best">
                    {best.cover ? <img src={best.cover} alt="" /> : <div className="det-best-ph" />}
                    <div className="min-w-0">
                      <h2>{best.title}</h2>
                      <p className="det-best-meta">
                        {[best.titleEnglish, best.year, best.format, best.episodes ? `${best.episodes} episodes` : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      <div className="det-genres">
                        {best.genres.map((g) => <span key={g}>{g}</span>)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="det-no-best">No candidate fit the clues yet. Add a detail below.</p>
                )}
                <p className="det-why" data-testid="det-why">{result.verdict.why}</p>
                {result.verdict.matches.length > 0 && (
                  <div className="det-matches">
                    <p className="det-mini-label">Clues that matched</p>
                    <ul>
                      {result.verdict.matches.map((m, i) => <li key={i}><Check size={12} /> {m}</li>)}
                    </ul>
                  </div>
                )}
                {result.verdict.episodes && (
                  <p className="det-episodes"><strong>Episode / arc hint:</strong> {result.verdict.episodes}</p>
                )}
                {result.verdict.nextQuestion && (
                  <div className="det-next" data-testid="det-next-question">
                    <HelpCircle size={14} />
                    <span><strong>Next question:</strong> {result.verdict.nextQuestion}</span>
                  </div>
                )}
                <div className="det-tools">
                  <button type="button" onClick={() => void copyTop()} data-testid="det-copy">
                    {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy answer"}
                  </button>
                  <button type="button" onClick={exportResult} data-testid="det-export">
                    <Download size={13} /> Export JSON
                  </button>
                  <button type="button" onClick={() => void search()} disabled={loading} data-testid="det-regenerate">
                    <RefreshCw size={13} className={loading ? "spin" : ""} /> Search again
                  </button>
                </div>
                <p className="det-model">
                  Ranked by {result.model}{result.builtinModel ? " (free)" : ""} · {result.usage.used}/{result.usage.limit} searches today
                  {result.verdict.source === "fallback" ? " · AI ranking unavailable, showing keyword matches" : ""}
                </p>
              </div>

              {result.candidates.length > 0 && (
                <div className="det-cands">
                  <p className="det-sec-title">All candidates ({result.candidates.length})</p>
                  <div className="det-cand-grid">
                    {result.candidates.map((c) => {
                      const alt = result.verdict.alternatives.find((a) => a.id === c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          className={`det-cand ${selected?.id === c.id ? "active" : ""}`}
                          onClick={() => setSelectedId(c.id)}
                          data-testid="det-candidate"
                        >
                          {c.cover ? <img src={c.cover} alt="" /> : <span className="det-cand-ph" />}
                          <span className="min-w-0 flex-1 text-left">
                            <span className="block truncate text-[0.78rem] font-semibold text-[#f1effc]">{c.title}</span>
                            <span className="block truncate text-[0.62rem] text-[#9d9bb8]">
                              {[c.year, c.format, c.episodes ? `${c.episodes} eps` : null].filter(Boolean).join(" · ")}
                            </span>
                            {c.id === result.verdict.bestId && <span className="det-tag best">Best match</span>}
                            {c.via === "guess" && <span className="det-tag alt">AI recognised</span>}
                            {alt && <span className="det-tag alt">Alternative</span>}
                          </span>
                          <ChevronRight size={14} className="det-cand-arrow" />
                        </button>
                      );
                    })}
                  </div>

                  {selected && (
                    <div className="det-detail" data-testid="det-detail">
                      <p className="det-sec-title">{selected.title}{selected.titleEnglish ? ` · ${selected.titleEnglish}` : ""}</p>
                      {selected.synopsis ? (
                        <p className="det-synopsis">{selected.synopsis}</p>
                      ) : (
                        <p className="det-synopsis muted">AniList has no synopsis for this entry.</p>
                      )}
                      {selected.characters.length > 0 && (
                        <>
                          <p className="det-mini-label">Characters (AniList)</p>
                          <div className="det-genres">
                            {selected.characters.map((ch) => <span key={ch}>{ch}</span>)}
                          </div>
                        </>
                      )}
                      <a
                        className="det-link"
                        href={`https://anilist.co/anime/${selected.id}`}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        Open on AniList
                      </a>
                    </div>
                  )}

                  {result.verdict.alternatives.length > 0 && (
                    <div className="det-alts">
                      <p className="det-mini-label">Why the alternatives were considered</p>
                      <ul>
                        {result.verdict.alternatives.map((a) => {
                          const c = result.candidates.find((x) => x.id === a.id);
                          return (
                            <li key={a.id}>
                              <button type="button" onClick={() => setSelectedId(a.id)}>{c?.title || `Anime ${a.id}`}</button>
                              <span>{a.reason}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {others.length === 0 && result.candidates.length === 1 && (
                    <p className="det-single">Only one AniList candidate matched. Add a detail to widen the search.</p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        <aside className="det-history" aria-label="Saved searches">
          <div className="det-history-head">
            <p><History size={13} /> Saved searches</p>
            <button type="button" onClick={() => void loadHistory()} disabled={historyBusy} title="Refresh saved searches">
              <RefreshCw size={12} className={historyBusy ? "spin" : ""} />
            </button>
          </div>
          {history.length === 0 && <p className="det-history-empty">No searches yet. Each search is saved here with its clues and results.</p>}
          <ul>
            {history.map((item) => (
              <li key={item.id} className={activeId === item.id ? "active" : ""}>
                <button type="button" className="det-history-item" onClick={() => openHistory(item)} data-testid="det-history-item">
                  <span className="det-history-title">{item.title}</span>
                  <span className="det-history-sub">{item.subtitle}</span>
                  <span className="det-history-meta">{when(item.updatedAt)} <ChevronRight size={11} /></span>
                </button>
                <button
                  type="button"
                  className="det-history-del"
                  onClick={() => void removeHistory(item.id)}
                  aria-label="Delete saved search"
                  data-testid="det-history-delete"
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

const DET_CSS = `
.det-root { color:#e9e7f5; }
.det-hero { padding:10px 4px 22px; }
.det-eyebrow { display:inline-flex; align-items:center; gap:7px; font-size:.62rem; letter-spacing:.2em; text-transform:uppercase; color:#22d3ee; margin:0 0 10px; }
.det-title { font-family: var(--font-display, Sora, sans-serif); font-size: clamp(1.5rem, 2.6vw, 2.25rem); line-height:1.1; letter-spacing:-.03em; margin:0; color:#f4f2ff; }
.det-title span { background: linear-gradient(100deg,#22d3ee,#a78bfa); -webkit-background-clip:text; background-clip:text; color:transparent; }
.det-sub { margin:10px 0 0; max-width: 720px; font-size:.8rem; line-height:1.6; color:#a5a3bd; }
.det-grid { display:grid; grid-template-columns: 360px minmax(0,1fr) 250px; gap:16px; align-items:start; }
@media (max-width: 1180px) { .det-grid { grid-template-columns: 340px minmax(0,1fr); } .det-history { grid-column: 1 / -1; } }
@media (max-width: 820px) { .det-grid { grid-template-columns: 1fr; } }
.det-panel, .det-result, .det-history { background: linear-gradient(180deg, rgba(16,22,38,.86), rgba(8,10,20,.92)); border:1px solid rgba(34,211,238,.16); border-radius:18px; box-shadow: 0 22px 50px -34px rgba(0,0,0,.9); }
.det-panel { padding:16px; display:flex; flex-direction:column; gap:9px; }
.det-result { padding:18px; min-height: 540px; }
.det-label { font-size:.62rem; letter-spacing:.16em; text-transform:uppercase; color:#9d9bb8; margin-top:4px; }
.det-textarea { width:100%; resize:vertical; min-height:130px; background:rgba(4,6,14,.75); border:1px solid rgba(255,255,255,.12); border-radius:11px; padding:10px 11px; font-size:.78rem; line-height:1.55; color:#f0eefa; outline:none; }
.det-textarea:focus, .det-input:focus { border-color:#22d3ee; box-shadow:0 0 0 3px rgba(34,211,238,.16); }
.det-examples { display:flex; flex-wrap:wrap; gap:5px; }
.det-example { font-size:.62rem; padding:4px 8px; border-radius:999px; border:1px dashed rgba(255,255,255,.16); background:transparent; color:#9d9bb8; cursor:pointer; text-align:left; }
.det-example:hover { color:#cffafe; border-color:#22d3ee; }
.det-input { width:100%; background:rgba(4,6,14,.75); border:1px solid rgba(255,255,255,.12); border-radius:10px; padding:9px 11px; font-size:.76rem; color:#f0eefa; outline:none; }
.det-run { margin-top:8px; width:100%; display:flex; align-items:center; justify-content:center; gap:8px; padding:11px 14px; border-radius:12px; border:0; cursor:pointer; font-weight:700; font-size:.8rem; color:#041018; background:linear-gradient(100deg,#22d3ee,#a78bfa); box-shadow:0 12px 30px -14px rgba(34,211,238,.8); }
.det-run:disabled { opacity:.7; cursor:wait; }
.det-error { display:flex; gap:8px; align-items:flex-start; padding:10px 12px; border-radius:11px; border:1px solid rgba(248,113,113,.35); background:rgba(248,113,113,.1); color:#fecaca; font-size:.74rem; }
.det-refine { margin-top:6px; padding-top:12px; border-top:1px solid rgba(255,255,255,.08); display:flex; flex-direction:column; gap:6px; }
.det-refine-note { margin:0; font-size:.64rem; line-height:1.5; color:#8e8ca6; }
.det-refine-row { display:flex; gap:6px; }
.det-refine-btn { padding:0 14px; border-radius:10px; border:1px solid rgba(34,211,238,.5); background:rgba(34,211,238,.14); color:#a5f3fc; font-size:.72rem; font-weight:600; cursor:pointer; }
.det-refine-btn:disabled { opacity:.4; cursor:not-allowed; }
.det-disclosure { margin:6px 0 0; font-size:.6rem; line-height:1.5; color:#7d7b96; }
.det-spin { width:12px; height:12px; border-radius:50%; border:2px solid rgba(255,255,255,.3); border-top-color:#fff; animation: det-spin .7s linear infinite; display:inline-block; }
.det-spin.light { border-color:rgba(4,16,24,.25); border-top-color:#041018; }
.spin { animation: det-spin .9s linear infinite; }
@keyframes det-spin { to { transform: rotate(360deg); } }
.det-ring { width:30px; height:30px; border-radius:50%; border:3px solid rgba(34,211,238,.2); border-top-color:#22d3ee; animation: det-spin .8s linear infinite; }
.det-empty { min-height: 480px; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; color:#8e8ca6; padding:26px; gap:8px; }
.det-empty h2 { margin:6px 0 0; font-size:1rem; color:#e4e1f6; font-weight:600; }
.det-empty p { margin:0; max-width:480px; font-size:.76rem; line-height:1.6; }
.det-empty ul { margin:10px 0 0; padding:0; list-style:none; display:flex; flex-direction:column; gap:5px; font-size:.7rem; text-align:left; color:#a5a3bd; }
.det-empty li::before { content:"◆ "; color:#22d3ee; font-size:.55rem; }
.det-found { display:flex; flex-direction:column; gap:16px; }
.det-verdict { padding:16px; border-radius:14px; border:1px solid rgba(34,211,238,.28); background: linear-gradient(160deg, rgba(34,211,238,.08), rgba(167,139,250,.06) 60%, transparent); display:flex; flex-direction:column; gap:10px; }
.det-verdict-top { display:flex; justify-content:space-between; align-items:center; gap:8px; }
.det-verdict-eyebrow { margin:0; font-size:.6rem; letter-spacing:.18em; text-transform:uppercase; color:#67e8f9; }
.det-conf { font-size:.62rem; padding:3px 9px; border-radius:999px; border:1px solid; }
.det-conf.high { color:#86efac; border-color:rgba(134,239,172,.45); background:rgba(134,239,172,.1); }
.det-conf.medium { color:#fde68a; border-color:rgba(253,230,138,.45); background:rgba(253,230,138,.1); }
.det-conf.low { color:#fca5a5; border-color:rgba(252,165,165,.45); background:rgba(252,165,165,.1); }
.det-best { display:flex; gap:12px; align-items:center; }
.det-best img, .det-best-ph { width:66px; height:92px; border-radius:8px; object-fit:cover; flex:none; background:rgba(255,255,255,.06); box-shadow:0 10px 24px -12px #000; }
.det-best h2 { margin:0; font-family: var(--font-display, Sora, sans-serif); font-size:1.15rem; letter-spacing:-.02em; color:#f6f4ff; }
.det-best-meta { margin:3px 0 0; font-size:.68rem; color:#a5a3bd; }
.det-genres { display:flex; flex-wrap:wrap; gap:4px; margin-top:6px; }
.det-genres span { font-size:.6rem; padding:2px 7px; border-radius:999px; border:1px solid rgba(255,255,255,.12); background:rgba(255,255,255,.04); color:#c9c7dc; }
.det-why { margin:0; font-size:.8rem; line-height:1.6; color:#e4e1f6; white-space:pre-wrap; }
.det-no-best { margin:0; font-size:.82rem; color:#fde68a; }
.det-mini-label { margin:0 0 5px; font-size:.6rem; letter-spacing:.14em; text-transform:uppercase; color:#9d9bb8; }
.det-matches ul { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:4px; }
.det-matches li { display:flex; gap:6px; align-items:flex-start; font-size:.72rem; color:#d7d5e6; }
.det-matches li svg { color:#34d399; margin-top:2px; flex:none; }
.det-episodes { margin:0; font-size:.72rem; color:#c9c7dc; line-height:1.5; }
.det-next { display:flex; gap:8px; align-items:flex-start; padding:9px 11px; border-radius:10px; border:1px solid rgba(167,139,250,.3); background:rgba(167,139,250,.1); font-size:.72rem; color:#ddd6fe; line-height:1.5; }
.det-next svg { flex:none; margin-top:1px; }
.det-tools { display:flex; flex-wrap:wrap; gap:6px; }
.det-tools button { display:inline-flex; align-items:center; gap:5px; font-size:.66rem; padding:6px 10px; border-radius:8px; border:1px solid rgba(255,255,255,.12); background:rgba(255,255,255,.04); color:#d7d5e6; cursor:pointer; }
.det-tools button:hover:not(:disabled) { border-color:#22d3ee; color:#fff; }
.det-tools button:disabled { opacity:.5; cursor:wait; }
.det-model { margin:0; font-size:.6rem; color:#7d7b96; }
.det-sec-title { margin:0 0 8px; font-size:.72rem; font-weight:600; color:#e4e1f6; }
.det-cand-grid { display:grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap:8px; }
.det-cand { display:flex; align-items:center; gap:9px; padding:7px; border-radius:11px; border:1px solid rgba(255,255,255,.09); background:rgba(255,255,255,.025); cursor:pointer; color:inherit; transition: border-color .15s, background .15s; }
.det-cand:hover { border-color:rgba(34,211,238,.5); }
.det-cand.active { border-color:#22d3ee; background:rgba(34,211,238,.1); }
.det-cand img, .det-cand-ph { width:38px; height:52px; border-radius:6px; object-fit:cover; flex:none; background:rgba(255,255,255,.06); }
.det-cand-arrow { color:#61627a; flex:none; }
.det-tag { display:inline-block; margin-top:3px; margin-right:4px; font-size:.54rem; letter-spacing:.08em; text-transform:uppercase; padding:1px 6px; border-radius:999px; }
.det-tag.best { background:rgba(34,211,238,.18); color:#a5f3fc; border:1px solid rgba(34,211,238,.4); }
.det-tag.alt { background:rgba(167,139,250,.15); color:#ddd6fe; border:1px solid rgba(167,139,250,.35); }
.det-detail { margin-top:12px; padding:13px; border-radius:12px; border:1px solid rgba(255,255,255,.08); background:rgba(255,255,255,.025); display:flex; flex-direction:column; gap:8px; }
.det-synopsis { margin:0; font-size:.74rem; line-height:1.6; color:#c9c7dc; }
.det-synopsis.muted { color:#8e8ca6; font-style:italic; }
.det-link { align-self:flex-start; font-size:.68rem; color:#67e8f9; text-decoration:underline; text-underline-offset:3px; }
.det-alts ul { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:6px; }
.det-alts li { font-size:.7rem; color:#a5a3bd; line-height:1.5; display:flex; flex-direction:column; gap:2px; }
.det-alts li button { align-self:flex-start; font-size:.7rem; font-weight:600; color:#ddd6fe; background:none; border:0; padding:0; cursor:pointer; text-decoration:underline; text-underline-offset:3px; }
.det-single { margin:8px 0 0; font-size:.68rem; color:#8e8ca6; }
.det-history { padding:14px; display:flex; flex-direction:column; gap:10px; }
.det-history-head { display:flex; align-items:center; justify-content:space-between; font-size:.68rem; letter-spacing:.06em; color:#a5f3fc; }
.det-history-head p { display:flex; align-items:center; gap:6px; margin:0; }
.det-history-head button { background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.1); border-radius:7px; color:#c9c7dc; padding:4px 6px; cursor:pointer; }
.det-history-empty { margin:0; font-size:.7rem; line-height:1.55; color:#8e8ca6; }
.det-history ul { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:6px; max-height:620px; overflow:auto; }
.det-history li { display:flex; border-radius:10px; border:1px solid rgba(255,255,255,.07); background:rgba(255,255,255,.025); }
.det-history li.active { border-color:#22d3ee; background:rgba(34,211,238,.1); }
.det-history-item { flex:1; min-width:0; text-align:left; background:none; border:0; color:inherit; padding:8px 9px; cursor:pointer; display:flex; flex-direction:column; gap:2px; }
.det-history-title { font-size:.7rem; font-weight:600; color:#eceaf8; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.det-history-sub { font-size:.6rem; color:#9d9bb8; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.det-history-meta { display:flex; align-items:center; gap:3px; font-size:.58rem; color:#7d7b96; margin-top:2px; }
.det-history-del { background:none; border:0; color:#7d7b96; cursor:pointer; padding:0 8px; border-radius:0 10px 10px 0; }
.det-history-del:hover { color:#fca5a5; background:rgba(248,113,113,.1); }
`;
