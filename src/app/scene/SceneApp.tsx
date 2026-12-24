"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Camera,
  Check,
  Clapperboard,
  Copy,
  Download,
  History,
  ImagePlus,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import MarkdownLite from "@/components/MarkdownLite";

type SpoilerLevel = "none" | "episode" | "full" | "manga";
type FocusId = "all" | "what" | "character" | "dialogue" | "symbolism" | "combat" | "continuity";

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
    focus?: FocusId;
    progress?: { level: SpoilerLevel; currentEpisode: number; season: number | null; mangaChapter: number | null };
    timestamp?: string;
    description?: string;
    dialogue?: string;
    imageNotes?: string;
    analysis?: string;
    redactions?: number;
    builtinModel?: boolean;
  };
};

const FOCUS: { id: FocusId; label: string; hint: string }[] = [
  { id: "all", label: "Full breakdown", hint: "Every angle in one reading" },
  { id: "what", label: "What is happening", hint: "Action, stakes, story position" },
  { id: "character", label: "Character motive", hint: "Why they acted that way" },
  { id: "dialogue", label: "Dialogue & subtext", hint: "What the words really mean" },
  { id: "symbolism", label: "Visual symbolism", hint: "Framing, colour, motifs, music" },
  { id: "combat", label: "Fight & abilities", hint: "Techniques, rules, power limits" },
  { id: "continuity", label: "Continuity & callbacks", hint: "Earlier events it depends on" },
];

const LEVELS: { id: SpoilerLevel; label: string; note: string }[] = [
  { id: "none", label: "No spoilers", note: "Basic premise only" },
  { id: "episode", label: "Up to my episode", note: "Nothing after the episode you enter" },
  { id: "full", label: "Full series", note: "Whole anime allowed" },
  { id: "manga", label: "Full + manga", note: "Manga events allowed too" },
];

const EXAMPLES = [
  "The hero stops mid-fight when the enemy bows. Everyone else in the room is silent.",
  "A train passes behind the two rivals while the rain washes the blood off the roof.",
];

function dayLabel(iso: string) {
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

function toHex(r: number, g: number, b: number) {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
}

/** Reads a screenshot on this device only: size, brightness and dominant colours. The image is never uploaded. */
function readShot(file: File): Promise<{ preview: string; notes: string }> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("That file is not an image."));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error("That image is over 8 MB. Use a smaller screenshot."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read that image."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("That image could not be decoded."));
      img.onload = () => {
        try {
          const w = 64;
          const h = Math.max(1, Math.round((img.height / Math.max(1, img.width)) * w));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("Canvas is not available in this browser."));
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const data = ctx.getImageData(0, 0, w, h).data;
          let sum = 0;
          const buckets = new Map<string, { r: number; g: number; b: number; n: number }>();
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            sum += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
            const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
            const bucket = buckets.get(key) ?? { r: 0, g: 0, b: 0, n: 0 };
            bucket.r += r;
            bucket.g += g;
            bucket.b += b;
            bucket.n += 1;
            buckets.set(key, bucket);
          }
          const top = [...buckets.values()]
            .sort((a, b) => b.n - a.n)
            .slice(0, 4)
            .map((c) => toHex(c.r / c.n, c.g / c.n, c.b / c.n));
          const brightness = Math.round((sum / (data.length / 4)) * 100);
          const tone = brightness < 35 ? "dark" : brightness < 65 ? "mid-tone" : "bright";
          resolve({
            preview: URL.createObjectURL(file),
            notes: `Screenshot ${img.width}×${img.height}. Average brightness ${brightness}% (${tone}). Dominant colours ${top.join(", ")}.`,
          });
        } catch {
          reject(new Error("Could not analyse that image."));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function SceneApp({ signedIn }: { signedIn: boolean }) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<AnimeHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [anime, setAnime] = useState<AnimeHit | null>(null);
  const [level, setLevel] = useState<SpoilerLevel>("episode");
  const [episode, setEpisode] = useState("1");
  const [season, setSeason] = useState("");
  const [chapter, setChapter] = useState("");
  const [focus, setFocus] = useState<FocusId>("all");
  const [description, setDescription] = useState("");
  const [dialogue, setDialogue] = useState("");
  const [timestamp, setTimestamp] = useState("");
  const [shotPreview, setShotPreview] = useState("");
  const [imageNotes, setImageNotes] = useState("");
  const [shotBusy, setShotBusy] = useState(false);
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
  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadHistory = useCallback(async () => {
    if (!signedIn) return;
    setHistoryBusy(true);
    try {
      const res = await fetch("/api/intel/history?app=scene", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { items: HistoryItem[] };
        setHistory(Array.isArray(data.items) ? data.items : []);
      }
    } catch {
      /* keep the current list */
    } finally {
      setHistoryBusy(false);
    }
  }, [signedIn]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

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

  useEffect(() => {
    return () => {
      if (stageTimer.current) clearTimeout(stageTimer.current);
      if (shotPreview) URL.revokeObjectURL(shotPreview);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function pickAnime(hit: AnimeHit) {
    setAnime(hit);
    setQuery("");
    setHits([]);
    setSearchOpen(false);
  }

  async function onShot(file: File | null) {
    if (!file) return;
    setShotBusy(true);
    setError("");
    try {
      const shot = await readShot(file);
      if (shotPreview) URL.revokeObjectURL(shotPreview);
      setShotPreview(shot.preview);
      setImageNotes(shot.notes);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not read that screenshot.");
    } finally {
      setShotBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function clearShot() {
    if (shotPreview) URL.revokeObjectURL(shotPreview);
    setShotPreview("");
    setImageNotes("");
  }

  function validate(): string {
    if (!anime) return "Pick an anime first so the spoiler guard knows the story.";
    if (description.trim().length < 10) return "Describe the scene first (at least a few words).";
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
    setStage("Reading the scene…");
    setCopied(false);
    if (stageTimer.current) clearTimeout(stageTimer.current);
    stageTimer.current = setTimeout(() => setStage("Checking canon and the spoiler boundary…"), 3200);
    try {
      const res = await fetch("/api/scene/explain", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          animeId: anime?.id ?? 0,
          animeTitle: anime?.title ?? "",
          focus,
          level,
          currentEpisode: Number(episode) || 0,
          season: season ? Number(season) : null,
          mangaChapter: chapter ? Number(chapter) : null,
          description: description.trim(),
          dialogue: dialogue.trim(),
          timestamp: timestamp.trim(),
          imageNotes,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<Result> & { error?: string };
      if (!res.ok || typeof data.analysis !== "string") {
        setError(data.error || "Scene Explainer could not answer. Try again.");
        return;
      }
      setResult({
        analysis: data.analysis,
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
      `# Scene Explainer — ${title}`,
      "",
      `- Focus: ${FOCUS.find((f) => f.id === focus)?.label ?? focus}`,
      `- Timestamp: ${timestamp || "not given"}`,
      `- Model: ${result.model}${result.builtinModel ? " (free model)" : ""}`,
      result.grounding.allowedThroughEpisode !== null
        ? result.grounding.allowedThroughEpisode > 0
          ? `- Spoiler guard: up to episode ${result.grounding.allowedThroughEpisode}`
          : "- Spoiler guard: no spoilers"
        : "- Spoiler guard: full series allowed",
      "",
      "## Scene",
      "",
      description,
      dialogue ? `\n> ${dialogue.split("\n").join("\n> ")}` : "",
      imageNotes ? `\n_Screenshot notes: ${imageNotes}_` : "",
      "",
      "## Explanation",
      "",
      result.analysis,
      "",
    ].join("\n");
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `miraveil-scene-${title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function openHistory(item: HistoryItem) {
    const p = item.payload || {};
    setActiveHistoryId(item.id);
    if (p.animeId) {
      setAnime({ id: p.animeId, title: p.animeTitle || "Anime", titleEnglish: null, cover: null, format: null, year: null, episodes: null, genres: [] });
    }
    if (p.focus) setFocus(p.focus);
    if (p.progress) {
      setLevel(p.progress.level);
      setEpisode(String(p.progress.currentEpisode || 1));
      setSeason(p.progress.season ? String(p.progress.season) : "");
      setChapter(p.progress.mangaChapter ? String(p.progress.mangaChapter) : "");
    }
    setTimestamp(p.timestamp || "");
    setDescription(p.description || "");
    setDialogue(p.dialogue || "");
    setImageNotes(p.imageNotes || "");
    setResult({
      analysis: p.analysis || "",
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
      const res = await fetch(`/api/intel/history?app=scene&id=${encodeURIComponent(id)}`, { method: "DELETE" });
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
      <div className="se-root">
      <style>{SCENE_CSS}</style>
      <section className="se-gate panel p-8 text-center">
        <Clapperboard className="mx-auto text-[color:var(--t-accent-2)]" size={26} />
        <h1 className="display mt-3 text-2xl">Scene Explainer</h1>
        <p className="mt-2 text-sm text-[#a7a5bd]">Sign in to explain scenes with spoiler protection and saved history.</p>
        <Link href="/login?next=/scene" className="btn btn-primary mt-5">Sign in</Link>
      </section>
      </div>
    );
  }

  return (
    <div className="se-root">
      <style>{SCENE_CSS}</style>
      <header className="se-hero">
        <div>
          <p className="se-eyebrow"><Clapperboard size={12} /> Intelligence / Scene desk</p>
          <h1 className="se-title">Understand <span>every frame.</span></h1>
          <p className="se-sub">
            Describe a scene, paste what you remember of the dialogue, add a timestamp or a screenshot. Scene Explainer reads it
            against the anime and keeps strictly inside your spoiler boundary.
          </p>
        </div>
        <div className="se-legend" aria-label="How answers are labelled">
          <div><i className="se-dot amber" /> Confirmed canon</div>
          <div><i className="se-dot cyan" /> Interpretation</div>
          <div><i className="se-dot rose" /> Fan theory</div>
        </div>
      </header>

      <div className="se-grid">
        <section className="se-panel" aria-label="Scene brief">
          <div>
            <p className="se-label"><Search size={12} /> Anime</p>
            {anime ? (
              <div className="se-chosen">
                {anime.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={anime.cover} alt="" />
                ) : (
                  <span className="se-chosen-ph" />
                )}
                <div>
                  <strong>{anime.titleEnglish || anime.title}</strong>
                  <span>{[anime.year, anime.format?.replaceAll("_", " "), anime.episodes ? `${anime.episodes} eps` : null].filter(Boolean).join(" · ")}</span>
                </div>
                <button type="button" className="se-link" onClick={() => setAnime(null)} data-testid="se-change-anime">Change</button>
              </div>
            ) : (
              <div className="se-search-wrap">
                <div className="se-search">
                  <Search size={13} />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search an anime…"
                    data-testid="se-anime-search"
                    aria-label="Search an anime"
                  />
                  {searching && <Loader2 size={13} className="se-spin" />}
                </div>
                {searchOpen && hits.length > 0 && (
                  <ul className="se-hits" role="listbox" data-testid="se-anime-hits">
                    {hits.map((hit) => (
                      <li key={hit.id}>
                        <button type="button" onClick={() => pickAnime(hit)} data-testid="se-anime-hit">
                          {hit.cover ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={hit.cover} alt="" />
                          ) : (
                            <span className="se-hit-ph" />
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
            <p className="se-label"><ShieldCheck size={12} /> Spoiler guard</p>
            <div className="se-levels" role="group" aria-label="Spoiler setting">
              {LEVELS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`se-level ${level === item.id ? "on" : ""}`}
                  onClick={() => setLevel(item.id)}
                  aria-pressed={level === item.id}
                  data-testid={`se-level-${item.id}`}
                  title={item.note}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {level === "episode" && (
              <div className="se-row">
                <label className="se-field">
                  <span>Episode finished</span>
                  <input type="number" min={1} max={5000} value={episode} onChange={(event) => setEpisode(event.target.value)} data-testid="se-episode" />
                </label>
                <label className="se-field">
                  <span>Season</span>
                  <input type="number" min={1} max={100} value={season} onChange={(event) => setSeason(event.target.value)} placeholder="—" />
                </label>
                <label className="se-field">
                  <span>Manga chapter</span>
                  <input type="number" min={0} max={20000} value={chapter} onChange={(event) => setChapter(event.target.value)} placeholder="—" />
                </label>
              </div>
            )}
          </div>

          <div>
            <p className="se-label"><Sparkles size={12} /> What should it explain?</p>
            <div className="se-focus">
              {FOCUS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`se-focus-btn ${focus === item.id ? "on" : ""}`}
                  onClick={() => setFocus(item.id)}
                  aria-pressed={focus === item.id}
                  data-testid={`se-focus-${item.id}`}
                  title={item.hint}
                >
                  <strong>{item.label}</strong>
                  <span>{item.hint}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="se-label"><Clapperboard size={12} /> The scene</p>
            <textarea
              className="se-textarea"
              rows={4}
              maxLength={2000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What happens in the scene? Who is there, what do they say, how does it end? Example: the hero stops mid-fight when the enemy bows…"
              data-testid="se-description"
            />
            <div className="se-examples">
              {EXAMPLES.map((example) => (
                <button key={example} type="button" className="se-example" onClick={() => setDescription(example)}>
                  {example.slice(0, 34)}…
                </button>
              ))}
            </div>
            <div className="se-row">
              <label className="se-field se-grow">
                <span>Dialogue or subtitles (optional)</span>
                <textarea
                  className="se-textarea"
                  rows={2}
                  maxLength={1500}
                  value={dialogue}
                  onChange={(event) => setDialogue(event.target.value)}
                  placeholder="“I never asked you to save me.”"
                  data-testid="se-dialogue"
                />
              </label>
              <label className="se-field se-when">
                <span>Timestamp (optional)</span>
                <input value={timestamp} onChange={(event) => setTimestamp(event.target.value)} maxLength={80} placeholder="S2E4 · 12:30" data-testid="se-timestamp" />
              </label>
            </div>
          </div>

          <div>
            <p className="se-label"><Camera size={12} /> Screenshot (optional, stays on this device)</p>
            {shotPreview ? (
              <div className="se-shot">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={shotPreview} alt="Screenshot preview" />
                <div>
                  <p data-testid="se-shot-notes">{imageNotes}</p>
                  <button type="button" className="se-link" onClick={clearShot} data-testid="se-shot-clear"><X size={11} /> Remove screenshot</button>
                </div>
              </div>
            ) : (
              <label className="se-shot-drop">
                <ImagePlus size={16} />
                <span>{shotBusy ? "Reading the screenshot…" : "Add a screenshot for colour and brightness notes (image is not uploaded)"}</span>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="se-file"
                  onChange={(event) => void onShot(event.target.files?.[0] ?? null)}
                  data-testid="se-shot-input"
                />
              </label>
            )}
          </div>

          {error && (
            <div className="se-error" role="alert" data-testid="se-error">
              <AlertCircle size={14} /> {error}
            </div>
          )}

          <button type="button" className="se-run" onClick={() => void run()} disabled={loading} data-testid="se-run">
            {loading ? <Loader2 size={15} className="se-spin" /> : <Clapperboard size={15} />}
            {loading ? "Explaining…" : "Explain this scene"}
          </button>
          <p className="se-note">
            Text-based explainer: it does not watch video or identify characters from a screenshot (a screenshot only adds brightness and
            colour notes). Each run is saved to your history and can be exported as Markdown.
          </p>
        </section>

        <section aria-label="Scene explanation">
          {loading && (
            <div className="se-result se-working" data-testid="se-working">
              <Loader2 size={16} className="se-spin" />
              <span>{stage || "Working…"}</span>
            </div>
          )}
          {!loading && !result && (
            <div className="se-result se-empty">
              <div className="se-strip" aria-hidden>
                {Array.from({ length: 10 }).map((_, i) => (
                  <span key={i} />
                ))}
              </div>
              <h2>No scene on the desk yet.</h2>
              <p>
                Pick the anime, set how far you have watched, then describe the moment. Add dialogue or a screenshot if you have
                one. The explanation will break down what happens, why it matters and what it calls back to.
              </p>
              <ul>
                <li><strong>Scene</strong> — describe the action, not the whole episode.</li>
                <li><strong>Focus</strong> — choose a single angle for a sharper answer.</li>
                <li><strong>Dialogue</strong> — paste the line or caption you saw.</li>
                <li><strong>Timestamp</strong> — helps you find it again in your notes.</li>
              </ul>
            </div>
          )}
          {!loading && result && (
            <article className="se-result" data-testid="se-answer">
              <div className="se-result-head">
                <div className="se-badges">
                  <span className="se-badge amber">{result.grounding.anime?.title || anime?.title || "Scene"}</span>
                  <span className="se-badge cyan">{FOCUS.find((f) => f.id === focus)?.label ?? "Full breakdown"}</span>
                  <span className="se-badge">{result.model}{result.builtinModel ? " · free" : ""}</span>
                  {result.grounding.allowedThroughEpisode !== null && (
                    <span className="se-badge cyan">
                      {result.grounding.allowedThroughEpisode > 0 ? `Guarded to EP ${result.grounding.allowedThroughEpisode}` : "No spoilers"}
                    </span>
                  )}
                  {result.redactions > 0 && (
                    <span className="se-badge rose" data-testid="se-redactions">{result.redactions} later detail{result.redactions === 1 ? "" : "s"} hidden</span>
                  )}
                  {result.usage && (
                    <span className="se-badge" data-testid="se-usage">{result.usage.remaining} / {result.usage.limit} runs left today</span>
                  )}
                </div>
                <div className="se-actions">
                  <button type="button" onClick={() => void copyAnswer()} data-testid="se-copy">{copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy"}</button>
                  <button type="button" onClick={exportAnswer} data-testid="se-export"><Download size={13} /> Export .md</button>
                  <button type="button" onClick={() => void run()} disabled={loading} data-testid="se-regenerate"><RefreshCw size={13} /> Again</button>
                </div>
              </div>
              <div className="se-md">
                <MarkdownLite text={result.analysis} />
              </div>
              <details className="se-context" data-testid="se-context">
                <summary>Context used for this answer</summary>
                <ul>
                  <li>
                    <strong>Grounded data:</strong>{" "}
                    {result.grounding.anime
                      ? `AniList record for ${result.grounding.anime.title}${result.grounding.anime.episodes ? ` · ${result.grounding.anime.episodes} episodes` : ""}`
                      : "no AniList record matched; general knowledge only"}
                  </li>
                  <li>
                    <strong>Spoiler guard:</strong>{" "}
                    {result.grounding.allowedThroughEpisode === null
                      ? "full series allowed"
                      : result.grounding.allowedThroughEpisode > 0
                        ? `nothing after episode ${result.grounding.allowedThroughEpisode}`
                        : "no spoilers"}{" "}
                    · {result.grounding.withheldCount} later episode title{result.grounding.withheldCount === 1 ? "" : "s"} withheld
                    {result.redactions > 0 ? ` · ${result.redactions} later detail${result.redactions === 1 ? "" : "s"} removed from the answer` : ""}
                  </li>
                  <li>
                    <strong>Model:</strong> {result.model}
                    {result.builtinModel ? " (free built-in model)" : ""}
                  </li>
                  <li>
                    <strong>Scope:</strong> text-based scene explainer. It does not watch video, does not recognise characters in images, and
                    labels canon, interpretation and fan theory separately. A screenshot only adds brightness and colour notes.
                  </li>
                </ul>
              </details>
            </article>
          )}
        </section>

        <aside className="se-history" aria-label="Saved scene explanations">
          <div className="se-history-head">
            <p><History size={12} /> Scene history</p>
            <button type="button" onClick={() => void loadHistory()} disabled={historyBusy} title="Refresh saved explanations">
              <RefreshCw size={12} className={historyBusy ? "se-spin" : ""} />
            </button>
          </div>
          {history.length === 0 && <p className="se-history-empty">Your explanations appear here. Open one to bring the scene back.</p>}
          <ul>
            {history.map((item) => (
              <li key={item.id} className={activeHistoryId === item.id ? "active" : ""}>
                <button type="button" onClick={() => openHistory(item)} data-testid="se-history-item">
                  <span className="se-h-title">{item.payload?.animeTitle || item.title}</span>
                  <span className="se-h-sub">{item.payload?.timestamp ? `${item.payload.timestamp} · ` : ""}{item.payload?.description || item.title}</span>
                  <span className="se-h-meta">{item.subtitle}{item.subtitle ? " · " : ""}{dayLabel(item.updatedAt)}</span>
                </button>
                <button type="button" className="se-h-del" onClick={() => void removeHistory(item.id)} aria-label="Delete saved explanation" data-testid="se-history-delete">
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

const SCENE_CSS = `
.se-root { color:#ece9f7; }
.se-hero { display:flex; flex-wrap:wrap; gap:18px; justify-content:space-between; align-items:flex-end; padding:8px 4px 20px; }
.se-eyebrow { display:inline-flex; align-items:center; gap:7px; font-size:.62rem; letter-spacing:.2em; text-transform:uppercase; color:#fbbf24; margin:0 0 10px; }
.se-title { font-family:var(--font-display, Sora, sans-serif); font-size:clamp(1.6rem,2.8vw,2.4rem); line-height:1.05; letter-spacing:-.03em; margin:0; color:#f7f4ff; }
.se-title span { background:linear-gradient(100deg,#fbbf24,#22d3ee); -webkit-background-clip:text; background-clip:text; color:transparent; }
.se-sub { margin:10px 0 0; max-width:700px; font-size:.8rem; line-height:1.6; color:#a5a3bd; }
.se-legend { display:flex; gap:14px; flex-wrap:wrap; font-size:.68rem; color:#a5a3bd; padding:9px 13px; border:1px solid rgba(255,255,255,.08); border-radius:12px; background:rgba(12,10,24,.6); }
.se-legend > div { display:flex; align-items:center; gap:6px; }
.se-dot { width:7px; height:7px; border-radius:50%; display:inline-block; }
.se-dot.amber { background:#fbbf24; } .se-dot.cyan { background:#22d3ee; } .se-dot.rose { background:#fb7185; }
.se-grid { display:grid; grid-template-columns:360px minmax(0,1fr) 250px; gap:16px; align-items:start; }
@media (max-width:1240px) { .se-grid { grid-template-columns:330px minmax(0,1fr); } .se-history { grid-column:1 / -1; } }
@media (max-width:840px) { .se-grid { grid-template-columns:1fr; } }
.se-panel, .se-result, .se-history { background:linear-gradient(180deg, rgba(26,20,16,.78), rgba(10,9,18,.92)); border:1px solid rgba(251,191,36,.16); border-radius:18px; box-shadow:0 22px 50px -34px rgba(0,0,0,.9); }
.se-panel { padding:16px; display:flex; flex-direction:column; gap:16px; }
.se-result { padding:18px; min-height:480px; display:flex; flex-direction:column; gap:12px; }
.se-label { display:flex; align-items:center; gap:6px; font-size:.62rem; letter-spacing:.16em; text-transform:uppercase; color:#c9b58a; margin:0 0 8px; }
.se-search { display:flex; align-items:center; gap:8px; border:1px solid rgba(255,255,255,.12); background:rgba(5,4,12,.7); border-radius:10px; padding:9px 11px; color:#9d9bb8; }
.se-search input { flex:1; min-width:0; background:none; border:0; outline:none; color:#f2effc; font-size:.78rem; }
.se-search-wrap { position:relative; }
.se-hits { list-style:none; margin:6px 0 0; padding:5px; position:absolute; z-index:20; inset-inline:0; max-height:290px; overflow:auto; background:#0d0b18; border:1px solid rgba(251,191,36,.25); border-radius:12px; box-shadow:0 24px 50px -18px rgba(0,0,0,.9); }
.se-hits button { width:100%; display:flex; gap:9px; align-items:center; text-align:left; background:none; border:0; color:inherit; padding:6px; border-radius:8px; cursor:pointer; }
.se-hits button:hover { background:rgba(251,191,36,.08); }
.se-hits img, .se-hit-ph { width:34px; height:46px; border-radius:5px; object-fit:cover; background:#1c1a2a; flex:0 0 auto; }
.se-hits strong { display:block; font-size:.74rem; color:#f2effc; }
.se-hits em { display:block; font-style:normal; font-size:.6rem; color:#9d9bb8; margin-top:2px; }
.se-chosen { display:flex; align-items:center; gap:10px; padding:8px; border-radius:12px; border:1px solid rgba(251,191,36,.25); background:rgba(251,191,36,.06); }
.se-chosen img, .se-chosen-ph { width:38px; height:52px; border-radius:6px; object-fit:cover; background:#1c1a2a; flex:0 0 auto; }
.se-chosen div { flex:1; min-width:0; }
.se-chosen strong { display:block; font-size:.78rem; color:#fff; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.se-chosen span { display:block; font-size:.62rem; color:#b3adc9; margin-top:2px; }
.se-link { display:inline-flex; align-items:center; gap:4px; background:none; border:0; color:#fbbf24; font-size:.66rem; cursor:pointer; text-decoration:underline; text-underline-offset:2px; }
.se-levels { display:grid; grid-template-columns:1fr 1fr; gap:6px; }
.se-level { font-size:.68rem; padding:8px; border-radius:9px; border:1px solid rgba(255,255,255,.1); background:rgba(255,255,255,.03); color:#c9c6dd; cursor:pointer; text-align:left; }
.se-level.on { border-color:#fbbf24; background:rgba(251,191,36,.14); color:#fff; }
.se-row { display:flex; gap:8px; margin-top:8px; }
.se-row .se-field { flex:1; }
.se-field { display:flex; flex-direction:column; gap:5px; font-size:.6rem; letter-spacing:.08em; text-transform:uppercase; color:#9d9bb8; }
.se-field input, .se-textarea { background:rgba(5,4,12,.7); border:1px solid rgba(255,255,255,.12); border-radius:9px; padding:8px 10px; font-size:.76rem; color:#f2effc; outline:none; width:100%; }
.se-field input:focus, .se-textarea:focus { border-color:#fbbf24; }
.se-textarea { resize:vertical; line-height:1.5; text-transform:none; letter-spacing:0; }
.se-examples { display:flex; flex-wrap:wrap; gap:6px; margin-top:7px; }
.se-example { font-size:.6rem; padding:4px 8px; border-radius:999px; border:1px solid rgba(255,255,255,.1); background:rgba(255,255,255,.03); color:#b9b6cd; cursor:pointer; }
.se-example:hover { border-color:rgba(251,191,36,.5); color:#fff; }
.se-focus { display:grid; grid-template-columns:1fr 1fr; gap:6px; }
.se-focus-btn { text-align:left; padding:8px 9px; border-radius:10px; border:1px solid rgba(255,255,255,.09); background:rgba(255,255,255,.03); cursor:pointer; color:#d6d3e6; }
.se-focus-btn strong { display:block; font-size:.69rem; font-weight:600; }
.se-focus-btn span { display:block; font-size:.58rem; color:#8f8ca8; margin-top:2px; }
.se-focus-btn.on { border-color:#22d3ee; background:rgba(34,211,238,.1); }
.se-focus-btn.on strong { color:#fff; }
.se-shot { display:flex; gap:10px; padding:8px; border-radius:12px; border:1px solid rgba(255,255,255,.1); background:rgba(255,255,255,.03); }
.se-shot img { width:96px; height:56px; object-fit:cover; border-radius:7px; border:1px solid rgba(255,255,255,.12); flex:0 0 auto; }
.se-shot p { margin:0 0 6px; font-size:.64rem; line-height:1.5; color:#a9a6c0; }
.se-shot-drop { display:flex; align-items:center; gap:8px; padding:11px; border-radius:11px; border:1px dashed rgba(251,191,36,.4); background:rgba(251,191,36,.04); color:#cfc6a6; font-size:.68rem; cursor:pointer; }
.se-shot-drop:hover { background:rgba(251,191,36,.09); }
.se-file { position:absolute; width:1px; height:1px; opacity:0; pointer-events:none; }
.se-error { display:flex; align-items:center; gap:7px; font-size:.72rem; color:#fecdd3; background:rgba(244,63,94,.12); border:1px solid rgba(244,63,94,.3); border-radius:10px; padding:9px 11px; }
.se-run { display:inline-flex; align-items:center; justify-content:center; gap:8px; border:0; cursor:pointer; font-size:.8rem; font-weight:700; color:#140d02; padding:12px 16px; border-radius:12px; background:linear-gradient(100deg,#fbbf24,#22d3ee); box-shadow:0 16px 34px -18px rgba(251,191,36,.8); }
.se-run:disabled { opacity:.55; cursor:not-allowed; }
.se-note { margin:0; font-size:.62rem; line-height:1.55; color:#8d8aa6; }
.se-empty { align-items:center; justify-content:center; text-align:center; color:#a5a3bd; }
.se-empty h2 { font-family:var(--font-display, Sora, sans-serif); font-size:1.15rem; color:#f1eefb; margin:0; }
.se-empty p { max-width:520px; font-size:.76rem; line-height:1.6; margin:0; }
.se-empty ul { text-align:left; list-style:none; padding:0; margin:4px 0 0; display:grid; gap:5px; font-size:.7rem; }
.se-empty li strong { color:#fbbf24; }
.se-strip { display:flex; gap:8px; }
.se-strip span { width:26px; height:34px; border-radius:4px; background:linear-gradient(160deg,rgba(251,191,36,.55),rgba(34,211,238,.25)); border:1px solid rgba(255,255,255,.12); }
.se-result-head { display:flex; flex-direction:column; gap:10px; }
.se-badges { display:flex; flex-wrap:wrap; gap:6px; }
.se-badge { display:inline-flex; align-items:center; font-size:.6rem; padding:4px 9px; border-radius:999px; border:1px solid rgba(255,255,255,.14); background:rgba(255,255,255,.04); color:#c9c6dd; }
.se-badge.amber { border-color:rgba(251,191,36,.35); background:rgba(251,191,36,.1); color:#fde68a; }
.se-badge.cyan { border-color:rgba(34,211,238,.35); background:rgba(34,211,238,.1); color:#a5f3fc; }
.se-badge.rose { border-color:rgba(251,113,133,.4); background:rgba(251,113,133,.12); color:#fecdd3; }
.se-actions { display:flex; flex-wrap:wrap; gap:7px; }
.se-actions button { display:inline-flex; align-items:center; gap:5px; font-size:.66rem; padding:7px 11px; border-radius:9px; border:1px solid rgba(255,255,255,.12); background:rgba(255,255,255,.04); color:#e6e3f5; cursor:pointer; }
.se-actions button:hover { border-color:rgba(251,191,36,.5); }
.se-md { font-size:.82rem; line-height:1.65; }
.se-md h2 { font-family:var(--font-display, Sora, sans-serif); font-size:1rem; margin:1.1rem 0 .4rem; color:#fdf6e3; }
.se-md p { margin:.45rem 0; color:#dad6ea; }
.se-md li { margin:.25rem 0; }
.se-md code { font-family:ui-monospace, monospace; font-size:.75rem; background:rgba(255,255,255,.08); padding:1px 5px; border-radius:4px; color:#a5f3fc; }
.se-context { border:1px solid rgba(255,255,255,.08); border-radius:12px; background:rgba(255,255,255,.025); padding:10px 12px; font-size:.68rem; color:#b3b0c8; }
.se-context summary { cursor:pointer; color:#fde68a; font-size:.66rem; letter-spacing:.06em; text-transform:uppercase; }
.se-context ul { margin:9px 0 0; padding-left:16px; display:flex; flex-direction:column; gap:5px; line-height:1.55; }
.se-context strong { color:#f1eefb; font-weight:600; }
.se-working { align-items:center; justify-content:center; gap:9px; color:#fde68a; font-size:.8rem; }
.se-spin { animation:seSpin 0.9s linear infinite; }
@keyframes seSpin { to { transform:rotate(360deg); } }
.se-history { padding:14px; display:flex; flex-direction:column; gap:10px; }
.se-history-head { display:flex; align-items:center; justify-content:space-between; font-size:.68rem; letter-spacing:.06em; color:#fde68a; }
.se-history-head p { display:flex; align-items:center; gap:6px; margin:0; }
.se-history-head button { background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.1); border-radius:7px; color:#c9c7dc; padding:4px 6px; cursor:pointer; }
.se-history-empty { margin:0; font-size:.7rem; line-height:1.55; color:#8e8ca6; }
.se-history ul { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:6px; max-height:620px; overflow:auto; }
.se-history li { position:relative; display:flex; gap:4px; align-items:stretch; border-radius:10px; border:1px solid rgba(255,255,255,.07); background:rgba(255,255,255,.025); }
.se-history li.active { border-color:#fbbf24; background:rgba(251,191,36,.1); }
.se-history li > button:first-child { flex:1; min-width:0; text-align:left; background:none; border:0; color:inherit; padding:8px 9px; cursor:pointer; display:flex; flex-direction:column; gap:2px; }
.se-h-title { font-size:.72rem; font-weight:600; color:#f2effc; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.se-h-sub { font-size:.6rem; color:#a9a6c0; overflow:hidden; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; }
.se-h-meta { font-size:.58rem; color:#7d7b96; margin-top:2px; }
.se-h-del { background:none; border:0; color:#7d7b96; cursor:pointer; padding:0 8px; border-radius:0 10px 10px 0; }
.se-h-del:hover { color:#fca5a5; background:rgba(248,113,113,.1); }
.se-gate { max-width:520px; margin:40px auto; }
`;
