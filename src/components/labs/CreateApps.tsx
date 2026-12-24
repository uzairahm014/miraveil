"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AiBox,
  Empty,
  ErrorText,
  Field,
  LabShell,
  Loading,
  Notice,
  SectionTitle,
  useAi,
  useTable,
} from "./common";

/* ================================================================== */
/* 2. Theory Lab                                                       */
/* ================================================================== */

type Theory = {
  title: string;
  anime: string;
  claim: string;
  evidence: string[];
  counters: string[];
  spoiler: "none" | "some" | "full";
  createdAt: string;
};

function lines(text: string): string[] {
  return text
    .split(/\n+/)
    .map((line) => line.replace(/^\s*[-*•]\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 30);
}

function evidenceScore(evidence: string[], counters: string[]): { score: number | null; note: string } {
  const total = evidence.length + counters.length;
  if (total === 0) return { score: null, note: "Add at least one point of evidence or counter-evidence." };
  const score = Math.round((evidence.length / total) * 100);
  return {
    score,
    note: `${evidence.length} supporting · ${counters.length} counter · share of listed points that support the claim. This is a simple count, not a truth meter.`,
  };
}

function TheoryLab() {
  const table = useTable<Theory>("theory-lab");
  const [editKey, setEditKey] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [anime, setAnime] = useState("");
  const [claim, setClaim] = useState("");
  const [evidence, setEvidence] = useState("");
  const [counterText, setCounterText] = useState("");
  const [spoiler, setSpoiler] = useState<Theory["spoiler"]>("none");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ai = useAi("theory-lab");

  const evidenceList = useMemo(() => lines(evidence), [evidence]);
  const counterList = useMemo(() => lines(counterText), [counterText]);
  const score = useMemo(() => evidenceScore(evidenceList, counterList), [evidenceList, counterList]);

  const resetForm = () => {
    setEditKey(null);
    setTitle("");
    setAnime("");
    setClaim("");
    setEvidence("");
    setCounterText("");
    setSpoiler("none");
  };

  const save = async () => {
    if (!title.trim() || !claim.trim()) {
      setError("A theory needs a title and a claim.");
      return;
    }
    if (evidenceList.length + counterList.length === 0) {
      setError("Add at least one supporting point or counter-point.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const record: Theory = {
        title: title.trim().slice(0, 100),
        anime: anime.trim().slice(0, 80),
        claim: claim.trim().slice(0, 600),
        evidence: evidenceList,
        counters: counterList,
        spoiler,
        createdAt: new Date().toISOString(),
      };
      const key = editKey ?? `theory-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      await table.put(key, record);
      setEditKey(key);
      setNotice(editKey ? `Theory updated · evidence score ${evidenceScore(record.evidence, record.counters).score ?? 0}/100.` : `Theory saved · evidence score ${evidenceScore(record.evidence, record.counters).score ?? 0}/100.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the theory.");
    } finally {
      setBusy(false);
    }
  };

  const open = (key: string, theory: Theory) => {
    setEditKey(key);
    setTitle(theory.title);
    setAnime(theory.anime || "");
    setClaim(theory.claim);
    setEvidence((theory.evidence || []).join("\n"));
    setCounterText((theory.counters || []).join("\n"));
    setSpoiler(theory.spoiler || "none");
    setNotice(`Editing "${theory.title}".`);
    setError(null);
  };

  const remove = async (key: string) => {
    setError(null);
    try {
      await table.del(key);
      if (editKey === key) resetForm();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete the theory.");
    }
  };

  const critique = () => {
    if (!title.trim() || !claim.trim()) {
      setError("Write a title and claim before asking for a critique.");
      return;
    }
    setError(null);
    const prompt = [
      `Title: ${title.trim()}`,
      anime.trim() ? `Fandom: ${anime.trim()}` : "",
      `Claim: ${claim.trim()}`,
      `Supporting points:\n${evidenceList.map((e) => `- ${e}`).join("\n") || "- (none)"}`,
      `Counter-points:\n${counterList.map((c) => `- ${c}`).join("\n") || "- (none)"}`,
      "Critique this fan theory in three short parts: Strengths, Weak points, How to test it. Do not invent canon facts.",
    ]
      .filter(Boolean)
      .join("\n");
    void ai.run(
      "You are a careful story editor helping with a fan theory. Be honest about uncertainty and never present speculation as canon.",
      prompt,
    );
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
      <section className="panel p-5">
        <SectionTitle right={editKey ? <span className="chip chip-accent">Editing saved theory</span> : null}>
          {editKey ? "Edit theory" : "New theory"}
        </SectionTitle>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Theory title">
              <input data-testid="theory-title" className="input px-3 py-2" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. The basement is not a room" />
            </Field>
            <Field label="Anime / fandom">
              <input data-testid="theory-anime" className="input px-3 py-2" value={anime} onChange={(e) => setAnime(e.target.value)} placeholder="e.g. Attack on Titan" />
            </Field>
          </div>
          <Field label="Claim">
            <textarea data-testid="theory-claim" className="input min-h-[70px] px-3 py-2" value={claim} onChange={(e) => setClaim(e.target.value)} placeholder="State the theory in one or two sentences." />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Supporting points (one per line)">
              <textarea data-testid="theory-evidence" className="input min-h-[110px] px-3 py-2" value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder={"Opening shot repeats in episode 3\nGrisha says he came from outside the walls"} />
            </Field>
            <Field label="Counter-points (one per line)">
              <textarea data-testid="theory-counter" className="input min-h-[110px] px-3 py-2" value={counterText} onChange={(e) => setCounterText(e.target.value)} placeholder={"The author denied this in an interview\nEpisode 7 shows the room is real"} />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-[0.6fr_1.4fr]">
            <Field label="Spoiler tag">
              <select data-testid="theory-spoiler" className="input px-3 py-2" value={spoiler} onChange={(e) => setSpoiler(e.target.value as Theory["spoiler"])}>
                <option value="none">No spoilers</option>
                <option value="some">Some spoilers</option>
                <option value="full">Full series spoilers</option>
              </select>
            </Field>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2" data-testid="theory-score">
              <p className="text-[0.62rem] font-bold uppercase tracking-[0.14em] text-[color:var(--t-accent-2)]">Evidence score</p>
              <p className="mt-0.5 text-2xl font-extrabold text-white">{score.score === null ? "—" : `${score.score}/100`}</p>
              <p className="text-[0.68rem] leading-relaxed text-[#9a9ab0]">{score.note}</p>
            </div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" data-testid="theory-save-btn" className="btn btn-primary btn-sm" onClick={() => void save()} disabled={busy}>
            {busy ? "Saving…" : editKey ? "Update theory" : "Save theory"}
          </button>
          <button type="button" data-testid="theory-ai-btn" className="btn btn-sm" onClick={critique} disabled={ai.busy}>
            {ai.busy ? "Asking…" : "Ask AI to critique"}
          </button>
          {editKey ? (
            <button type="button" data-testid="theory-new-btn" className="btn btn-sm" onClick={() => { resetForm(); setNotice(null); setError(null); }}>
              New theory
            </button>
          ) : null}
        </div>
        <ErrorText error={error} testId="theory-error" />
        <Notice text={notice} testId="theory-notice" />
        <AiBox ai={ai} testId="theory-ai-result" />
      </section>

      <aside className="panel h-fit p-5">
        <SectionTitle>Saved theories</SectionTitle>
        <ErrorText error={table.error} />
        <div className="space-y-2">
          {table.loading ? (
            <Loading />
          ) : table.items.length === 0 ? (
            <Empty>No saved theories yet.</Empty>
          ) : (
            table.items.map((item) => {
              const itemScore = evidenceScore(item.data.evidence || [], item.data.counters || []);
              return (
                <div key={item.key} className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                  <button type="button" data-testid="theory-item" className="min-w-0 flex-1 text-left" onClick={() => open(item.key, item.data)}>
                    <span className="block truncate text-[0.82rem] font-semibold text-white">{item.data.title}</span>
                    <span className="block truncate text-[0.66rem] text-[#8b8b9e]">
                      {item.data.anime || "No fandom"} · score {itemScore.score ?? 0}/100 · spoiler: {item.data.spoiler}
                    </span>
                  </button>
                  <button type="button" data-testid="theory-delete" className="btn btn-sm" onClick={() => void remove(item.key)}>
                    Delete
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}

/* ================================================================== */
/* 3. AI Creator Studio                                                */
/* ================================================================== */

type PitchAct = { label: string; text: string };
type Pitch = {
  idea: string;
  genre: string;
  tone: string;
  titleOptions: string[];
  logline: string;
  acts: PitchAct[];
  hooks: string[];
  cast: { name: string; role: string }[];
  worldRules: string[];
  artPrompt: string;
  createdAt: string;
};

const GENRES = ["Shonen", "Shojo", "Seinen", "Isekai", "Slice of life", "Mystery", "Sci-fi", "Sports"];
const TONES = ["Hopeful", "Dark", "Comedic", "Melancholic", "Epic"];

const STOP_WORDS = new Set([
  "the", "and", "with", "that", "this", "from", "have", "into", "their", "there", "about", "after", "before", "where", "when",
  "what", "who", "will", "would", "could", "should", "they", "them", "then", "than", "over", "under", "while", "every", "some",
  "anime", "story", "about", "girl", "boy", "young", "world", "city", "life", "find", "finds", "must", "tries", "make", "makes",
]);

function keywordsOf(idea: string): string[] {
  const words = idea
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length >= 4 && !STOP_WORDS.has(word));
  const unique: string[] = [];
  for (const word of words) {
    const nice = word.charAt(0).toUpperCase() + word.slice(1);
    if (!unique.includes(nice)) unique.push(nice);
    if (unique.length >= 4) break;
  }
  return unique.length ? unique : ["Midnight", "Signal", "City"];
}

function buildPitch(input: { idea: string; genre: string; tone: string; hero: string; setting: string }): Pitch {
  const idea = input.idea.trim();
  const keys = keywordsOf(idea);
  const k1 = keys[0];
  const k2 = keys[1] ?? keys[0];
  const k3 = keys[2] ?? keys[0];
  const hero = input.hero.trim() || "Aya, a stubborn newcomer";
  const heroName = hero.split(/[,—–-]/)[0].trim() || "Aya";
  const setting = input.setting.trim() || "a rain-lit port city that runs on borrowed electricity";
  const genre = input.genre;
  const tone = input.tone;
  const titleOptions = [
    `${k1} ${k2}`,
    `The Last ${k1}`,
    `${k3} Requiem`,
    `Beyond the ${k2}`,
  ];
  const logline = `In ${setting}, ${hero} discovers a ${k1.toLowerCase()} that should not exist and must decide how much of ${k2.toLowerCase()} they are willing to give up to keep it — a ${tone.toLowerCase()} ${genre.toLowerCase()} story.`;
  const acts: PitchAct[] = [
    {
      label: "Act 1 · The crack",
      text: `${heroName} lives by a simple rule that keeps life in ${setting} predictable. The rule breaks when a ${k1.toLowerCase()} appears and a stranger offers a way to understand it. ${heroName} takes the first step and cannot go back.`,
    },
    {
      label: "Act 2 · The cost",
      text: `Each use of the ${k1.toLowerCase()} solves one problem and creates two. ${heroName} gathers a small crew, learns the world's hard rule, and sees what happens to people who ignore it. A mid-point win turns into a public loss.`,
    },
    {
      label: "Act 3 · The choice",
      text: `With ${setting} on the line, ${heroName} faces the person who wants the same thing for the opposite reason. The final solution uses the story's rule against itself, and it costs ${heroName} the one comfort the opening promised.`,
    },
  ];
  const hooks = [
    `Episode 1 ends the moment the ${k1.toLowerCase()} answers a question it should not understand.`,
    `Episode 2 shows the same event from the rival's side; one line changes who is trustworthy.`,
    `Episode 3 traps ${heroName} and the rival in one place and forces a truce with a countdown.`,
    `Episode 4 reveals the price of the ${k2.toLowerCase()} on a side character everyone likes.`,
    `Episode 5 closes the first arc with a win that looks like a loss, and opens a bigger map.`,
  ];
  const cast = [
    { name: heroName, role: `Lead · ${genre} hero who keeps asking the wrong question at the right time` },
    { name: "Ren", role: `Rival · knows the ${k1.toLowerCase()} rule already and hides the cost` },
    { name: "Mika", role: "Ally · keeps the group practical, funny and alive" },
    { name: "The Warden", role: `Opposition · wants order in ${setting}, at any price` },
  ];
  const worldRules = [
    `Rule 1: the ${k1.toLowerCase()} always takes something of equal weight from the person who uses it.`,
    `Rule 2: no one can hold two ${k2.toLowerCase()} bonds at once; choosing one closes the other door.`,
    `Rule 3: witnesses can see the effect but not the cause, so every public use creates a rumour.`,
  ];
  const artPrompt = `Anime key visual, ${tone.toLowerCase()} ${genre.toLowerCase()} mood, ${setting}, ${heroName} in the foreground holding a glowing ${k1.toLowerCase()}, cinematic rim light, detailed background, no text, 16:9.`;
  return {
    idea,
    genre,
    tone,
    titleOptions,
    logline,
    acts,
    hooks,
    cast,
    worldRules,
    artPrompt,
    createdAt: new Date().toISOString(),
  };
}

function CreatorStudio() {
  const table = useTable<Pitch>("creator-studio");
  const [idea, setIdea] = useState("");
  const [genre, setGenre] = useState(GENRES[0]);
  const [tone, setTone] = useState(TONES[0]);
  const [hero, setHero] = useState("");
  const [setting, setSetting] = useState("");
  const [pitch, setPitch] = useState<Pitch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ai = useAi("creator-studio");

  const generate = () => {
    if (idea.trim().length < 10) {
      setError("Describe your idea in at least 10 characters.");
      return;
    }
    setError(null);
    setNotice(null);
    setPitch(buildPitch({ idea, genre, tone, hero, setting }));
  };

  const save = async () => {
    if (!pitch) {
      setError("Generate a pitch first.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const key = `pitch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      await table.put(key, pitch);
      setNotice(`Pitch saved: ${pitch.titleOptions[0]}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the pitch.");
    } finally {
      setBusy(false);
    }
  };

  const expand = () => {
    if (!pitch) {
      setError("Generate a pitch first, then ask AI to expand it.");
      return;
    }
    setError(null);
    const prompt = [
      `Anime pitch idea: ${pitch.idea}`,
      `Genre: ${pitch.genre}. Tone: ${pitch.tone}.`,
      `Logline: ${pitch.logline}`,
      `Current hooks: ${pitch.hooks.join(" | ")}`,
      "Write a tighter 140-word treatment and suggest three sharper twists. Label anything speculative.",
    ].join("\n");
    void ai.run("You are an anime series story editor. Improve structure and stakes. Do not invent existing shows or claim real production deals.", prompt);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
      <section className="panel p-5">
        <SectionTitle>One idea in</SectionTitle>
        <div className="space-y-3">
          <Field label="Your idea" hint="The generator builds a structured pitch from your words with a fixed template. It is not AI until you press Expand with AI.">
            <textarea data-testid="creator-idea" className="input min-h-[90px] px-3 py-2" value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="A courier in a flooded city finds a package that hums when it rains…" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Genre">
              <select data-testid="creator-genre" className="input px-3 py-2" value={genre} onChange={(e) => setGenre(e.target.value)}>
                {GENRES.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </Field>
            <Field label="Tone">
              <select data-testid="creator-tone" className="input px-3 py-2" value={tone} onChange={(e) => setTone(e.target.value)}>
                {TONES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Hero (optional)">
            <input data-testid="creator-hero" className="input px-3 py-2" value={hero} onChange={(e) => setHero(e.target.value)} placeholder="Name and one line, e.g. Aya, a night courier" />
          </Field>
          <Field label="Setting (optional)">
            <input data-testid="creator-setting" className="input px-3 py-2" value={setting} onChange={(e) => setSetting(e.target.value)} placeholder="e.g. a canal city under a permanent storm" />
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" data-testid="creator-generate-btn" className="btn btn-primary btn-sm" onClick={generate}>
            Generate pitch
          </button>
          <button type="button" data-testid="creator-save-btn" className="btn btn-sm" onClick={() => void save()} disabled={busy || !pitch}>
            {busy ? "Saving…" : "Save pitch"}
          </button>
          <button type="button" data-testid="creator-ai-btn" className="btn btn-sm" onClick={expand} disabled={ai.busy || !pitch}>
            {ai.busy ? "Asking…" : "Expand with AI"}
          </button>
        </div>
        <ErrorText error={error} testId="creator-error" />
        <Notice text={notice} testId="creator-notice" />
        <AiBox ai={ai} testId="creator-ai-result" />
        <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[0.72rem] leading-relaxed text-[#9a9ab0]">
          Want a finished episode or a manga instead? Use the existing{" "}
          <Link href="/studio/anime" className="text-cyan-300 underline">Anime Studio</Link> or{" "}
          <Link href="/studio/manga" className="text-cyan-300 underline">Manga Studio</Link>.
        </div>
      </section>

      <div className="space-y-5">
        {pitch ? (
          <section className="panel p-5" data-testid="creator-pitch">
            <p className="text-[0.62rem] font-bold uppercase tracking-[0.16em] text-[color:var(--t-accent-2)]">
              {pitch.genre} · {pitch.tone}
            </p>
            <h2 className="display mt-1 text-2xl">{pitch.titleOptions[0]}</h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {pitch.titleOptions.slice(1).map((title) => (
                <span key={title} className="chip">{title}</span>
              ))}
            </div>
            <p className="mt-3 text-[0.82rem] leading-relaxed text-[#d6d6e4]">{pitch.logline}</p>
            <h3 className="mt-4 text-[0.68rem] font-bold uppercase tracking-[0.14em] text-[#9a9ab0]">Three acts</h3>
            <div className="mt-2 space-y-2">
              {pitch.acts.map((act) => (
                <div key={act.label} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <p className="text-[0.76rem] font-semibold text-white">{act.label}</p>
                  <p className="mt-1 text-[0.76rem] leading-relaxed text-[#b9b9ca]">{act.text}</p>
                </div>
              ))}
            </div>
            <h3 className="mt-4 text-[0.68rem] font-bold uppercase tracking-[0.14em] text-[#9a9ab0]">Five episode hooks</h3>
            <ol className="mt-2 space-y-1.5 text-[0.78rem] leading-relaxed text-[#c9c9d8]">
              {pitch.hooks.map((hook, index) => (
                <li key={hook}><span className="mr-2 font-mono text-[0.66rem] font-bold text-cyan-300">{index + 1}</span>{hook}</li>
              ))}
            </ol>
            <h3 className="mt-4 text-[0.68rem] font-bold uppercase tracking-[0.14em] text-[#9a9ab0]">Cast</h3>
            <ul className="mt-2 space-y-1.5 text-[0.78rem]">
              {pitch.cast.map((person) => (
                <li key={person.name}><b className="text-white">{person.name}</b> <span className="text-[#9a9ab0]">— {person.role}</span></li>
              ))}
            </ul>
            <h3 className="mt-4 text-[0.68rem] font-bold uppercase tracking-[0.14em] text-[#9a9ab0]">World rules</h3>
            <ul className="mt-2 space-y-1.5 text-[0.76rem] leading-relaxed text-[#c9c9d8]">
              {pitch.worldRules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
            <h3 className="mt-4 text-[0.68rem] font-bold uppercase tracking-[0.14em] text-[#9a9ab0]">Key-art prompt</h3>
            <p className="mt-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-[0.74rem] leading-relaxed text-[#b9b9ca]">{pitch.artPrompt}</p>
          </section>
        ) : (
          <div className="panel p-6">
            <Empty>Fill the idea and press Generate pitch. Your structured pitch appears here, with title options, a logline, three acts and five episode hooks.</Empty>
          </div>
        )}

        <section className="panel p-5">
          <SectionTitle>Saved pitches</SectionTitle>
          <ErrorText error={table.error} />
          <div className="space-y-2">
            {table.loading ? (
              <Loading />
            ) : table.items.length === 0 ? (
              <Empty>No saved pitches yet.</Empty>
            ) : (
              table.items.map((item) => (
                <div key={item.key} className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                  <button type="button" data-testid="creator-saved-item" className="min-w-0 flex-1 text-left" onClick={() => { setPitch(item.data); setNotice(`Opened saved pitch: ${item.data.titleOptions?.[0] ?? "pitch"}.`); setError(null); }}>
                    <span className="block truncate text-[0.82rem] font-semibold text-white">{item.data.titleOptions?.[0] ?? "Untitled pitch"}</span>
                    <span className="block truncate text-[0.66rem] text-[#8b8b9e]">{item.data.genre} · {item.data.tone} · {item.data.idea}</span>
                  </button>
                  <button type="button" data-testid="creator-saved-delete" className="btn btn-sm" onClick={() => void table.del(item.key).catch((e: unknown) => setError(e instanceof Error ? e.message : "Delete failed."))}>
                    Delete
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

/* ================================================================== */
/* 4. Power System Lab                                                 */
/* ================================================================== */

type Tier = { name: string; effect: string; limit: string };
type PowerStats = { power: number; cost: number; risk: number; versatility: number; growth: number; counterplay: number };
type PowerSystem = {
  name: string;
  source: string;
  cost: string;
  tiers: Tier[];
  rules: string;
  counters: string;
  weaknesses: string;
  stats: PowerStats;
  createdAt: string;
};

const STAT_LABELS: { key: keyof PowerStats; label: string; colour: string }[] = [
  { key: "power", label: "Power ceiling", colour: "#f472b6" },
  { key: "cost", label: "Cost / drain", colour: "#fbbf24" },
  { key: "risk", label: "Backfire risk", colour: "#fb7185" },
  { key: "versatility", label: "Versatility", colour: "#22d3ee" },
  { key: "growth", label: "Growth room", colour: "#a78bfa" },
  { key: "counterplay", label: "Counterplay", colour: "#34d399" },
];

function clampStat(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function segments(text: string): string[] {
  return text
    .split(/[.,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Transparent design aid: every number comes from counts, lengths and keyword checks below. */
function computeStats(input: { source: string; cost: string; tiers: Tier[]; rules: string; counters: string; weaknesses: string }): PowerStats {
  const lower = (s: string) => s.toLowerCase();
  const has = (s: string, words: string[]) => words.some((w) => lower(s).includes(w));
  const filled = input.tiers.filter((t) => t.name.trim() || t.effect.trim() || t.limit.trim());
  const limits = filled.filter((t) => t.limit.trim()).length;
  const power = clampStat(
    12 +
      filled.length * 15 +
      (has(input.source + " " + input.rules, ["sun", "star", "dragon", "time", "void", "soul", "gravity", "storm", "god"]) ? 12 : 0) +
      (has(input.tiers.map((t) => t.effect).join(" "), ["destroy", "erase", "control", "absolute", "instant"]) ? 13 : 0),
  );
  const cost = clampStat(
    8 +
      filled.length * 6 +
      (has(input.cost, ["life", "blood", "memory", "years", "pain", "sleep", "death", "name"]) ? 22 : 0) +
      Math.min(18, input.cost.trim().split(/\s+/).filter(Boolean).length * 2),
  );
  const risk = clampStat(
    5 +
      filled.length * 5 +
      (has(input.cost + " " + input.rules, ["death", "berserk", "lose control", "backfire", "curse", "sacrifice", "unstable"]) ? 22 : 0) +
      (input.weaknesses.trim() ? 0 : 12),
  );
  const versatility = clampStat(
    10 +
      filled.length * 8 +
      segments(input.rules).length * 4 +
      (filled.some((t) => /all|any|every|shape|copy|control|create|shift|time|space/i.test(t.effect)) ? 16 : 0),
  );
  const growth = clampStat(20 + Math.max(0, 5 - filled.length) * 11 + (has(input.rules, ["awaken", "evolve", "awakening", "training", "master", "stage"]) ? 14 : 0));
  const counterplay = clampStat(
    8 +
      (input.counters.trim() ? Math.min(32, 12 + segments(input.counters).length * 8) : 0) +
      (has(input.weaknesses, ["water", "fire", "seals", "range", "cooldown", "line of sight", "time", "mirror", "sound"]) ? 18 : 0) +
      Math.min(18, limits * 8),
  );
  return { power, cost, risk, versatility, growth, counterplay };
}

const EMPTY_TIER: Tier = { name: "", effect: "", limit: "" };

function PowerSystemLab() {
  const table = useTable<PowerSystem>("power-system-lab");
  const [name, setName] = useState("");
  const [source, setSource] = useState("");
  const [cost, setCost] = useState("");
  const [tiers, setTiers] = useState<Tier[]>([{ ...EMPTY_TIER }]);
  const [rules, setRules] = useState("");
  const [counters, setCounters] = useState("");
  const [weaknesses, setWeaknesses] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ai = useAi("power-system-lab");

  const stats = useMemo(() => computeStats({ source, cost, tiers, rules, counters, weaknesses }), [source, cost, tiers, rules, counters, weaknesses]);

  const setTier = (index: number, patch: Partial<Tier>) => {
    setTiers((prev) => prev.map((tier, i) => (i === index ? { ...tier, ...patch } : tier)));
  };

  const loadSystem = (system: PowerSystem) => {
    setName(system.name || "");
    setSource(system.source || "");
    setCost(system.cost || "");
    setTiers(system.tiers?.length ? system.tiers.map((t) => ({ name: t.name || "", effect: t.effect || "", limit: t.limit || "" })) : [{ ...EMPTY_TIER }]);
    setRules(system.rules || "");
    setCounters(system.counters || "");
    setWeaknesses(system.weaknesses || "");
    setNotice(`Opened "${system.name}".`);
    setError(null);
  };

  const reset = () => {
    setName("");
    setSource("");
    setCost("");
    setTiers([{ ...EMPTY_TIER }]);
    setRules("");
    setCounters("");
    setWeaknesses("");
    setNotice(null);
    setError(null);
  };

  const save = async () => {
    if (!name.trim()) {
      setError("Give the power system a name.");
      return;
    }
    const filled = tiers.filter((t) => t.name.trim() || t.effect.trim() || t.limit.trim());
    if (filled.length === 0) {
      setError("Fill at least one tier (name or effect).");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const record: PowerSystem = {
        name: name.trim().slice(0, 80),
        source: source.trim().slice(0, 120),
        cost: cost.trim().slice(0, 120),
        tiers: tiers.map((t) => ({ name: t.name.trim().slice(0, 80), effect: t.effect.trim().slice(0, 160), limit: t.limit.trim().slice(0, 160) })),
        rules: rules.trim().slice(0, 500),
        counters: counters.trim().slice(0, 500),
        weaknesses: weaknesses.trim().slice(0, 500),
        stats: computeStats({ source, cost, tiers, rules, counters, weaknesses }),
        createdAt: new Date().toISOString(),
      };
      const key = `power-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      await table.put(key, record);
      setNotice(`Saved "${record.name}" · power ${record.stats.power}/100, cost ${record.stats.cost}/100.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the system.");
    } finally {
      setBusy(false);
    }
  };

  const review = () => {
    if (!name.trim()) {
      setError("Name the system before asking for a review.");
      return;
    }
    setError(null);
    const prompt = [
      `Power system: ${name}`,
      `Source: ${source || "(not set)"}`,
      `Activation cost: ${cost || "(not set)"}`,
      `Tiers: ${tiers.filter((t) => t.name || t.effect).map((t, i) => `T${i + 1} ${t.name}: ${t.effect} (limit: ${t.limit || "none"})`).join("; ") || "(none)"}`,
      `Rules: ${rules || "(not set)"}`,
      `Counters: ${counters || "(not set)"}`,
      `Weaknesses: ${weaknesses || "(not set)"}`,
      "Give 2 balance strengths, 2 exploits a reader might find, and 1 rule that would close the biggest loophole.",
    ].join("\n");
    void ai.run("You are a game systems designer. Review fictional power systems for clarity, limits and loopholes. Keep it concrete.", prompt);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
      <section className="panel p-5">
        <SectionTitle>Design the system</SectionTitle>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Name">
              <input data-testid="power-name" className="input px-3 py-2" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Tide Script" />
            </Field>
            <Field label="Source">
              <input data-testid="power-source" className="input px-3 py-2" value={source} onChange={(e) => setSource(e.target.value)} placeholder="e.g. Moonlight on water" />
            </Field>
            <Field label="Activation cost">
              <input data-testid="power-cost" className="input px-3 py-2" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="e.g. Memories, years of sleep" />
            </Field>
          </div>
          <div>
            <p className="mb-1.5 text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-[#9a9ab0]">Tiers (up to 5)</p>
            <div className="space-y-2">
              {tiers.map((tier, index) => (
                <div key={index} className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[0.64rem] font-bold uppercase tracking-[0.12em] text-cyan-300">Tier {index + 1}</span>
                    {tiers.length > 1 ? (
                      <button type="button" data-testid={`power-remove-tier-${index}`} className="text-[0.66rem] text-[#8b8b9e] hover:text-white" onClick={() => setTiers((prev) => prev.filter((_, i) => i !== index))}>
                        Remove
                      </button>
                    ) : null}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <input data-testid={`power-tier-name-${index}`} className="input px-2.5 py-2" value={tier.name} onChange={(e) => setTier(index, { name: e.target.value })} placeholder="Tier name" aria-label={`Tier ${index + 1} name`} />
                    <input data-testid={`power-tier-effect-${index}`} className="input px-2.5 py-2" value={tier.effect} onChange={(e) => setTier(index, { effect: e.target.value })} placeholder="Effect" aria-label={`Tier ${index + 1} effect`} />
                    <input data-testid={`power-tier-limit-${index}`} className="input px-2.5 py-2" value={tier.limit} onChange={(e) => setTier(index, { limit: e.target.value })} placeholder="Limit / cooldown" aria-label={`Tier ${index + 1} limit`} />
                  </div>
                </div>
              ))}
            </div>
            {tiers.length < 5 ? (
              <button type="button" data-testid="power-add-tier-btn" className="btn btn-sm mt-2" onClick={() => setTiers((prev) => [...prev, { ...EMPTY_TIER }])}>
                Add tier
              </button>
            ) : null}
          </div>
          <Field label="Rules">
            <textarea data-testid="power-rules" className="input min-h-[70px] px-3 py-2" value={rules} onChange={(e) => setRules(e.target.value)} placeholder="Hard rules the system always follows." />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Counters">
              <textarea data-testid="power-counters" className="input min-h-[70px] px-3 py-2" value={counters} onChange={(e) => setCounters(e.target.value)} placeholder="How can an opponent fight back?" />
            </Field>
            <Field label="Weaknesses">
              <textarea data-testid="power-weaknesses" className="input min-h-[70px] px-3 py-2" value={weaknesses} onChange={(e) => setWeaknesses(e.target.value)} placeholder="Costs, blind spots, conditions that break it." />
            </Field>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" data-testid="power-save-btn" className="btn btn-primary btn-sm" onClick={() => void save()} disabled={busy}>
            {busy ? "Saving…" : "Save system"}
          </button>
          <button type="button" data-testid="power-ai-btn" className="btn btn-sm" onClick={review} disabled={ai.busy}>
            {ai.busy ? "Asking…" : "AI balance review"}
          </button>
          <button type="button" data-testid="power-reset-btn" className="btn btn-sm" onClick={reset}>
            Clear form
          </button>
        </div>
        <ErrorText error={error} testId="power-error" />
        <Notice text={notice} testId="power-notice" />
        <AiBox ai={ai} testId="power-ai-result" />
      </section>

      <aside className="space-y-5">
        <section className="panel p-5" data-testid="power-stats">
          <SectionTitle>Balance stats</SectionTitle>
          <div className="space-y-3">
            {STAT_LABELS.map((stat) => (
              <div key={stat.key}>
                <div className="flex items-center justify-between text-[0.74rem]">
                  <span className="text-[#c9c9d8]">{stat.label}</span>
                  <span className="font-mono font-bold text-white" data-testid={`power-stat-${stat.key}`}>{stats[stat.key]}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(2, stats[stat.key])}%`, background: stat.colour }} />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[0.64rem] leading-relaxed text-[#71728a]">
            Fixed formula: filled tiers, word counts and keyword checks (cost words, limits, counter words). It is a design aid, not a truth score.
          </p>
        </section>

        <section className="panel p-5">
          <SectionTitle>Saved systems</SectionTitle>
          <ErrorText error={table.error} />
          <div className="space-y-2">
            {table.loading ? (
              <Loading />
            ) : table.items.length === 0 ? (
              <Empty>No saved systems yet.</Empty>
            ) : (
              table.items.map((item) => (
                <div key={item.key} className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                  <button type="button" data-testid="power-saved-item" className="min-w-0 flex-1 text-left" onClick={() => loadSystem(item.data)}>
                    <span className="block truncate text-[0.82rem] font-semibold text-white">{item.data.name}</span>
                    <span className="block text-[0.66rem] text-[#8b8b9e]">
                      Power {item.data.stats?.power ?? "—"} · cost {item.data.stats?.cost ?? "—"} · {item.data.tiers?.length ?? 0} tiers
                    </span>
                  </button>
                  <button type="button" data-testid="power-saved-delete" className="btn btn-sm" onClick={() => void table.del(item.key).catch((e: unknown) => setError(e instanceof Error ? e.message : "Delete failed."))}>
                    Delete
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </aside>
    </div>
  );
}

/* ================================================================== */
/* 9. Debate Arena                                                     */
/* ================================================================== */

type DebateArg = { id: string; side: "A" | "B"; text: string; round: number };
type Debate = { topic: string; sideA: string; sideB: string; round: number; args: DebateArg[]; createdAt: string };

function localRubric(debate: Debate) {
  const wordsOf = (side: "A" | "B") =>
    debate.args.filter((arg) => arg.side === side).reduce((sum, arg) => sum + arg.text.trim().split(/\s+/).filter(Boolean).length, 0);
  const wordsA = wordsOf("A");
  const wordsB = wordsOf("B");
  const countA = debate.args.filter((arg) => arg.side === "A").length;
  const countB = debate.args.filter((arg) => arg.side === "B").length;
  const total = wordsA + wordsB;
  const shareA = total ? Math.round((wordsA / total) * 100) : 0;
  const shareB = total ? 100 - shareA : 0;
  const balance = total ? 100 - Math.abs(shareA - shareB) : 0;
  const leader = shareA === shareB ? "Tie" : shareA > shareB ? debate.sideA : debate.sideB;
  return { wordsA, wordsB, countA, countB, shareA, shareB, balance, leader };
}

function DebateArena() {
  const table = useTable<Debate>("debate-arena");
  const [topic, setTopic] = useState("");
  const [sideA, setSideA] = useState("");
  const [sideB, setSideB] = useState("");
  const [debate, setDebate] = useState<Debate | null>(null);
  const [draftKey, setDraftKey] = useState<string | null>(null);
  const [argText, setArgText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ai = useAi("debate-arena");

  const persist = async (next: Debate, key: string) => {
    setDebate(next);
    setDraftKey(key);
    await table.put(key, next);
  };

  const create = async () => {
    if (!topic.trim()) {
      setError("Write a debate topic first.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const next: Debate = {
        topic: topic.trim().slice(0, 140),
        sideA: sideA.trim().slice(0, 60) || "Side A",
        sideB: sideB.trim().slice(0, 60) || "Side B",
        round: 1,
        args: [],
        createdAt: new Date().toISOString(),
      };
      const key = `debate-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      await persist(next, key);
      setNotice(`Debate created: ${next.topic}. Round 1 is open.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create the debate.");
    } finally {
      setBusy(false);
    }
  };

  const addArg = async (side: "A" | "B") => {
    if (!debate || !draftKey) return;
    const text = argText.trim();
    if (!text) {
      setError("Write an argument before adding it.");
      return;
    }
    setError(null);
    setNotice(null);
    try {
      const next: Debate = {
        ...debate,
        args: [...debate.args, { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, side, text: text.slice(0, 500), round: debate.round }],
      };
      setArgText("");
      await persist(next, draftKey);
      setNotice(`Argument added for ${side === "A" ? next.sideA : next.sideB} (round ${next.round}).`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not add the argument.");
    }
  };

  const nextRound = async () => {
    if (!debate || !draftKey) return;
    try {
      await persist({ ...debate, round: debate.round + 1 }, draftKey);
      setNotice(`Round ${debate.round + 1} is open.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not change the round.");
    }
  };

  const judge = () => {
    if (!debate) {
      setError("Create a debate first.");
      return;
    }
    const a = debate.args.filter((arg) => arg.side === "A");
    const b = debate.args.filter((arg) => arg.side === "B");
    if (!a.length || !b.length) {
      setError("Add at least one argument on each side before asking the AI judge.");
      return;
    }
    setError(null);
    const prompt = [
      `Topic: ${debate.topic}`,
      `${debate.sideA} arguments:\n${a.map((x) => `- (R${x.round}) ${x.text}`).join("\n")}`,
      `${debate.sideB} arguments:\n${b.map((x) => `- (R${x.round}) ${x.text}`).join("\n")}`,
      "Judge only the arguments written here. Give: strongest point per side, the main weakness per side, and one winner with a one-line reason.",
    ].join("\n");
    void ai.run("You are an impartial debate judge for anime topics. Judge the arguments given, not your own fan opinion. Be brief and fair.", prompt);
  };

  const rubric = debate ? localRubric(debate) : null;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.25fr]">
      <section className="panel h-fit p-5">
        <SectionTitle>Start a debate</SectionTitle>
        <div className="space-y-3">
          <Field label="Topic">
            <input data-testid="debate-topic" className="input px-3 py-2" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Strategy beats raw power" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Side A label">
              <input data-testid="debate-side-a" className="input px-3 py-2" value={sideA} onChange={(e) => setSideA(e.target.value)} placeholder="e.g. Team strategy" />
            </Field>
            <Field label="Side B label">
              <input data-testid="debate-side-b" className="input px-3 py-2" value={sideB} onChange={(e) => setSideB(e.target.value)} placeholder="e.g. Team power" />
            </Field>
          </div>
          <button type="button" data-testid="debate-create-btn" className="btn btn-primary btn-sm" onClick={() => void create()} disabled={busy}>
            {busy ? "Creating…" : "Create debate"}
          </button>
        </div>
        <ErrorText error={error} testId="debate-error" />
        <Notice text={notice} testId="debate-notice" />
        <div className="mt-5">
          <SectionTitle>Saved debates</SectionTitle>
          <ErrorText error={table.error} />
          <div className="space-y-2">
            {table.loading ? (
              <Loading />
            ) : table.items.length === 0 ? (
              <Empty>No saved debates yet.</Empty>
            ) : (
              table.items.map((item) => (
                <div key={item.key} className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                  <button type="button" data-testid="debate-saved-item" className="min-w-0 flex-1 text-left" onClick={() => { setDebate(item.data); setDraftKey(item.key); setNotice(`Opened debate: ${item.data.topic}.`); setError(null); }}>
                    <span className="block truncate text-[0.82rem] font-semibold text-white">{item.data.topic}</span>
                    <span className="block text-[0.66rem] text-[#8b8b9e]">{item.data.args?.length ?? 0} arguments · round {item.data.round ?? 1}</span>
                  </button>
                  <button type="button" data-testid="debate-saved-delete" className="btn btn-sm" onClick={() => { void table.del(item.key).catch((e: unknown) => setError(e instanceof Error ? e.message : "Delete failed.")); if (draftKey === item.key) { setDraftKey(null); setDebate(null); } }}>
                    Delete
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      <div className="space-y-5">
        {debate && draftKey ? (
          <>
            <section className="panel p-5" data-testid="debate-arena">
              <p className="text-[0.62rem] font-bold uppercase tracking-[0.16em] text-[color:var(--t-accent-2)]" data-testid="debate-round">Round {debate.round}</p>
              <h2 className="display mt-1 text-2xl">{debate.topic}</h2>
              <div className="mt-2 flex flex-wrap gap-2 text-[0.72rem]">
                <span className="chip chip-accent">{debate.sideA}</span>
                <span className="text-[#71728a]">vs</span>
                <span className="chip">{debate.sideB}</span>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <input data-testid="debate-arg-input" className="input min-w-[220px] flex-1 px-3 py-2" value={argText} onChange={(e) => setArgText(e.target.value)} placeholder="Write an argument for the current round" onKeyDown={(e) => { if (e.key === "Enter") void addArg("A"); }} />
                <button type="button" data-testid="debate-add-a" className="btn btn-sm" onClick={() => void addArg("A")}>Add for {debate.sideA}</button>
                <button type="button" data-testid="debate-add-b" className="btn btn-sm" onClick={() => void addArg("B")}>Add for {debate.sideB}</button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" data-testid="debate-next-round-btn" className="btn btn-sm" onClick={() => void nextRound()}>Next round</button>
                <button type="button" data-testid="debate-judge-ai-btn" className="btn btn-sm" onClick={judge} disabled={ai.busy}>{ai.busy ? "Judging…" : "Judge with AI"}</button>
              </div>
              <AiBox ai={ai} testId="debate-judge-result" />
              <ul className="mt-4 space-y-2" data-testid="debate-args">
                {debate.args.length === 0 ? (
                  <li><Empty>No arguments yet. Round {debate.round} is open for both sides.</Empty></li>
                ) : (
                  debate.args.map((arg) => (
                    <li key={arg.id} data-testid="debate-arg-item" className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                      <p className="text-[0.62rem] font-bold uppercase tracking-[0.12em]" style={{ color: arg.side === "A" ? "#67e8f9" : "#f9a8d4" }}>
                        {arg.side === "A" ? debate.sideA : debate.sideB} · round {arg.round}
                      </p>
                      <p className="mt-1 text-[0.8rem] leading-relaxed text-[#d6d6e4]">{arg.text}</p>
                    </li>
                  ))
                )}
              </ul>
            </section>

            {rubric ? (
              <section className="panel p-5" data-testid="debate-rubric">
                <SectionTitle>Local rubric · not AI</SectionTitle>
                <div className="grid gap-3 text-[0.76rem] sm:grid-cols-3">
                  <div><p className="text-[#8b8b9e]">{debate.sideA}</p><p className="font-semibold text-white">{rubric.countA} args · {rubric.wordsA} words · {rubric.shareA}% share</p></div>
                  <div><p className="text-[#8b8b9e]">{debate.sideB}</p><p className="font-semibold text-white">{rubric.countB} args · {rubric.wordsB} words · {rubric.shareB}% share</p></div>
                  <div><p className="text-[#8b8b9e]">Balance</p><p className="font-semibold text-white">{rubric.balance}/100 · {rubric.leader === "Tie" ? "level" : `${rubric.leader} leads on word share`}</p></div>
                </div>
                <p className="mt-2 text-[0.64rem] leading-relaxed text-[#71728a]">
                  This rubric only counts arguments and words. It does not understand the quality of an argument. It is shown as a plain fallback, never labelled as AI.
                </p>
              </section>
            ) : null}
          </>
        ) : (
          <div className="panel p-6">
            <Empty>Create a debate on the left or open a saved one. Rounds, arguments and an optional AI judge appear here.</Empty>
          </div>
        )}
      </div>
    </div>
  );
}

/* ================================================================== */
/* export                                                              */
/* ================================================================== */

export function CreateApp({ slug }: { slug: "theory-lab" | "creator-studio" | "power-system-lab" | "debate-arena" }) {
  return (
    <LabShell slug={slug}>
      {slug === "theory-lab" ? <TheoryLab /> : null}
      {slug === "creator-studio" ? <CreatorStudio /> : null}
      {slug === "power-system-lab" ? <PowerSystemLab /> : null}
      {slug === "debate-arena" ? <DebateArena /> : null}
    </LabShell>
  );
}
