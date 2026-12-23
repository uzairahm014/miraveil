"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BrainCircuit,
  Check,
  Copy,
  Download,
  FlaskConical,
  History,
  Info,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import MarkdownLite from "@/components/MarkdownLite";
import type { PsychMode, PsychResult, PsychTrait, PsychLink } from "@/lib/psych-lab";

type SpoilerLevel = "none" | "episode" | "full" | "manga";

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

type CastMember = { name: string; role: string; image: string | null };

type Result = {
  mode: PsychMode;
  result: PsychResult | null;
  fallbackText: string;
  redactions: number;
  model: string;
  builtinModel: boolean;
  grounding: {
    anime: { id: number; title: string; episodes: number | null } | null;
    allowedThroughEpisode: number | null;
    withheldCount: number;
    redactedTitles: string[];
  };
  usage: { used: number; limit: number; remaining: number } | null;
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
    mode?: PsychMode;
    character?: string;
    characterB?: string;
    scenario?: string;
    progress?: { level: SpoilerLevel; currentEpisode: number; season: number | null; mangaChapter: number | null };
    result?: PsychResult | null;
    fallbackText?: string;
    redactions?: number;
    builtinModel?: boolean;
  };
};

const MODES: { id: PsychMode; label: string; hint: string }[] = [
  { id: "profile", label: "Personality lab", hint: "Traits, motives, fears, conflicts, growth" },
  { id: "relationships", label: "Relationship analyser", hint: "Who matters and why" },
  { id: "evolution", label: "Character evolution", hint: "How they change across the story" },
  { id: "decisions", label: "Decision analyser", hint: "Why they chose what they chose" },
  { id: "comparison", label: "Character comparison", hint: "Two characters, side by side" },
  { id: "whatif", label: "What-if laboratory", hint: "A labelled hypothetical scenario" },
];

const LEVELS: { id: SpoilerLevel; label: string }[] = [
  { id: "none", label: "No spoilers" },
  { id: "episode", label: "Up to my episode" },
  { id: "full", label: "Full series" },
  { id: "manga", label: "Full + manga" },
];

const LIST_SECTIONS: { key: keyof PsychResult; label: string; notSingle: boolean }[] = [
  { key: "motivations", label: "Motivations", notSingle: false },
  { key: "strengths", label: "Strengths", notSingle: false },
  { key: "weaknesses", label: "Weaknesses", notSingle: false },
  { key: "fears", label: "Fears", notSingle: false },
  { key: "values", label: "Values", notSingle: false },
  { key: "internalConflicts", label: "Internal conflicts", notSingle: false },
];

function dayLabel(iso: string) {
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

function shortName(name: string) {
  const first = name.trim().split(/\s+/)[0] || name;
  return first.length > 9 ? `${first.slice(0, 8)}…` : first;
}

function Constellation({ center, links }: { center: string; links: PsychLink[] }) {
  const items = links.slice(0, 8);
  const W = 360;
  const H = 300;
  const cx = W / 2;
  const cy = H / 2;
  const rx = 128;
  const ry = 104;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="ps-graph" role="img" aria-label={`Relationship map for ${center}`} data-testid="ps-relationships-graph">
      <defs>
        <radialGradient id="psCore" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fb7185" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#fb7185" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={cx} cy={cy} r="78" fill="url(#psCore)" />
      {items.map((item, i) => {
        const angle = (Math.PI * 2 * i) / Math.max(1, items.length) - Math.PI / 2;
        const x = cx + Math.cos(angle) * rx;
        const y = cy + Math.sin(angle) * ry;
        return (
          <g key={`${item.name}-${i}`}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(251,113,133,0.4)" strokeWidth="1" strokeDasharray="3 3" />
            <circle cx={x} cy={y} r="8.5" fill="#1d1027" stroke="#f0abfc" strokeWidth="1.2" />
            <text x={x} y={y + 21} textAnchor="middle" fontSize="8.5" fill="#f5d0fe">{shortName(item.name)}</text>
            <title>{item.name}: {item.dynamic}</title>
          </g>
        );
      })}
      <circle cx={cx} cy={cy} r="30" fill="#2a1030" stroke="#fb7185" strokeWidth="1.5" />
      <text x={cx} y={cy + 3.5} textAnchor="middle" fontSize="10.5" fill="#ffffff">{shortName(center)}</text>
    </svg>
  );
}

function TraitBars({ traits }: { traits: PsychTrait[] }) {
  return (
    <div className="ps-traits" data-testid="ps-traits">
      {traits.map((trait) => (
        <div className="ps-trait" key={trait.name}>
          <div className="ps-trait-top">
            <strong>{trait.name}</strong>
            <span>{trait.score}</span>
          </div>
          <div className="ps-bar" role="presentation"><i style={{ width: `${trait.score}%` }} /></div>
          {trait.note && <p>{trait.note}</p>}
        </div>
      ))}
      <p className="ps-caption">Trait scores are interpretative readings of a fictional character, not measurements.</p>
    </div>
  );
}

export default function PsychologyApp({ signedIn }: { signedIn: boolean }) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<AnimeHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [anime, setAnime] = useState<AnimeHit | null>(null);
  const [cast, setCast] = useState<CastMember[]>([]);
  const [castLoading, setCastLoading] = useState(false);
  const [mode, setMode] = useState<PsychMode>("profile");
  const [character, setCharacter] = useState("");
  const [characterB, setCharacterB] = useState("");
  const [scenario, setScenario] = useState("");
  const [level, setLevel] = useState<SpoilerLevel>("episode");
  const [episode, setEpisode] = useState("1");
  const [season, setSeason] = useState("");
  const [chapter, setChapter] = useState("");
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stageTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadHistory = useCallback(async () => {
    if (!signedIn) return;
    setHistoryBusy(true);
    try {
      const res = await fetch("/api/intel/history?app=psychology", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { items: HistoryItem[] };
        setHistory(Array.isArray(data.items) ? data.items : []);
      }
    } catch {
      /* keep current */
    } finally {
      setHistoryBusy(false);
    }
  }, [signedIn]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    return () => {
      if (stageTimer.current) clearTimeout(stageTimer.current);
    };
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      setSearchOpen(false);
      return;
    }
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/intel/anime-search?q=${encodeURIComponent(q)}`, { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as { results: AnimeHit[] };
          setHits(Array.isArray(data.results) ? data.results : []);
          setSearchOpen(true);
        }
      } catch {
        setHits([]);
      } finally {
        setSearching(false);
      }
    }, 320);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [query]);

  function pickAnime(hit: AnimeHit) {
    setAnime(hit);
    setQuery("");
    setHits([]);
    setSearchOpen(false);
    setCast([]);
    setCastLoading(true);
    fetch(`/api/psychology/analyze?animeId=${hit.id}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { characters?: CastMember[] } | null) => {
        if (data && Array.isArray(data.characters)) setCast(data.characters.filter((c) => c && c.name));
      })
      .catch(() => undefined)
      .finally(() => setCastLoading(false));
  }

  function buildPayload() {
    return {
      animeId: anime?.id ?? 0,
      animeTitle: anime?.title ?? "",
      mode,
      character: character.trim(),
      characterB: mode === "comparison" ? characterB.trim() : "",
      scenario: mode === "whatif" ? scenario.trim() : "",
      level,
      currentEpisode: Number(episode) || 0,
      season: season ? Number(season) : null,
      mangaChapter: chapter ? Number(chapter) : null,
    };
  }

  function validate(): string {
    if (!anime) return "Pick an anime first so the spoiler guard knows the story.";
    if (character.trim().length < 2) return "Name the character to analyse.";
    if (mode === "comparison" && characterB.trim().length < 2) return "Comparison mode needs a second character.";
    if (mode === "whatif" && scenario.trim().length < 10) return "Describe the hypothetical scenario first.";
    if (level === "episode" && (Number(episode) || 0) < 1) return "Enter the episode you are on for current-episode spoiler mode.";
    return "";
  }

  async function run() {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setLoading(true);
    setCopied(false);
    setStage("Studying the character…");
    if (stageTimer.current) clearTimeout(stageTimer.current);
    stageTimer.current = setTimeout(() => setStage("Checking canon and the spoiler boundary…"), 3200);
    try {
      const payload = buildPayload();
      const res = await fetch("/api/psychology/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<Result> & { error?: string };
      if (!res.ok) {
        setError(data.error || "The Psychology Lab could not answer. Try again.");
        return;
      }
      setResult({
        mode: data.mode ?? payload.mode,
        result: data.result ?? null,
        fallbackText: data.fallbackText || "",
        redactions: Number(data.redactions) || 0,
        model: data.model || "Miraveil free model",
        builtinModel: Boolean(data.builtinModel),
        grounding: data.grounding ?? { anime: null, allowedThroughEpisode: null, withheldCount: 0, redactedTitles: [] },
        usage: data.usage ?? null,
        savedId: data.savedId || "",
      });
      setActiveHistoryId(data.savedId || null);
      void loadHistory();
    } catch {
      setError("Network error. Check the connection and try again.");
    } finally {
      if (stageTimer.current) clearTimeout(stageTimer.current);
      setLoading(false);
      setStage("");
    }
  }

  function resultToMarkdown(r: Result): string {
    const title = r.grounding.anime?.title || anime?.title || "Anime";
    const lines: string[] = [`# Character Psychology Lab — ${title}`, ""];
    lines.push(`- Mode: ${MODES.find((m) => m.id === r.mode)?.label ?? r.mode}`);
    lines.push(`- Character: ${character}${characterB && r.mode === "comparison" ? ` vs ${characterB}` : ""}`);
    lines.push(`- Model: ${r.model}${r.builtinModel ? " (free model)" : ""}`);
    if (r.grounding.allowedThroughEpisode !== null) {
      lines.push(r.grounding.allowedThroughEpisode > 0 ? `- Spoiler guard: up to episode ${r.grounding.allowedThroughEpisode}` : "- Spoiler guard: no spoilers");
    }
    lines.push("");
    if (r.fallbackText && !r.result) {
      lines.push(r.fallbackText);
      return lines.join("\n");
    }
    const d = r.result;
    if (!d) return lines.join("\n");
    if (d.summary) lines.push(d.summary, "");
    if (d.traits.length) {
      lines.push("## Traits", "");
      for (const t of d.traits) lines.push(`- **${t.name} (${t.score})** — ${t.note}`);
      lines.push("");
    }
    for (const section of LIST_SECTIONS) {
      const values = d[section.key];
      if (Array.isArray(values) && values.length) {
        lines.push(`## ${section.label}`, "");
        for (const value of values) lines.push(`- ${value}`);
        lines.push("");
      }
    }
    if (d.relationships.length) {
      lines.push("## Relationships", "");
      for (const rel of d.relationships) lines.push(`- **${rel.name}** — ${rel.dynamic}`);
      lines.push("");
    }
    if (d.decisions.length) {
      lines.push("## Decisions", "");
      for (const item of d.decisions) lines.push(`- **${item.decision}** — ${item.why}`);
      lines.push("");
    }
    if (d.timeline.length) {
      lines.push("## Evolution", "");
      for (const item of d.timeline) lines.push(`- **${item.stage}** — ${item.change}`);
      lines.push("");
    }
    if (d.comparison.length) {
      lines.push("## Comparison", "", `| Dimension | ${character} | ${characterB} |`, "| --- | --- | --- |");
      for (const row of d.comparison) lines.push(`| ${row.dimension} | ${row.a} | ${row.b} |`);
      lines.push("");
    }
    if (d.shared.length) lines.push("## Shared", "", ...d.shared.map((v) => `- ${v}`), "");
    if (d.differences.length) lines.push("## Differences", "", ...d.differences.map((v) => `- ${v}`), "");
    if (d.scenario) {
      lines.push("## Hypothetical scenario (not canon)", "", d.scenario.premise, "");
      if (d.scenario.likely.length) lines.push("**Likely developments**", "", ...d.scenario.likely.map((v) => `- ${v}`), "");
      if (d.scenario.tensions.length) lines.push("**Tensions**", "", ...d.scenario.tensions.map((v) => `- ${v}`), "");
      if (d.scenario.outcome) lines.push(d.scenario.outcome, "");
    }
    if (d.interpretation) lines.push("---", "", `_${d.interpretation}_`, "");
    return lines.join("\n");
  }

  async function copyAnswer() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(resultToMarkdown(result));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Copy failed. Your browser blocked clipboard access.");
    }
  }

  function exportAnswer() {
    if (!result) return;
    const title = result.grounding.anime?.title || anime?.title || "anime";
    const blob = new Blob([resultToMarkdown(result)], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `miraveil-psychology-${title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function openHistory(item: HistoryItem) {
    const p = item.payload || {};
    setActiveHistoryId(item.id);
    if (p.animeId) {
      setAnime({ id: p.animeId, title: p.animeTitle || "Anime", titleEnglish: null, cover: null, format: null, year: null, episodes: null, genres: [] });
    }
    if (p.mode) setMode(p.mode);
    setCharacter(p.character || "");
    setCharacterB(p.characterB || "");
    setScenario(p.scenario || "");
    if (p.progress) {
      setLevel(p.progress.level);
      setEpisode(String(p.progress.currentEpisode || 1));
      setSeason(p.progress.season ? String(p.progress.season) : "");
      setChapter(p.progress.mangaChapter ? String(p.progress.mangaChapter) : "");
    }
    setResult({
      mode: p.mode || "profile",
      result: p.result ?? null,
      fallbackText: p.fallbackText || "",
      redactions: p.redactions || 0,
      model: p.builtinModel ? "Miraveil free model" : "Connected model",
      builtinModel: Boolean(p.builtinModel),
      grounding: {
        anime: p.animeId ? { id: p.animeId, title: p.animeTitle || "Anime", episodes: null } : null,
        allowedThroughEpisode: p.progress?.level === "episode" ? p.progress.currentEpisode : null,
        withheldCount: 0,
        redactedTitles: [],
      },
      usage: null,
      savedId: item.id,
    });
    setError("");
  }

  async function removeHistory(id: string) {
    try {
      const res = await fetch(`/api/intel/history?app=psychology&id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (res.ok) {
        setHistory((items) => items.filter((item) => item.id !== id));
        if (activeHistoryId === id) setActiveHistoryId(null);
      }
    } catch {
      /* ignore */
    }
  }

  if (!signedIn) {
    return (
      <div className="ps-root">
        <style>{PSYCH_CSS}</style>
        <section className="ps-panel ps-gate text-center">
          <BrainCircuit className="mx-auto text-[#fb7185]" size={26} />
          <h1 className="display mt-3 text-2xl">Character Psychology Lab</h1>
          <p className="mt-2 text-sm text-[#b3a9c9]">Sign in to analyse characters with spoiler protection and saved history.</p>
          <Link href="/login?next=/psychology" className="btn btn-primary mt-5">Sign in</Link>
        </section>
      </div>
    );
  }

  const data = result?.result ?? null;
  const activeMode = MODES.find((m) => m.id === (result?.mode ?? mode)) ?? MODES[0];

  return (
    <div className="ps-root">
      <style>{PSYCH_CSS}</style>
      <header className="ps-hero">
        <div>
          <p className="ps-eyebrow"><FlaskConical size={12} /> Intelligence / Character lab</p>
          <h1 className="ps-title">Inside <span>every mind.</span></h1>
          <p className="ps-sub">
            Open up a character: traits, motives, fears, relationships, decisions, growth — or put two characters side by side.
            Every reading is an interpretation of fiction, never a diagnosis.
          </p>
        </div>
        <div className="ps-disclaimer-chip"><Info size={12} /> Fictional-character interpretation, not clinical diagnosis</div>
      </header>

      <div className="ps-grid">
        <section className="ps-panel" aria-label="Character brief">
          <div>
            <p className="ps-label"><Search size={12} /> Anime</p>
            {anime ? (
              <div className="ps-chosen">
                {anime.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={anime.cover} alt="" />
                ) : (
                  <span className="ps-chosen-ph" />
                )}
                <div>
                  <strong>{anime.titleEnglish || anime.title}</strong>
                  <span>{[anime.year, anime.format?.replaceAll("_", " "), anime.episodes ? `${anime.episodes} eps` : null].filter(Boolean).join(" · ")}</span>
                </div>
                <button type="button" className="ps-link" onClick={() => { setAnime(null); setCast([]); }} data-testid="ps-change-anime">Change</button>
              </div>
            ) : (
              <div className="ps-search-wrap">
                <div className="ps-search">
                  <Search size={13} />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search an anime…"
                    data-testid="ps-anime-search"
                    aria-label="Search an anime"
                  />
                  {searching && <Loader2 size={13} className="ps-spin" />}
                </div>
                {searchOpen && hits.length > 0 && (
                  <ul className="ps-hits" role="listbox" data-testid="ps-anime-hits">
                    {hits.map((hit) => (
                      <li key={hit.id}>
                        <button type="button" onClick={() => pickAnime(hit)} data-testid="ps-anime-hit">
                          {hit.cover ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={hit.cover} alt="" />
                          ) : (
                            <span className="ps-hit-ph" />
                          )}
                          <span>
                            <strong>{hit.titleEnglish || hit.title}</strong>
                            <em>{[hit.year, hit.format?.replaceAll("_", " "), hit.episodes ? `${hit.episodes} eps` : null].filter(Boolean).join(" · ")}</em>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div>
            <p className="ps-label"><BrainCircuit size={12} /> Analysis mode</p>
            <div className="ps-modes">
              {MODES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`ps-mode ${mode === item.id ? "on" : ""}`}
                  onClick={() => setMode(item.id)}
                  aria-pressed={mode === item.id}
                  data-testid={`ps-mode-${item.id}`}
                  title={item.hint}
                >
                  <strong>{item.label}</strong>
                  <span>{item.hint}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="ps-label"><Users size={12} /> {mode === "comparison" ? "Two characters" : "Character"}</p>
            <div className="ps-row">
              <label className="ps-field ps-grow">
                <span>{mode === "comparison" ? "Character A" : "Name"}</span>
                <input
                  value={character}
                  onChange={(event) => setCharacter(event.target.value)}
                  maxLength={80}
                  placeholder="e.g. Levi Ackerman"
                  data-testid="ps-character"
                />
              </label>
              {mode === "comparison" && (
                <label className="ps-field ps-grow">
                  <span>Character B</span>
                  <input
                    value={characterB}
                    onChange={(event) => setCharacterB(event.target.value)}
                    maxLength={80}
                    placeholder="e.g. Erwin Smith"
                    data-testid="ps-character-b"
                  />
                </label>
              )}
            </div>
            {castLoading && <p className="ps-caption"><Loader2 size={11} className="ps-spin" /> Loading cast from AniList…</p>}
            {!castLoading && cast.length > 0 && mode !== "comparison" && (
              <div className="ps-cast" data-testid="ps-cast">
                <span className="ps-cast-label">Cast · click to pick</span>
                {cast.slice(0, 12).map((member) => (
                  <button key={member.name} type="button" className="ps-chip" onClick={() => setCharacter(member.name)} data-testid="ps-cast-chip">
                    {member.name}
                  </button>
                ))}
              </div>
            )}
            {!castLoading && cast.length > 0 && mode === "comparison" && (
              <div className="ps-cast-wrap">
                <div className="ps-cast" data-testid="ps-cast-a">
                  <span className="ps-cast-label">Cast · for A</span>
                  {cast.slice(0, 10).map((member) => (
                    <button key={`a-${member.name}`} type="button" className="ps-chip" onClick={() => setCharacter(member.name)} data-testid="ps-cast-chip-a">
                      {member.name}
                    </button>
                  ))}
                </div>
                <div className="ps-cast" data-testid="ps-cast-b">
                  <span className="ps-cast-label">Cast · for B</span>
                  {cast.slice(0, 10).map((member) => (
                    <button key={`b-${member.name}`} type="button" className="ps-chip" onClick={() => setCharacterB(member.name)} data-testid="ps-cast-chip-b">
                      {member.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {mode === "whatif" && (
            <div>
              <p className="ps-label"><FlaskConical size={12} /> Hypothetical scenario <em className="ps-tag">not canon</em></p>
              <textarea
                className="ps-textarea"
                rows={3}
                maxLength={600}
                value={scenario}
                onChange={(event) => setScenario(event.target.value)}
                placeholder="Example: What if this character had to lead the enemy squad for one mission?"
                data-testid="ps-scenario"
              />
            </div>
          )}

          <div>
            <p className="ps-label"><ShieldCheck size={12} /> Spoiler guard</p>
            <div className="ps-levels" role="group" aria-label="Spoiler setting">
              {LEVELS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`ps-level ${level === item.id ? "on" : ""}`}
                  onClick={() => setLevel(item.id)}
                  aria-pressed={level === item.id}
                  data-testid={`ps-level-${item.id}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {level === "episode" && (
              <div className="ps-row">
                <label className="ps-field">
                  <span>Episode finished</span>
                  <input type="number" min={1} max={5000} value={episode} onChange={(event) => setEpisode(event.target.value)} data-testid="ps-episode" />
                </label>
                <label className="ps-field">
                  <span>Season</span>
                  <input type="number" min={1} max={100} value={season} onChange={(event) => setSeason(event.target.value)} placeholder="—" />
                </label>
                <label className="ps-field">
                  <span>Manga ch.</span>
                  <input type="number" min={0} max={20000} value={chapter} onChange={(event) => setChapter(event.target.value)} placeholder="—" />
                </label>
              </div>
            )}
          </div>

          {error && (
            <div className="ps-error" role="alert" data-testid="ps-error">
              <AlertCircle size={14} /> {error}
            </div>
          )}

          <button type="button" className="ps-run" onClick={() => void run()} disabled={loading} data-testid="ps-run">
            {loading ? <Loader2 size={15} className="ps-spin" /> : <BrainCircuit size={15} />}
            {loading ? "Analysing…" : "Open the character file"}
          </button>
          <p className="ps-note">Every run is saved to your history and can be exported as Markdown. Canon events stay separate from hypothetical scenarios.</p>
        </section>

        <section aria-label="Character analysis">
          {loading && (
            <div className="ps-result ps-working" data-testid="ps-working">
              <Loader2 size={16} className="ps-spin" />
              <span>{stage || "Working…"}</span>
            </div>
          )}
          {!loading && !result && (
            <div className="ps-result ps-empty">
              <div className="ps-orbit" aria-hidden><i /><i /><i /></div>
              <h2>No character file open yet.</h2>
              <p>
                Pick the anime, choose a mode and name the character — or click a cast member from AniList. The lab returns a
                structured profile with trait bars, a relationship map, a growth timeline or a side-by-side comparison.
              </p>
              <ul>
                <li><strong>Personality lab</strong> — traits, motives, fears, conflicts, key decisions, growth</li>
                <li><strong>Relationships</strong> — a constellation of the people who shape them</li>
                <li><strong>Evolution</strong> — a visual timeline of how they change</li>
                <li><strong>Compare</strong> — two characters across seven dimensions</li>
                <li><strong>What-if</strong> — a clearly labelled hypothetical, kept apart from canon</li>
              </ul>
            </div>
          )}
          {!loading && result && (
            <article className="ps-result" data-testid="ps-answer">
              <div className="ps-result-head">
                <div className="ps-badges">
                  <span className="ps-badge rose">{result.grounding.anime?.title || anime?.title || "Anime"}</span>
                  <span className="ps-badge fuchsia">{activeMode.label}</span>
                  <span className="ps-badge">{character}{result.mode === "comparison" && characterB ? ` vs ${characterB}` : ""}</span>
                  <span className="ps-badge">{result.model}{result.builtinModel ? " · free" : ""}</span>
                  {result.grounding.allowedThroughEpisode !== null && (
                    <span className="ps-badge fuchsia">
                      {result.grounding.allowedThroughEpisode > 0 ? `Guarded to EP ${result.grounding.allowedThroughEpisode}` : "No spoilers"}
                    </span>
                  )}
                  {result.redactions > 0 && (
                    <span className="ps-badge amber" data-testid="ps-redactions">{result.redactions} later detail{result.redactions === 1 ? "" : "s"} hidden</span>
                  )}
                  {result.usage && (
                    <span className="ps-badge" data-testid="ps-usage">{result.usage.remaining} / {result.usage.limit} runs left today</span>
                  )}
                </div>
                <div className="ps-actions">
                  <button type="button" onClick={() => void copyAnswer()} data-testid="ps-copy">{copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy"}</button>
                  <button type="button" onClick={exportAnswer} data-testid="ps-export"><Download size={13} /> Export .md</button>
                  <button type="button" onClick={() => void run()} disabled={loading} data-testid="ps-regenerate"><RefreshCw size={13} /> Again</button>
                </div>
              </div>

              {data && data.summary && <p className="ps-summary" data-testid="ps-summary">{data.summary}</p>}

              {data && data.traits.length > 0 && (
                <section className="ps-section">
                  <h3>{result.mode === "evolution" ? "Traits by the end" : result.mode === "comparison" || result.mode === "relationships" ? "Key traits" : "Personality profile"} <span>interpretative</span></h3>
                  <TraitBars traits={data.traits} />
                </section>
              )}

              {data && data.relationships.length > 0 && (
                <section className="ps-section" data-testid="ps-relationships">
                  <h3>Relationship map</h3>
                  <div className="ps-rel-grid">
                    <Constellation center={character || "Character"} links={data.relationships} />
                    <ul className="ps-rel-list">
                      {data.relationships.map((rel) => (
                        <li key={rel.name}>
                          <strong>{rel.name}</strong>
                          <span>{rel.dynamic}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>
              )}

              {data && LIST_SECTIONS.some((section) => (data[section.key] as string[]).length > 0) && (
                <div className="ps-cards">
                  {LIST_SECTIONS.map((section) => {
                    const values = data[section.key] as string[];
                    if (!values.length) return null;
                    return (
                      <section className="ps-card" key={section.key} data-testid={`ps-list-${section.key}`}>
                        <h4>{section.label}</h4>
                        <ul>
                          {values.map((value, i) => (
                            <li key={i}>{value}</li>
                          ))}
                        </ul>
                      </section>
                    );
                  })}
                </div>
              )}

              {data && data.decisions.length > 0 && (
                <section className="ps-section" data-testid="ps-decisions">
                  <h3>Decision analyser</h3>
                  <div className="ps-decisions">
                    {data.decisions.map((item, i) => (
                      <div className="ps-decision" key={i}>
                        <strong>{item.decision}</strong>
                        <p>{item.why}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {data && data.timeline.length > 0 && (
                <section className="ps-section" data-testid="ps-timeline">
                  <h3>Character evolution</h3>
                  <ol className="ps-timeline">
                    {data.timeline.map((item, i) => (
                      <li key={i}>
                        <span className="ps-tl-dot" />
                        <strong>{item.stage}</strong>
                        <p>{item.change}</p>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {data && data.comparison.length > 0 && (
                <section className="ps-section" data-testid="ps-comparison">
                  <h3>Side by side</h3>
                  <div className="ps-table-wrap">
                    <table className="ps-table">
                      <thead>
                        <tr><th>Dimension</th><th>{character || "A"}</th><th>{characterB || "B"}</th></tr>
                      </thead>
                      <tbody>
                        {data.comparison.map((row, i) => (
                          <tr key={i}><td>{row.dimension}</td><td>{row.a}</td><td>{row.b}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {data && (data.shared.length > 0 || data.differences.length > 0) && (
                <div className="ps-cards">
                  {data.shared.length > 0 && (
                    <section className="ps-card">
                      <h4>Shared</h4>
                      <ul>{data.shared.map((value, i) => <li key={i}>{value}</li>)}</ul>
                    </section>
                  )}
                  {data.differences.length > 0 && (
                    <section className="ps-card">
                      <h4>Core differences</h4>
                      <ul>{data.differences.map((value, i) => <li key={i}>{value}</li>)}</ul>
                    </section>
                  )}
                </div>
              )}

              {data && data.scenario && (
                <section className="ps-section ps-scenario" data-testid="ps-scenario-card">
                  <h3>Hypothetical scenario <span className="ps-tag warn">NOT CANON</span></h3>
                  {data.scenario.premise && <p className="ps-premise">{data.scenario.premise}</p>}
                  {data.scenario.likely.length > 0 && (
                    <div><h4>Likely developments</h4><ul>{data.scenario.likely.map((value, i) => <li key={i}>{value}</li>)}</ul></div>
                  )}
                  {data.scenario.tensions.length > 0 && (
                    <div><h4>Tensions</h4><ul>{data.scenario.tensions.map((value, i) => <li key={i}>{value}</li>)}</ul></div>
                  )}
                  {data.scenario.outcome && <p className="ps-outcome">{data.scenario.outcome}</p>}
                </section>
              )}

              {data && data.interpretation && (
                <p className="ps-interpretation" data-testid="ps-interpretation"><Info size={13} /> {data.interpretation}</p>
              )}

              {result.fallbackText && !data && (
                <div className="ps-fallback" data-testid="ps-fallback">
                  <p className="ps-caption">The model answered in plain text instead of the structured format. Showing its answer:</p>
                  <div className="ps-md"><MarkdownLite text={result.fallbackText} /></div>
                </div>
              )}
            </article>
          )}
        </section>

        <aside className="ps-history" aria-label="Saved character analyses">
          <div className="ps-history-head">
            <p><History size={12} /> Character files</p>
            <button type="button" onClick={() => void loadHistory()} disabled={historyBusy} title="Refresh saved analyses">
              <RefreshCw size={12} className={historyBusy ? "ps-spin" : ""} />
            </button>
          </div>
          {history.length === 0 && <p className="ps-history-empty">Saved analyses appear here. Open one to bring the character file back.</p>}
          <ul>
            {history.map((item) => (
              <li key={item.id} className={activeHistoryId === item.id ? "active" : ""}>
                <button type="button" onClick={() => openHistory(item)} data-testid="ps-history-item">
                  <span className="ps-h-title">{item.payload?.character || item.title}{item.payload?.characterB ? ` vs ${item.payload.characterB}` : ""}</span>
                  <span className="ps-h-sub">{item.payload?.animeTitle || item.title}</span>
                  <span className="ps-h-meta">{item.subtitle}{item.subtitle ? " · " : ""}{dayLabel(item.updatedAt)}</span>
                </button>
                <button type="button" className="ps-h-del" onClick={() => void removeHistory(item.id)} aria-label="Delete saved analysis" data-testid="ps-history-delete">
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

const PSYCH_CSS = `
.ps-root { color:#f1e9f7; }
.ps-hero { display:flex; flex-wrap:wrap; gap:18px; justify-content:space-between; align-items:flex-end; padding:8px 4px 20px; }
.ps-eyebrow { display:inline-flex; align-items:center; gap:7px; font-size:.62rem; letter-spacing:.2em; text-transform:uppercase; color:#fb7185; margin:0 0 10px; }
.ps-title { font-family:var(--font-display, Sora, sans-serif); font-size:clamp(1.6rem,2.8vw,2.4rem); line-height:1.05; letter-spacing:-.03em; margin:0; color:#faf5ff; }
.ps-title span { background:linear-gradient(100deg,#fb7185,#e879f9,#a78bfa); -webkit-background-clip:text; background-clip:text; color:transparent; }
.ps-sub { margin:10px 0 0; max-width:700px; font-size:.8rem; line-height:1.6; color:#b3a9c9; }
.ps-disclaimer-chip { display:inline-flex; align-items:center; gap:7px; font-size:.66rem; color:#f5d0fe; padding:9px 13px; border:1px solid rgba(232,121,249,.28); border-radius:12px; background:rgba(30,12,40,.6); }
.ps-grid { display:grid; grid-template-columns:360px minmax(0,1fr) 250px; gap:16px; align-items:start; }
@media (max-width:1240px) { .ps-grid { grid-template-columns:330px minmax(0,1fr); } .ps-history { grid-column:1 / -1; } }
@media (max-width:840px) { .ps-grid { grid-template-columns:1fr; } }
.ps-panel, .ps-result, .ps-history { background:linear-gradient(180deg, rgba(30,14,32,.78), rgba(10,8,18,.93)); border:1px solid rgba(232,121,249,.18); border-radius:18px; box-shadow:0 22px 50px -34px rgba(0,0,0,.9); }
.ps-panel { padding:16px; display:flex; flex-direction:column; gap:16px; }
.ps-gate { max-width:520px; margin:40px auto; }
.ps-result { padding:18px; min-height:480px; display:flex; flex-direction:column; gap:14px; }
.ps-label { display:flex; align-items:center; gap:6px; font-size:.62rem; letter-spacing:.16em; text-transform:uppercase; color:#e9b8f5; margin:0 0 8px; }
.ps-search { display:flex; align-items:center; gap:8px; border:1px solid rgba(255,255,255,.12); background:rgba(8,4,14,.7); border-radius:10px; padding:9px 11px; color:#a99bbd; }
.ps-search input { flex:1; min-width:0; background:none; border:0; outline:none; color:#f7f0fc; font-size:.78rem; }
.ps-search-wrap { position:relative; }
.ps-hits { list-style:none; margin:6px 0 0; padding:5px; position:absolute; z-index:20; inset-inline:0; max-height:290px; overflow:auto; background:#120a1a; border:1px solid rgba(232,121,249,.3); border-radius:12px; box-shadow:0 24px 50px -18px rgba(0,0,0,.9); }
.ps-hits button { width:100%; display:flex; gap:9px; align-items:center; text-align:left; background:none; border:0; color:inherit; padding:6px; border-radius:8px; cursor:pointer; }
.ps-hits button:hover { background:rgba(232,121,249,.1); }
.ps-hits img, .ps-hit-ph { width:34px; height:46px; border-radius:5px; object-fit:cover; background:#201528; flex:0 0 auto; }
.ps-hits strong { display:block; font-size:.74rem; color:#f7f0fc; }
.ps-hits em { display:block; font-style:normal; font-size:.6rem; color:#a99bbd; margin-top:2px; }
.ps-chosen { display:flex; align-items:center; gap:10px; padding:8px; border-radius:12px; border:1px solid rgba(232,121,249,.3); background:rgba(232,121,249,.07); }
.ps-chosen img, .ps-chosen-ph { width:38px; height:52px; border-radius:6px; object-fit:cover; background:#201528; flex:0 0 auto; }
.ps-chosen div { flex:1; min-width:0; }
.ps-chosen strong { display:block; font-size:.78rem; color:#fff; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.ps-chosen span { display:block; font-size:.62rem; color:#c3b4d6; margin-top:2px; }
.ps-link { display:inline-flex; align-items:center; gap:4px; background:none; border:0; color:#e879f9; font-size:.66rem; cursor:pointer; text-decoration:underline; text-underline-offset:2px; }
.ps-modes { display:grid; grid-template-columns:1fr 1fr; gap:6px; }
.ps-mode { text-align:left; padding:8px 9px; border-radius:10px; border:1px solid rgba(255,255,255,.09); background:rgba(255,255,255,.03); cursor:pointer; color:#e0d6ea; }
.ps-mode strong { display:block; font-size:.68rem; font-weight:600; }
.ps-mode span { display:block; font-size:.57rem; color:#9c8fb3; margin-top:2px; line-height:1.35; }
.ps-mode.on { border-color:#fb7185; background:linear-gradient(140deg, rgba(251,113,133,.16), rgba(232,121,249,.1)); }
.ps-mode.on strong { color:#fff; }
.ps-row { display:flex; gap:8px; margin-top:6px; }
.ps-grow { flex:1; min-width:0; }
.ps-field { display:flex; flex-direction:column; gap:5px; font-size:.6rem; letter-spacing:.08em; text-transform:uppercase; color:#a99bbd; flex:1; }
.ps-field input, .ps-textarea { background:rgba(8,4,14,.7); border:1px solid rgba(255,255,255,.12); border-radius:9px; padding:8px 10px; font-size:.76rem; color:#f7f0fc; outline:none; width:100%; }
.ps-field input:focus, .ps-textarea:focus { border-color:#e879f9; }
.ps-textarea { resize:vertical; line-height:1.5; text-transform:none; }
.ps-cast-wrap { display:flex; flex-direction:column; gap:8px; margin-top:8px; }
.ps-cast { display:flex; flex-wrap:wrap; gap:5px; margin-top:8px; align-items:center; }
.ps-cast-label { font-size:.58rem; color:#9c8fb3; margin-right:2px; }
.ps-chip { font-size:.62rem; padding:4px 8px; border-radius:999px; border:1px solid rgba(232,121,249,.25); background:rgba(232,121,249,.07); color:#f0d9fb; cursor:pointer; }
.ps-chip:hover { background:rgba(232,121,249,.2); color:#fff; }
.ps-levels { display:grid; grid-template-columns:1fr 1fr; gap:6px; }
.ps-level { font-size:.68rem; padding:8px; border-radius:9px; border:1px solid rgba(255,255,255,.1); background:rgba(255,255,255,.03); color:#d3c6e2; cursor:pointer; text-align:left; }
.ps-level.on { border-color:#e879f9; background:rgba(232,121,249,.15); color:#fff; }
.ps-tag { font-style:normal; font-size:.55rem; padding:2px 6px; border-radius:999px; border:1px solid rgba(251,191,36,.4); color:#fde68a; margin-left:6px; letter-spacing:.06em; }
.ps-error { display:flex; align-items:center; gap:7px; font-size:.72rem; color:#fecdd3; background:rgba(244,63,94,.12); border:1px solid rgba(244,63,94,.3); border-radius:10px; padding:9px 11px; }
.ps-run { display:inline-flex; align-items:center; justify-content:center; gap:8px; border:0; cursor:pointer; font-size:.8rem; font-weight:700; color:#fff; padding:12px 16px; border-radius:12px; background:linear-gradient(100deg,#fb7185,#c026d3 55%,#8b5cf6); box-shadow:0 16px 34px -18px rgba(232,121,249,.85); }
.ps-run:disabled { opacity:.55; cursor:not-allowed; }
.ps-note { margin:0; font-size:.62rem; line-height:1.55; color:#9286a8; }
.ps-empty { align-items:center; justify-content:center; text-align:center; color:#b3a9c9; }
.ps-empty h2 { font-family:var(--font-display, Sora, sans-serif); font-size:1.15rem; color:#f7f0fc; margin:0; }
.ps-empty p { max-width:540px; font-size:.76rem; line-height:1.6; margin:0; }
.ps-empty ul { text-align:left; list-style:none; padding:0; margin:4px 0 0; display:grid; gap:5px; font-size:.7rem; }
.ps-empty li strong { color:#f0abfc; }
.ps-orbit { position:relative; width:88px; height:88px; }
.ps-orbit i { position:absolute; border-radius:50%; border:1px solid rgba(232,121,249,.4); inset:0; }
.ps-orbit i:nth-child(2) { inset:16px; border-color:rgba(251,113,133,.55); }
.ps-orbit i:nth-child(3) { inset:33px; background:radial-gradient(circle at 35% 30%, #fb7185, #7e22ce); border:0; }
.ps-result-head { display:flex; flex-direction:column; gap:10px; }
.ps-badges { display:flex; flex-wrap:wrap; gap:6px; }
.ps-badge { display:inline-flex; align-items:center; font-size:.6rem; padding:4px 9px; border-radius:999px; border:1px solid rgba(255,255,255,.14); background:rgba(255,255,255,.04); color:#d3c6e2; }
.ps-badge.rose { border-color:rgba(251,113,133,.4); background:rgba(251,113,133,.12); color:#fecdd3; }
.ps-badge.fuchsia { border-color:rgba(232,121,249,.4); background:rgba(232,121,249,.12); color:#f5d0fe; }
.ps-badge.amber { border-color:rgba(251,191,36,.4); background:rgba(251,191,36,.12); color:#fde68a; }
.ps-actions { display:flex; flex-wrap:wrap; gap:7px; }
.ps-actions button { display:inline-flex; align-items:center; gap:5px; font-size:.66rem; padding:7px 11px; border-radius:9px; border:1px solid rgba(255,255,255,.12); background:rgba(255,255,255,.04); color:#f1e9f7; cursor:pointer; }
.ps-actions button:hover { border-color:rgba(232,121,249,.55); }
.ps-summary { margin:0; font-size:.86rem; line-height:1.65; color:#f1e3fa; padding:12px 14px; border-left:3px solid #fb7185; background:rgba(251,113,133,.07); border-radius:0 12px 12px 0; }
.ps-section { display:flex; flex-direction:column; gap:10px; }
.ps-section h3 { display:flex; align-items:center; gap:8px; flex-wrap:wrap; font-family:var(--font-display, Sora, sans-serif); font-size:.9rem; margin:0; color:#fdf2ff; }
.ps-section h3 > span:not(.ps-tag) { font-family:inherit; font-size:.55rem; letter-spacing:.14em; text-transform:uppercase; color:#d8b4fe; border:1px solid rgba(216,180,254,.35); border-radius:999px; padding:2px 7px; }
.ps-traits { display:grid; grid-template-columns:1fr 1fr; gap:10px 16px; }
@media (max-width:640px) { .ps-traits { grid-template-columns:1fr; } }
.ps-trait-top { display:flex; justify-content:space-between; align-items:baseline; font-size:.74rem; margin-bottom:4px; }
.ps-trait-top strong { color:#f7ecff; font-weight:600; }
.ps-trait-top span { font-size:.66rem; color:#f0abfc; font-variant-numeric:tabular-nums; }
.ps-bar { height:6px; border-radius:999px; background:rgba(255,255,255,.08); overflow:hidden; }
.ps-bar i { display:block; height:100%; border-radius:999px; background:linear-gradient(90deg,#fb7185,#e879f9,#a78bfa); }
.ps-trait p { margin:5px 0 0; font-size:.66rem; line-height:1.5; color:#a99bbd; }
.ps-caption { display:flex; align-items:center; gap:6px; margin:0; font-size:.62rem; color:#9286a8; line-height:1.5; }
.ps-rel-grid { display:grid; grid-template-columns:minmax(0,360px) minmax(0,1fr); gap:12px; align-items:center; }
@media (max-width:760px) { .ps-rel-grid { grid-template-columns:1fr; } }
.ps-graph { width:100%; max-width:360px; height:auto; border-radius:14px; background:radial-gradient(circle at 50% 45%, rgba(126,34,206,.22), rgba(8,5,14,.6)); border:1px solid rgba(232,121,249,.18); }
.ps-rel-list { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:7px; }
.ps-rel-list li { font-size:.7rem; line-height:1.5; padding:7px 9px; border-radius:9px; background:rgba(255,255,255,.03); border:1px solid rgba(255,255,255,.06); }
.ps-rel-list strong { display:block; color:#f5d0fe; font-size:.72rem; }
.ps-rel-list span { color:#b9aacd; }
.ps-cards { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
@media (max-width:640px) { .ps-cards { grid-template-columns:1fr; } }
.ps-card { padding:11px 13px; border-radius:12px; border:1px solid rgba(255,255,255,.07); background:rgba(255,255,255,.025); }
.ps-card h4 { margin:0 0 6px; font-size:.62rem; letter-spacing:.14em; text-transform:uppercase; color:#f0abfc; }
.ps-card ul, .ps-scenario ul { margin:0; padding-left:16px; display:flex; flex-direction:column; gap:4px; font-size:.72rem; line-height:1.55; color:#dcd0e9; }
.ps-decisions { display:flex; flex-direction:column; gap:8px; }
.ps-decision { padding:10px 12px; border-radius:12px; border:1px solid rgba(255,255,255,.07); background:rgba(255,255,255,.025); }
.ps-decision strong { display:block; font-size:.76rem; color:#fdf2ff; }
.ps-decision p { margin:4px 0 0; font-size:.72rem; line-height:1.55; color:#bcadd0; }
.ps-timeline { list-style:none; margin:0; padding:0 0 0 18px; position:relative; display:flex; flex-direction:column; gap:12px; }
.ps-timeline::before { content:""; position:absolute; left:4px; top:6px; bottom:6px; width:1px; background:linear-gradient(180deg,#fb7185,#e879f9,#8b5cf6); opacity:.6; }
.ps-timeline li { position:relative; }
.ps-tl-dot { position:absolute; left:-18px; top:4px; width:9px; height:9px; border-radius:50%; background:#1a0d20; border:2px solid #fb7185; box-shadow:0 0 0 3px rgba(251,113,133,.15); }
.ps-timeline strong { display:block; font-size:.76rem; color:#fdf2ff; }
.ps-timeline p { margin:3px 0 0; font-size:.72rem; line-height:1.55; color:#bcadd0; }
.ps-table-wrap { overflow-x:auto; border-radius:12px; border:1px solid rgba(255,255,255,.08); }
.ps-table { width:100%; border-collapse:collapse; font-size:.7rem; table-layout:fixed; }
.ps-table th { text-align:left; padding:9px 10px; background:rgba(232,121,249,.1); color:#f5d0fe; font-size:.64rem; letter-spacing:.08em; text-transform:uppercase; overflow-wrap:anywhere; }
.ps-table td { padding:9px 10px; border-top:1px solid rgba(255,255,255,.06); color:#d5c8e2; line-height:1.5; vertical-align:top; overflow-wrap:anywhere; }
.ps-table th:first-child, .ps-table td:first-child { width:26%; }
.ps-table td:first-child { color:#fdf2ff; font-weight:600; }
.ps-scenario { padding:13px; border-radius:14px; border:1px solid rgba(251,191,36,.3); background:linear-gradient(160deg, rgba(251,191,36,.08), rgba(251,113,133,.05)); }
.ps-scenario h4 { margin:8px 0 4px; font-size:.62rem; letter-spacing:.14em; text-transform:uppercase; color:#fde68a; }
.ps-premise { margin:0; font-size:.78rem; line-height:1.6; color:#fdf6e3; font-weight:500; }
.ps-outcome { margin:0; font-size:.76rem; line-height:1.6; color:#e9dcf2; padding-top:8px; border-top:1px dashed rgba(255,255,255,.14); }
.ps-tag.warn { border-color:rgba(251,191,36,.5); background:rgba(251,191,36,.1); }
.ps-interpretation { display:flex; gap:7px; align-items:flex-start; margin:0; font-size:.65rem; line-height:1.55; color:#b9aacd; padding:10px 12px; border-radius:10px; background:rgba(255,255,255,.03); border:1px solid rgba(255,255,255,.07); }
.ps-fallback { display:flex; flex-direction:column; gap:8px; }
.ps-md { font-size:.8rem; line-height:1.65; color:#dcd0e9; }
.ps-md h2 { font-family:var(--font-display, Sora, sans-serif); font-size:.98rem; margin:1rem 0 .35rem; color:#fdf2ff; }
.ps-working { align-items:center; justify-content:center; gap:9px; color:#f5d0fe; font-size:.8rem; }
.ps-spin { animation:psSpin 0.9s linear infinite; }
@keyframes psSpin { to { transform:rotate(360deg); } }
.ps-history { padding:14px; display:flex; flex-direction:column; gap:10px; }
.ps-history-head { display:flex; align-items:center; justify-content:space-between; font-size:.68rem; letter-spacing:.06em; color:#f5d0fe; }
.ps-history-head p { display:flex; align-items:center; gap:6px; margin:0; }
.ps-history-head button { background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.1); border-radius:7px; color:#d3c6e2; padding:4px 6px; cursor:pointer; }
.ps-history-empty { margin:0; font-size:.7rem; line-height:1.55; color:#9286a8; }
.ps-history ul { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:6px; max-height:620px; overflow:auto; }
.ps-history li { position:relative; display:flex; gap:4px; align-items:stretch; border-radius:10px; border:1px solid rgba(255,255,255,.07); background:rgba(255,255,255,.025); }
.ps-history li.active { border-color:#e879f9; background:rgba(232,121,249,.1); }
.ps-history li > button:first-child { flex:1; min-width:0; text-align:left; background:none; border:0; color:inherit; padding:8px 9px; cursor:pointer; display:flex; flex-direction:column; gap:2px; }
.ps-h-title { font-size:.72rem; font-weight:600; color:#f7f0fc; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.ps-h-sub { font-size:.6rem; color:#b3a3c6; overflow:hidden; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; }
.ps-h-meta { font-size:.58rem; color:#857898; margin-top:2px; }
.ps-h-del { background:none; border:0; color:#857898; cursor:pointer; padding:0 8px; border-radius:0 10px 10px 0; }
.ps-h-del:hover { color:#fca5a5; background:rgba(248,113,113,.1); }
`;
