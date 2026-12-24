"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Empty,
  ErrorText,
  Field,
  LabShell,
  Loading,
  Notice,
  SectionTitle,
  fmtClock,
  useTable,
} from "./common";

/* ================================================================== */
/* 8. Challenge Arcade                                                 */
/* ================================================================== */

type QuizQuestion = { id: string; kind: "synopsis" | "year" | "genre"; prompt: string; options: string[]; answer: number; note: string };
type QuizRound = { ok: true; source: string; dailySeed: string; generatedAt: string; questions: QuizQuestion[] };
type QuizRecord = { best: number; played: number };

function ChallengeArcade() {
  const table = useTable<QuizRecord>("challenge-arcade");
  const [round, setRound] = useState<QuizRound | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [finished, setFinished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const startedAt = useRef(0);

  const record = table.items.find((item) => item.key === "best")?.data ?? null;

  useEffect(() => {
    if (!round || finished) return;
    const timer = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt.current) / 1000));
    }, 500);
    return () => clearInterval(timer);
  }, [round, finished]);

  const loadRound = async () => {
    setLoading(true);
    setError(null);
    setRound(null);
    setFinished(false);
    try {
      const res = await fetch("/api/labs/quiz", { cache: "no-store" });
      const data = (await res.json().catch(() => null)) as (QuizRound & { error?: string }) | null;
      if (!res.ok || !data || !data.ok) throw new Error(data?.error || "Could not load quiz questions.");
      setRound(data);
      setIndex(0);
      setSelected(null);
      setScore(0);
      setStreak(0);
      setElapsed(0);
      startedAt.current = Date.now();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load quiz questions.");
    } finally {
      setLoading(false);
    }
  };

  const answer = (option: number) => {
    if (!round || selected !== null || finished) return;
    setSelected(option);
    if (option === round.questions[index].answer) {
      setScore((value) => value + 1);
      setStreak((value) => value + 1);
    } else {
      setStreak(0);
    }
  };

  const next = async () => {
    if (!round) return;
    if (index + 1 < round.questions.length) {
      setIndex((value) => value + 1);
      setSelected(null);
      return;
    }
    setFinished(true);
    setBusy(true);
    try {
      const prevBest = Number(record?.best ?? 0);
      const prevPlayed = Number(record?.played ?? 0);
      await table.put("best", { best: Math.max(prevBest, score), played: prevPlayed + 1 });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save your score.");
    } finally {
      setBusy(false);
    }
  };

  const question = round && !finished ? round.questions[index] : null;
  const total = round?.questions.length ?? 5;

  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
      <section className="panel p-5">
        <SectionTitle
          right={
            <span className="flex flex-wrap gap-2">
              <span className="chip" data-testid="quiz-timer">{fmtClock(elapsed)}</span>
              <span className="chip chip-accent" data-testid="quiz-score">Score {score}/{total}</span>
            </span>
          }
        >
          Real AniList quiz round
        </SectionTitle>

        {!round && !loading ? (
          <div>
            <Empty>
              Five questions are built from real AniList popular titles: a synopsis, a first-air year or a listed genre. Each round takes under a minute.
            </Empty>
            <button type="button" data-testid="quiz-start-btn" className="btn btn-primary btn-sm mt-3" onClick={() => void loadRound()}>
              Start 5-question round
            </button>
          </div>
        ) : null}
        {loading ? <Loading label="Building five questions from AniList…" /> : null}
        <ErrorText error={error} testId="quiz-error" />
        {round && question ? (
          <div data-testid="quiz-play">
            <p className="mt-2 text-[0.64rem] font-bold uppercase tracking-[0.14em] text-[#8b8b9e]">
              Question {index + 1} / {total} · {question.kind}
            </p>
            <p data-testid="quiz-question" className="mt-2 whitespace-pre-wrap text-[0.95rem] font-medium leading-relaxed text-white">
              {question.prompt}
            </p>
            <div className="mt-4 grid gap-2">
              {question.options.map((option, optionIndex) => {
                const isPicked = selected === optionIndex;
                const isCorrect = question.answer === optionIndex;
                const showState = selected !== null && (isPicked || isCorrect);
                return (
                  <button
                    key={`${question.id}-${optionIndex}`}
                    type="button"
                    data-testid={`quiz-option-${optionIndex}`}
                    className="rounded-xl border px-3.5 py-2.5 text-left text-[0.84rem] transition disabled:cursor-default"
                    style={{
                      borderColor: showState ? (isCorrect ? "rgba(52,211,153,0.7)" : "rgba(251,113,133,0.7)") : "rgba(255,255,255,0.1)",
                      background: showState ? (isCorrect ? "rgba(52,211,153,0.12)" : "rgba(251,113,133,0.1)") : "rgba(255,255,255,0.03)",
                      color: "#ececf5",
                    }}
                    disabled={selected !== null}
                    onClick={() => answer(optionIndex)}
                  >
                    <span className="mr-2 font-mono text-[0.68rem] font-bold text-[#8b8b9e]">{String.fromCharCode(65 + optionIndex)}</span>
                    {option}
                  </button>
                );
              })}
            </div>
            {selected !== null ? (
              <div className="mt-3">
                <p data-testid="quiz-feedback" className="text-[0.82rem] font-semibold" style={{ color: selected === question.answer ? "#6ee7b7" : "#fda4af" }}>
                  {selected === question.answer ? "Correct." : `Not quite. The answer is ${question.options[question.answer]}.`}
                </p>
                <p className="mt-1 text-[0.72rem] leading-relaxed text-[#9a9ab0]">{question.note}</p>
                <button type="button" data-testid="quiz-next-btn" className="btn btn-primary btn-sm mt-3" onClick={() => void next()} disabled={busy}>
                  {index + 1 < total ? "Next question" : busy ? "Saving…" : "Finish round"}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
        {round && finished ? (
          <div data-testid="quiz-summary">
            <p className="text-[0.64rem] font-bold uppercase tracking-[0.14em] text-emerald-300">Round complete</p>
            <p className="display mt-1 text-3xl">{score}/{total} correct</p>
            <p className="mt-1 text-[0.78rem] text-[#9a9ab0]">Time: {fmtClock(elapsed)} · daily seed {round.dailySeed}</p>
            <button type="button" data-testid="quiz-again-btn" className="btn btn-primary btn-sm mt-3" onClick={() => void loadRound()}>
              Play another round
            </button>
          </div>
        ) : null}
      </section>

      <aside className="panel h-fit p-5">
        <SectionTitle>Your arcade record</SectionTitle>
        <p data-testid="quiz-best" className="text-lg font-bold text-white">
          {record ? `Best ${record.best}/5` : "No finished rounds yet"}
        </p>
        <p className="mt-1 text-[0.72rem] text-[#8b8b9e]">{record ? `${record.played} round${record.played === 1 ? "" : "s"} finished` : "Finish a round to record a score."}</p>
        {round ? (
          <p className="mt-3 text-[0.68rem] leading-relaxed text-[#71728a]">
            Source: {round.source}. Daily seed {round.dailySeed}; questions refresh about every 10 minutes. Streak this round: {streak}.
          </p>
        ) : (
          <p className="mt-3 text-[0.68rem] leading-relaxed text-[#71728a]">
            Questions come from real AniList popular titles. Best scores are stored on your Miraveil account.
          </p>
        )}
        <ErrorText error={table.error} />
      </aside>
    </div>
  );
}

/* ================================================================== */
/* 10. Personality Lab                                                 */
/* ================================================================== */

type Axis = "energy" | "logic" | "empathy" | "chaos";
type POption = { label: string; scores: Partial<Record<Axis, number>> };
type PQuestion = { text: string; options: POption[] };
type AxisScores = Record<Axis, number>;

const AXIS_META: Record<Axis, { label: string; colour: string; blurb: string }> = {
  energy: { label: "Energy", colour: "#fbbf24", blurb: "how much momentum you bring to a watch session" },
  logic: { label: "Logic", colour: "#22d3ee", blurb: "how much you enjoy structure, rules and analysis" },
  empathy: { label: "Empathy", colour: "#f472b6", blurb: "how much you focus on characters and feelings" },
  chaos: { label: "Chaos", colour: "#a78bfa", blurb: "how much you enjoy surprises and wild swings" },
};

const PERSONALITY_QUESTIONS: PQuestion[] = [
  {
    text: "A new season drops tonight. What do you do first?",
    options: [
      { label: "Watch three episodes back to back", scores: { energy: 3, chaos: 1 } },
      { label: "Check the studio, staff and episode count", scores: { logic: 3, energy: 1 } },
      { label: "Ask the group chat who is watching", scores: { empathy: 3, energy: 1 } },
      { label: "Pick the weirdest title on the list", scores: { chaos: 3, empathy: 1 } },
    ],
  },
  {
    text: "Your favourite character makes a terrible choice. You…",
    options: [
      { label: "Yell at the screen and keep watching", scores: { energy: 3, empathy: 1 } },
      { label: "Open a notes file to map their reasons", scores: { logic: 3, chaos: 1 } },
      { label: "Feel sad for them and write a long post", scores: { empathy: 3, logic: 1 } },
      { label: "Immediately draft a theory that it was planned", scores: { chaos: 3, logic: 1 } },
    ],
  },
  {
    text: "How do you pick an anime for a rainy evening?",
    options: [
      { label: "Whatever has the most episodes to binge", scores: { energy: 3, logic: 1 } },
      { label: "A tight mystery with a clever plot", scores: { logic: 3, chaos: 1 } },
      { label: "A soft slice of life with good characters", scores: { empathy: 3, energy: 1 } },
      { label: "Something with a strange premise", scores: { chaos: 3, energy: 1 } },
    ],
  },
  {
    text: "In a watch party, your role is…",
    options: [
      { label: "Calling the next episode before anyone else", scores: { energy: 3, chaos: 1 } },
      { label: "Tracking plot threads and timelines", scores: { logic: 3, energy: 1 } },
      { label: "Checking that everyone is having a good time", scores: { empathy: 3, logic: 1 } },
      { label: "Dropping unhinged predictions", scores: { chaos: 3, empathy: 1 } },
    ],
  },
  {
    text: "An opening theme is a banger. You…",
    options: [
      { label: "Learn the dance and the full lyrics", scores: { energy: 3, chaos: 1 } },
      { label: "Look up the composer and the arrangement", scores: { logic: 3, empathy: 1 } },
      { label: "Send it to a friend who needs it today", scores: { empathy: 3, energy: 1 } },
      { label: "Skip it once just to see who reacts", scores: { chaos: 3, logic: 1 } },
    ],
  },
  {
    text: "A filler episode appears in the middle of an arc. You…",
    options: [
      { label: "Watch it anyway, faster is better", scores: { energy: 3, empathy: 1 } },
      { label: "Check a guide to see whether it matters", scores: { logic: 3, energy: 1 } },
      { label: "Enjoy the quiet character moments", scores: { empathy: 3, chaos: 1 } },
      { label: "Hope something completely random happens", scores: { chaos: 3, energy: 1 } },
    ],
  },
  {
    text: "Your ideal anime ending is…",
    options: [
      { label: "A big final battle with everyone giving their all", scores: { energy: 3, logic: 1 } },
      { label: "Every clue paid off and every rule respected", scores: { logic: 3, empathy: 1 } },
      { label: "The cast finally sitting down to eat together", scores: { empathy: 3, energy: 1 } },
      { label: "A bold, strange twist that re-colours the series", scores: { chaos: 3, logic: 1 } },
    ],
  },
  {
    text: "How do you take episode notes?",
    options: [
      { label: "I do not — I just watch", scores: { energy: 3, chaos: 1 } },
      { label: "Timestamps and a structured list", scores: { logic: 3, energy: 1 } },
      { label: "Quotes that made me feel something", scores: { empathy: 3, logic: 1 } },
      { label: "Three contradictory theories in a row", scores: { chaos: 3, empathy: 1 } },
    ],
  },
  {
    text: "A friend asks what to watch next. You recommend…",
    options: [
      { label: "A long-running action series to marathon", scores: { energy: 3, logic: 1 } },
      { label: "A mystery you can pause and solve together", scores: { logic: 3, chaos: 1 } },
      { label: "The show that helped you through a hard week", scores: { empathy: 3, energy: 1 } },
      { label: "The one nobody has heard of", scores: { chaos: 3, empathy: 1 } },
    ],
  },
  {
    text: "When a fight scene starts, you watch…",
    options: [
      { label: "For the animation and the impact frames", scores: { energy: 3, chaos: 1 } },
      { label: "To see whether the power rules hold up", scores: { logic: 3, energy: 1 } },
      { label: "For what the characters are fighting for", scores: { empathy: 3, logic: 1 } },
      { label: "For the most chaotic possible outcome", scores: { chaos: 3, energy: 1 } },
    ],
  },
  {
    text: "You finish a series at 2 a.m. Your next move?",
    options: [
      { label: "Start another one immediately", scores: { energy: 3, chaos: 1 } },
      { label: "Rate it and update my list", scores: { logic: 3, empathy: 1 } },
      { label: "Message a friend who has seen it", scores: { empathy: 3, energy: 1 } },
      { label: "Read wild fan theories until sunrise", scores: { chaos: 3, logic: 1 } },
    ],
  },
  {
    text: "Which superpower would you pick for a story?",
    options: [
      { label: "Speed and momentum", scores: { energy: 3, chaos: 1 } },
      { label: "Perfect analysis and recall", scores: { logic: 3, energy: 1 } },
      { label: "Reading what people truly feel", scores: { empathy: 3, logic: 1 } },
      { label: "Random chance magic", scores: { chaos: 3, empathy: 1 } },
    ],
  },
];

const ARCHETYPES: Record<string, { name: string; blurb: string }> = {
  "energy+logic": { name: "The Tactician", blurb: "You bring momentum and a plan. You want the fight to be exciting and the rules to make sense." },
  "energy+chaos": { name: "The Binge Runner", blurb: "One more episode is never one more episode. You follow the thrill and love a wild swing." },
  "energy+empathy": { name: "The Watch-Party Host", blurb: "You carry the room. You want everyone excited, included and yelling at the screen together." },
  "logic+energy": { name: "The Arc Analyst", blurb: "You track every thread and still want the big finish. Notes open, timer running." },
  "logic+empathy": { name: "The Lore Analyst", blurb: "You read characters like a case file. Structure and feeling both matter to you." },
  "logic+chaos": { name: "The Theory Gremlin", blurb: "You build careful theories with impossible conclusions, then defend them with timestamps." },
  "empathy+energy": { name: "The Fan-Circle Heart", blurb: "You remember how every episode made you feel, and you bring your friends along." },
  "empathy+logic": { name: "The Character Reader", blurb: "You notice motives before the story explains them, and you keep receipts." },
  "empathy+chaos": { name: "The Mood Curator", blurb: "You follow feeling and surprise in equal measure. The playlist is as important as the plot." },
  "chaos+energy": { name: "The Midnight Marathoner", blurb: "Zero plan, maximum momentum. Sleep is a later problem." },
  "chaos+logic": { name: "The Rewatch Detective", blurb: "You love a twist you can reconstruct on the second pass, clue by clue." },
  "chaos+empathy": { name: "The Wildcard Shipper", blurb: "You follow chemistry and chaos, and you will write the essay about it." },
};

type PersonalityResult = { archetype: string; blurb: string; shares: AxisScores; createdAt: string };

function personalityResult(points: AxisScores): { archetype: string; blurb: string; shares: AxisScores } {
  const total = (Object.values(points) as number[]).reduce((sum, n) => sum + n, 0) || 1;
  const shares = {
    energy: Math.round((points.energy / total) * 100),
    logic: Math.round((points.logic / total) * 100),
    empathy: Math.round((points.empathy / total) * 100),
    chaos: Math.round((points.chaos / total) * 100),
  };
  const order = (Object.keys(points) as Axis[]).sort((a, b) => points[b] - points[a]);
  const key = `${order[0]}+${order[1]}`;
  const archetype = ARCHETYPES[key] ?? { name: "The Free Watcher", blurb: "You blend all four habits and follow whatever the story needs." };
  return { archetype: archetype.name, blurb: archetype.blurb, shares };
}

function PersonalityLab() {
  const table = useTable<PersonalityResult>("personality-lab");
  const [active, setActive] = useState(false);
  const [index, setIndex] = useState(0);
  const [points, setPoints] = useState<AxisScores>({ energy: 0, logic: 0, empathy: 0, chaos: 0 });
  const [result, setResult] = useState<PersonalityResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = () => {
    setActive(true);
    setIndex(0);
    setPoints({ energy: 0, logic: 0, empathy: 0, chaos: 0 });
    setResult(null);
    setError(null);
  };

  const choose = async (option: POption) => {
    const nextPoints: AxisScores = {
      energy: points.energy + (option.scores.energy ?? 0),
      logic: points.logic + (option.scores.logic ?? 0),
      empathy: points.empathy + (option.scores.empathy ?? 0),
      chaos: points.chaos + (option.scores.chaos ?? 0),
    };
    setPoints(nextPoints);
    if (index + 1 < PERSONALITY_QUESTIONS.length) {
      setIndex(index + 1);
      return;
    }
    const computed = personalityResult(nextPoints);
    const record: PersonalityResult = { ...computed, createdAt: new Date().toISOString() };
    setResult(record);
    setActive(false);
    try {
      await table.put(`result-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, record);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The result could not be saved to your account.");
    }
  };

  const question = active ? PERSONALITY_QUESTIONS[index] : null;

  return (
    <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
      <section className="panel p-5">
        {!active && !result ? (
          <div>
            <SectionTitle>Twelve questions, four axes</SectionTitle>
            <p className="text-[0.8rem] leading-relaxed text-[#9a9ab0]">
              Each answer adds points to energy, logic, empathy or chaos. The result shows the share of points for each axis and one watch archetype from the top two. It is a light quiz, not a clinical test.
            </p>
            <button type="button" data-testid="personality-start-btn" className="btn btn-primary btn-sm mt-4" onClick={start}>
              Start quiz
            </button>
          </div>
        ) : null}
        {question ? (
          <div data-testid="personality-play">
            <p className="text-[0.64rem] font-bold uppercase tracking-[0.14em] text-[#8b8b9e]">
              Question {index + 1} / {PERSONALITY_QUESTIONS.length}
            </p>
            <p data-testid="personality-question" className="mt-2 text-[1rem] font-medium leading-relaxed text-white">{question.text}</p>
            <div className="mt-4 grid gap-2">
              {question.options.map((option, optionIndex) => (
                <button
                  key={option.label}
                  type="button"
                  data-testid={`personality-option-${optionIndex}`}
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-left text-[0.84rem] text-[#ececf5] transition hover:border-cyan-300/50 hover:bg-cyan-400/[0.07]"
                  onClick={() => void choose(option)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-fuchsia-400 to-cyan-300" style={{ width: `${((index + 1) / PERSONALITY_QUESTIONS.length) * 100}%` }} />
            </div>
          </div>
        ) : null}
        {result ? (
          <div data-testid="personality-result">
            <p className="text-[0.64rem] font-bold uppercase tracking-[0.14em] text-[color:var(--t-accent-2)]">Your watch archetype</p>
            <h2 className="display mt-1 text-3xl">{result.archetype}</h2>
            <p className="mt-2 text-[0.84rem] leading-relaxed text-[#c9c9d8]">{result.blurb}</p>
            <div className="mt-4 space-y-3">
              {(Object.keys(AXIS_META) as Axis[]).map((axis) => (
                <div key={axis}>
                  <div className="flex items-center justify-between text-[0.76rem]">
                    <span className="text-[#d6d6e4]">{AXIS_META[axis].label}</span>
                    <span className="font-mono font-bold text-white" data-testid={`personality-axis-${axis}`}>{result.shares[axis]}%</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full" style={{ width: `${Math.max(2, result.shares[axis])}%`, background: AXIS_META[axis].colour }} />
                  </div>
                  <p className="mt-1 text-[0.64rem] text-[#71728a]">{AXIS_META[axis].blurb}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" data-testid="personality-restart-btn" className="btn btn-primary btn-sm" onClick={start}>Take it again</button>
            </div>
            <ErrorText error={error} testId="personality-error" />
          </div>
        ) : null}
      </section>

      <aside className="panel h-fit p-5">
        <SectionTitle>Saved results</SectionTitle>
        <ErrorText error={table.error} />
        <div className="space-y-2">
          {table.loading ? (
            <Loading />
          ) : table.items.length === 0 ? (
            <Empty>No results yet. Finish the quiz and your result is saved here.</Empty>
          ) : (
            table.items.map((item) => (
              <div key={item.key} data-testid="personality-history-item" className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <p className="text-[0.8rem] font-semibold text-white">{item.data.archetype}</p>
                <p className="text-[0.64rem] text-[#8b8b9e]">
                  E {item.data.shares.energy}% · L {item.data.shares.logic}% · Em {item.data.shares.empathy}% · C {item.data.shares.chaos}%
                </p>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}

/* ================================================================== */
/* 13. World Simulator                                                 */
/* ================================================================== */

type SimDistrict = "neon-downtown" | "sakura-district" | "rooftop-loft" | "aetherveil";
type SimPoint = { hour: number; visitors: number; revenue: number; mood: number; energy: number };
type SimDay = { day: number; weather: string; points: SimPoint[]; totalVisitors: number; revenue: number; avgMood: number; endEnergy: number; events: string[] };
type SimScenario = { name: string; seed: string; district: SimDistrict; days: number; summary: string; savedAt: string };

const SIM_DISTRICTS: { id: SimDistrict; name: string; base: number; spend: number; hours: string; flavour: string[] }[] = [
  {
    id: "neon-downtown",
    name: "Neon Downtown",
    base: 150,
    spend: 34,
    hours: "Peak 19:00–23:00 · Loop Line crowd",
    flavour: ["Loop Line train drops a crowd at Center Crossing", "Rain pushes visitors under the awnings", "Neon Arcade tournament runs late", "Midnight Ramen sells out of broth"],
  },
  {
    id: "sakura-district",
    name: "Sakura District",
    base: 105,
    spend: 26,
    hours: "Peak 11:00–17:00 · lantern lane",
    flavour: ["Dango stall gets a lunch queue", "Tea house fills after the breeze drops", "Petals drift over the vermilion bridge", "Omikuji shrine draws a long line"],
  },
  {
    id: "rooftop-loft",
    name: "Rooftop Loft",
    base: 64,
    spend: 42,
    hours: "Peak 18:00–01:00 · skyline view",
    flavour: ["String lights come on across the terrace", "Telescope queue grows after dark", "Loft kitchen runs a late supper", "Pool reflections pull people outside"],
  },
  {
    id: "aetherveil",
    name: "Aetherveil",
    base: 170,
    spend: 38,
    hours: "Peak 17:00–22:00 · sky terrace",
    flavour: ["The ASV-9 draws a crowd by the terrace rail", "Dropships cross the Aether Ring at sunset", "Cast Hall photos fill the evening queue", "Night Market Ramen sells out before the maglev passes"],
  },
];

const SIM_WEATHER = [
  { name: "Clear night", visitors: 1.0, spend: 1.0, mood: 4 },
  { name: "Light rain", visitors: 0.82, spend: 0.94, mood: -2 },
  { name: "Heavy rain", visitors: 0.58, spend: 0.86, mood: -6 },
  { name: "Festival night", visitors: 1.28, spend: 1.16, mood: 8 },
  { name: "Cool breeze", visitors: 1.06, spend: 1.0, mood: 2 },
];

function simHash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function simRng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampNum(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function simulate(seedText: string, districtId: SimDistrict, days: number): SimDay[] {
  const district = SIM_DISTRICTS.find((d) => d.id === districtId) ?? SIM_DISTRICTS[0];
  const cleanSeed = seedText.trim() || "miraveil";
  const out: SimDay[] = [];
  for (let day = 1; day <= Math.max(0, Math.min(7, days)); day += 1) {
    const rng = simRng(simHash(`${cleanSeed}|${districtId}|day-${day}`));
    const weather = SIM_WEATHER[Math.floor(rng() * SIM_WEATHER.length)];
    const points: SimPoint[] = [];
    let visitorsTotal = 0;
    let revenueTotal = 0;
    let moodSum = 0;
    for (let hour = 0; hour < 24; hour += 1) {
      // Daily rhythm: quiet at dawn, busy in the evening.
      const wave = 0.35 + 0.65 * Math.pow(Math.sin(((hour - 4) / 24) * Math.PI), 2);
      const evening = hour >= 18 && hour <= 23 ? 1.15 : 1;
      const visitors = Math.max(0, Math.round(district.base * weather.visitors * wave * evening * (0.86 + rng() * 0.28)));
      const spend = district.spend * weather.spend * (0.85 + rng() * 0.35);
      const revenue = Math.round(visitors * spend);
      const mood = Math.round(clampNum(52 + weather.mood + rng() * 22 - (visitors > district.base * 1.05 ? 4 : 0), 0, 100));
      const energy = Math.round(clampNum(100 - hour * (2.6 + weather.visitors * 0.8) - rng() * 6, 0, 100));
      points.push({ hour, visitors, revenue, mood, energy });
      visitorsTotal += visitors;
      revenueTotal += revenue;
      moodSum += mood;
    }
    const eventCount = 2 + Math.floor(rng() * 3);
    const events: string[] = [];
    for (let i = 0; i < eventCount; i += 1) {
      const flavour = district.flavour[Math.floor(rng() * district.flavour.length)];
      const hour = 8 + Math.floor(rng() * 15);
      events.push(`${String(hour).padStart(2, "0")}:00 — ${flavour}`);
    }
    events.sort();
    out.push({
      day,
      weather: weather.name,
      points,
      totalVisitors: visitorsTotal,
      revenue: revenueTotal,
      avgMood: Math.round(moodSum / points.length),
      endEnergy: points[points.length - 1].energy,
      events,
    });
  }
  return out;
}

function WorldSimulator() {
  const table = useTable<SimScenario>("world-simulator");
  const [seed, setSeed] = useState("miraveil");
  const [district, setDistrict] = useState<SimDistrict>("neon-downtown");
  const [days, setDays] = useState(0);
  const [auto, setAuto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveName, setSaveName] = useState("");
  const [busy, setBusy] = useState(false);

  const simulated = useMemo(() => simulate(seed, district, days), [seed, district, days]);
  const today = simulated[simulated.length - 1] ?? null;
  const selectedDistrict = SIM_DISTRICTS.find((d) => d.id === district) ?? SIM_DISTRICTS[0];

  useEffect(() => {
    if (!auto) return;
    if (days >= 7) {
      setAuto(false);
      return;
    }
    const timer = setTimeout(() => setDays((value) => Math.min(7, value + 1)), 650);
    return () => clearTimeout(timer);
  }, [auto, days]);

  const reset = () => {
    setAuto(false);
    setDays(0);
    setNotice(null);
    setError(null);
  };

  const save = async () => {
    if (!today) {
      setError("Run at least one simulated day first.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const record: SimScenario = {
        name: saveName.trim().slice(0, 60) || `${selectedDistrict.name} · seed ${seed.trim() || "miraveil"}`,
        seed: seed.trim() || "miraveil",
        district,
        days,
        summary: `Day ${today.day} · ${today.weather} · ${today.totalVisitors} visitors · ¥${today.revenue.toLocaleString()} · mood ${today.avgMood}%`,
        savedAt: new Date().toISOString(),
      };
      const key = `scenario-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      await table.put(key, record);
      setSaveName("");
      setNotice(`Scenario saved: ${record.name}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the scenario.");
    } finally {
      setBusy(false);
    }
  };

  const open = (scenario: SimScenario) => {
    setSeed(scenario.seed);
    setDistrict(scenario.district);
    setDays(Math.max(1, Math.min(7, scenario.days)));
    setAuto(false);
    setNotice(`Loaded scenario: ${scenario.name}.`);
    setError(null);
  };

  // Chart: visitors and mood on the latest day (0..24 hours).
  const chartPoints = today
    ? today.points.map((point, index) => {
        const x = 20 + (index / 23) * 440;
        const y = 120 - (point.visitors / Math.max(1, selectedDistrict.base * 1.5)) * 100;
        return `${x.toFixed(1)},${clampNum(y, 10, 125).toFixed(1)}`;
      })
    : [];
  const moodPoints = today
    ? today.points.map((point, index) => {
        const x = 20 + (index / 23) * 440;
        const y = 120 - (point.mood / 100) * 100;
        return `${x.toFixed(1)},${clampNum(y, 10, 125).toFixed(1)}`;
      })
    : [];

  return (
    <div className="grid gap-5 lg:grid-cols-[0.85fr_1.15fr]">
      <section className="panel p-5">
        <SectionTitle>Simulation setup</SectionTitle>
        <div className="space-y-3">
          <Field label="Seed" hint="The same seed and district always produce the same numbers.">
            <input data-testid="sim-seed" className="input px-3 py-2" value={seed} onChange={(e) => { setSeed(e.target.value); setDays(0); setAuto(false); }} placeholder="e.g. miraveil" />
          </Field>
          <Field label="District">
            <select data-testid="sim-district" className="input px-3 py-2" value={district} onChange={(e) => { setDistrict(e.target.value as SimDistrict); setDays(0); setAuto(false); }}>
              {SIM_DISTRICTS.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </Field>
          <p className="text-[0.68rem] leading-relaxed text-[#8b8b9e]">{selectedDistrict.hours}. Visitor base {selectedDistrict.base}/hour, average spend ¥{selectedDistrict.spend}. This is a simulation, not live player data.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" data-testid="sim-run-btn" className="btn btn-primary btn-sm" onClick={() => { setDays((value) => Math.min(7, value + 1)); setError(null); setNotice(null); }} disabled={days >= 7}>
              Run day
            </button>
            <button type="button" data-testid="sim-auto-btn" className="btn btn-sm" onClick={() => setAuto((value) => !value)} disabled={days >= 7}>
              {auto ? "Pause auto-run" : "Auto-run days"}
            </button>
            <button type="button" data-testid="sim-reset-btn" className="btn btn-sm" onClick={reset}>
              Reset
            </button>
          </div>
          <h3 className="text-[0.68rem] font-bold uppercase tracking-[0.14em] text-[#9a9ab0]">Save this scenario</h3>
          <div className="flex gap-2">
            <input data-testid="sim-save-name" className="input flex-1 px-3 py-2" value={saveName} onChange={(e) => setSaveName(e.target.value)} placeholder="Scenario name (optional)" />
            <button type="button" data-testid="sim-save-btn" className="btn btn-sm" onClick={() => void save()} disabled={busy || !today}>
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
        <ErrorText error={error} testId="sim-error" />
        <Notice text={notice} testId="sim-notice" />
        <div className="mt-5">
          <SectionTitle>Saved scenarios</SectionTitle>
          <ErrorText error={table.error} />
          <div className="space-y-2">
            {table.loading ? (
              <Loading />
            ) : table.items.length === 0 ? (
              <Empty>No saved scenarios yet.</Empty>
            ) : (
              table.items.map((item) => (
                <div key={item.key} className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                  <button type="button" data-testid="sim-saved-item" className="min-w-0 flex-1 text-left" onClick={() => open(item.data)}>
                    <span className="block truncate text-[0.8rem] font-semibold text-white">{item.data.name}</span>
                    <span className="block truncate text-[0.64rem] text-[#8b8b9e]">{item.data.summary}</span>
                  </button>
                  <button type="button" data-testid="sim-saved-delete" className="btn btn-sm" onClick={() => void table.del(item.key).catch((e: unknown) => setError(e instanceof Error ? e.message : "Delete failed."))}>
                    Delete
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      <div className="space-y-5">
        <section className="panel p-5">
          <SectionTitle right={<span className="chip chip-accent" data-testid="sim-day-count">Day {days}</span>}>
            Latest simulated day
          </SectionTitle>
          {today ? (
            <div data-testid="sim-stats">
              <p className="text-lg font-semibold text-white">
                Day {today.day} · {today.weather}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <p className="text-[0.62rem] uppercase tracking-[0.12em] text-[#8b8b9e]">Visitors</p>
                  <p className="mt-0.5 text-xl font-bold text-white">{today.totalVisitors.toLocaleString()}</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <p className="text-[0.62rem] uppercase tracking-[0.12em] text-[#8b8b9e]">Revenue</p>
                  <p className="mt-0.5 text-xl font-bold text-white">¥{today.revenue.toLocaleString()}</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <p className="text-[0.62rem] uppercase tracking-[0.12em] text-[#8b8b9e]">Avg mood</p>
                  <p className="mt-0.5 text-xl font-bold text-white">{today.avgMood}%</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <p className="text-[0.62rem] uppercase tracking-[0.12em] text-[#8b8b9e]">Energy left</p>
                  <p className="mt-0.5 text-xl font-bold text-white">{today.endEnergy}%</p>
                </div>
              </div>
              <svg data-testid="sim-chart" data-points={today.points.length} viewBox="0 0 480 140" className="mt-4 h-40 w-full rounded-xl border border-white/10 bg-black/25" role="img" aria-label="Hourly visitors and mood chart for the latest simulated day">
                <line x1="20" y1="120" x2="460" y2="120" stroke="rgba(255,255,255,0.15)" />
                <line x1="20" y1="10" x2="20" y2="120" stroke="rgba(255,255,255,0.15)" />
                <polyline fill="none" stroke="#22d3ee" strokeWidth="2.5" points={chartPoints.join(" ")} />
                <polyline fill="none" stroke="#f472b6" strokeWidth="2" strokeDasharray="4 3" points={moodPoints.join(" ")} />
              </svg>
              <p className="mt-1 text-[0.62rem] text-[#71728a]">Cyan line: hourly visitors. Pink dashed line: mood. X axis: 00:00 to 23:00.</p>
            </div>
          ) : (
            <Empty>Press Run day to simulate the first day for {selectedDistrict.name}. No real player data is used.</Empty>
          )}
        </section>
        <section className="panel p-5">
          <SectionTitle>Event log</SectionTitle>
          <div data-testid="sim-log" className="space-y-2">
            {simulated.length === 0 ? (
              <Empty>The event log fills as days are simulated.</Empty>
            ) : (
              [...simulated].reverse().flatMap((day) =>
                day.events.map((event) => (
                  <p key={`d${day.day}-${event}`} className="text-[0.76rem] leading-relaxed text-[#c9c9d8]">
                    <span className="mr-2 font-mono text-[0.66rem] font-bold text-cyan-300">D{day.day}</span>
                    {event}
                  </p>
                )),
              )
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

/* ================================================================== */
/* 16. Learning Academy                                                */
/* ================================================================== */

type AcademyQuizQuestion = { q: string; options: string[]; answer: number; why: string };
type AcademyLesson = { id: string; title: string; body: string[]; quiz: AcademyQuizQuestion[] };
type AcademyCourse = { id: string; title: string; blurb: string; glyph: string; accent: string; lessons: AcademyLesson[] };

const ACADEMY_COURSES: AcademyCourse[] = [
  {
    id: "anime-production",
    title: "Anime Production Basics",
    blurb: "How a series moves from a pitch to a finished episode.",
    glyph: "◈",
    accent: "#8b5cf6",
    lessons: [
      {
        id: "ap-1",
        title: "From pitch to storyboard",
        body: [
          "Before any frame is animated, a series needs a green light from a production committee: the group of companies that pays for it and shares the risk. The committee usually includes a publisher, a studio, a broadcaster and music companies.",
          "The series director and the screenwriter turn the source material into a script. Then storyboard artists draw every shot: camera angle, character movement, timing and dialogue. The storyboard is the real blueprint of an episode; if a scene works on paper, the animation team knows what to build.",
        ],
        quiz: [
          { q: "Who usually funds an anime production?", options: ["A single fan club", "A production committee of companies", "Only the streaming platform"], answer: 1, why: "A production committee shares the cost and the rights between several companies." },
          { q: "What is the main job of a storyboard?", options: ["Choosing the opening song", "Drawing every final frame", "Planning shots, timing and movement"], answer: 2, why: "Storyboards decide camera, acting and timing before animation starts." },
          { q: "Which role turns source material into the episode script?", options: ["Series director and screenwriter", "Voice actor", "Key animator"], answer: 0, why: "The director and screenwriter shape the script; animators later bring the shots to life." },
        ],
      },
      {
        id: "ap-2",
        title: "Key frames and in-betweens",
        body: [
          "Animation is built from drawings. A key animator draws the important poses: the start and end of a movement, the hit of a punch, the turn of a head. An animation director checks these drawings so characters stay on model.",
          "In-between animators then draw the frames between the key poses so the movement flows. A second can need eight, twelve or twenty-four drawings depending on the style. This is why limited animation often holds a beautiful drawing while the camera moves, and why a single cut can take a whole team.",
        ],
        quiz: [
          { q: "What does a key animator draw?", options: ["Only background paintings", "The important poses of a movement", "The final sound mix"], answer: 1, why: "Key poses define the movement; in-betweens fill the gaps." },
          { q: "Why do anime use held frames and camera moves?", options: ["Because animators forgot to draw", "To reduce the number of drawings while keeping impact", "Because sound does not work with full animation"], answer: 1, why: "Limited animation is a deliberate craft choice that saves drawings and adds style." },
          { q: "Who checks that characters stay on model?", options: ["The animation director", "The composer", "The marketing team"], answer: 0, why: "The animation director corrects drawings so characters stay consistent." },
        ],
      },
      {
        id: "ap-3",
        title: "Voice, sound and the final mix",
        body: [
          "Voice actors record dialogue in studio sessions, usually looking at near-final footage. In Japan, the voice is often recorded before the final animation so the animators can match mouth shapes to the performance. Sound effects and music are then layered on top.",
          "The final mix balances dialogue, music and effects. A good mix makes the quiet moments feel quiet and the big moments hit harder. After the mix, the episode is timed, subtitled for other regions and sent to broadcasters or streaming services.",
        ],
        quiz: [
          { q: "In Japanese anime production, voice dialogue is often recorded…", options: ["After the final mix", "Before the animation is fully finished", "Only after the series ends"], answer: 1, why: "Recordings often come before final animation so mouth movement can match the voice." },
          { q: "What does the final mix do?", options: ["Balances dialogue, music and sound effects", "Draws the backgrounds", "Writes the lyrics"], answer: 0, why: "The mix sets the levels so every layer can be heard clearly." },
          { q: "What happens after the final mix?", options: ["The episode is timed and delivered to broadcasters or streamers", "The storyboard is erased", "The script is rewritten"], answer: 0, why: "Timing and delivery come at the end of the pipeline." },
        ],
      },
    ],
  },
  {
    id: "japanese-starter",
    title: "Japanese Starter Phrases",
    blurb: "Useful polite phrases for anime fans and first trips.",
    glyph: "あ",
    accent: "#f472b6",
    lessons: [
      {
        id: "jp-1",
        title: "Greetings and politeness",
        body: [
          "Konnichiwa (こんにちは) means hello or good afternoon. Ohayou gozaimasu (おはようございます) is good morning in polite speech. Konbanwa (こんばんは) is good evening.",
          "Politeness is built into Japanese verbs. Adding desu (です) makes a sentence polite: watashi wa gakusei desu (私は学生です) means I am a student. When you thank someone, arigatou gozaimasu (ありがとうございます) is the safe polite form.",
        ],
        quiz: [
          { q: "What does こんばんは (konbanwa) mean?", options: ["Good morning", "Good evening", "Goodbye"], answer: 1, why: "Konbanwa is a greeting used in the evening." },
          { q: "Which word makes a sentence polite?", options: ["desu", "neko", "mizu"], answer: 0, why: "Desu is a polite copula that finishes many sentences." },
          { q: "Which phrase is the polite way to say thank you?", options: ["Ohayou", "Arigatou gozaimasu", "Konbanwa"], answer: 1, why: "Arigatou gozaimasu is the polite thank-you form." },
        ],
      },
      {
        id: "jp-2",
        title: "Ordering food and drinks",
        body: [
          "In a restaurant, sumimasen (すみません) gets a server's attention; it means excuse me or sorry. To ask for the menu, say menyuu o onegaishimasu (メニューをお願いします): menu, please.",
          "Kore o kudasai (これをください) means this one, please, and works well while pointing at a menu. If you want water, mizu o kudasai (水をください) is clear and polite. At the end, okaikei o onegaishimasu (お会計をお願いします) asks for the bill.",
        ],
        quiz: [
          { q: "Which phrase means 'excuse me' when calling a server?", options: ["Sumimasen", "Sayounara", "Oishii"], answer: 0, why: "Sumimasen is used to get attention politely." },
          { q: "How do you ask for this item, please?", options: ["Kore o kudasai", "Mizu o kudasai", "Okaikei o onegaishimasu"], answer: 0, why: "Kore o kudasai means 'this, please'." },
          { q: "What does okaikei o onegaishimasu mean?", options: ["Water, please", "The bill, please", "The menu, please"], answer: 1, why: "Okaikei is the bill or check." },
        ],
      },
      {
        id: "jp-3",
        title: "Asking for help",
        body: [
          "If you are lost, eigo o hanasemasu ka (英語を話せますか) asks: can you speak English? More gently, sumimasen, michi o machigaimashita (すみません、道を間違えました) means excuse me, I took the wrong way.",
          "A useful question is kore wa nan desu ka (これは何ですか): what is this? For meaning, nan to iu imi desu ka (何という意味ですか) asks what it means. Write these on a note if you are unsure of your pronunciation; people appreciate the effort.",
        ],
        quiz: [
          { q: "Which question asks 'What is this?'", options: ["Kore wa nan desu ka", "Mizu o kudasai", "Konbanwa"], answer: 0, why: "Kore wa nan desu ka literally asks 'this is what?'." },
          { q: "What does 英語を話せますか ask?", options: ["Is this a train?", "Can you speak English?", "Where is the station?"], answer: 1, why: "Eigo means English; hanasemasu ka asks whether someone can speak it." },
          { q: "Which word means 'meaning'?", options: ["imi", "michi", "mizu"], answer: 0, why: "Imi is meaning; michi is road and mizu is water." },
        ],
      },
    ],
  },
  {
    id: "editing-basics",
    title: "Video Editing Basics",
    blurb: "Practical cuts, sound and export choices that work.",
    glyph: "▶",
    accent: "#22d3ee",
    lessons: [
      {
        id: "ed-1",
        title: "Cuts that keep rhythm",
        body: [
          "A cut should happen when the viewer already has what they need from the shot. Cut on motion, on a line of dialogue or on a beat of the music; the edit feels natural because attention is already moving.",
          "If every shot lasts the same length, the edit feels flat. Vary shot length: quick cuts build energy, a longer hold lets a moment land. Watch your timeline with the sound off once to see whether the pictures alone tell the story.",
        ],
        quiz: [
          { q: "When is a cut usually least noticeable?", options: ["In the middle of a static pause", "On motion, dialogue or a music beat", "Only at the exact start of a shot"], answer: 1, why: "Cutting while attention is already moving hides the edit." },
          { q: "Why vary shot lengths?", options: ["To make every shot identical", "To control energy and give moments room", "To avoid using music"], answer: 1, why: "Short shots speed the pace; long holds let moments breathe." },
          { q: "What is a useful check for story clarity?", options: ["Watch with sound off", "Delete all transitions", "Export at the lowest quality"], answer: 0, why: "If the pictures read without sound, the story is clear." },
        ],
      },
      {
        id: "ed-2",
        title: "Sound first, then picture",
        body: [
          "Viewers forgive soft pictures more easily than bad sound. Keep speech around minus twelve to minus six decibels on the meter, and put music under it so dialogue stays clear. A quick volume dip in the music under speech is called ducking.",
          "Room tone is the quiet background sound of a place. Lay a little room tone under edits so the audio does not drop to dead silence between lines. Sudden silence sounds like a mistake; gentle background noise sounds natural.",
        ],
        quiz: [
          { q: "What is ducking?", options: ["Lowering music under speech", "Speeding up a clip", "Rotating a shot"], answer: 0, why: "Ducking lowers the music so dialogue stays clear." },
          { q: "Why add room tone under dialogue edits?", options: ["To hide dead silence", "To make speech louder than music", "To change the frame rate"], answer: 0, why: "Room tone keeps the background continuous and natural." },
          { q: "Which problem do viewers notice more easily?", options: ["Slightly soft picture", "Bad or uneven sound", "A slow transition"], answer: 1, why: "Audio problems break attention faster than mild picture softness." },
        ],
      },
      {
        id: "ed-3",
        title: "Export settings that make sense",
        body: [
          "Match the frame rate of your footage. Mixing thirty and sixty frames per second inside one timeline can cause stutter unless you convert the clip. For web video, H.264 in an MP4 container plays almost everywhere.",
          "Choose the size from where the video will be watched. A 1080p export is plenty for most social and web use. Keep the bitrate high enough for motion, and watch the export once from start to finish before you publish it.",
        ],
        quiz: [
          { q: "What happens if you mix 30 fps and 60 fps clips without converting?", options: ["Audio gets louder", "Movement can stutter", "The file becomes black and white"], answer: 1, why: "Different frame rates need conversion to play smoothly together." },
          { q: "Which format plays almost everywhere on the web?", options: ["H.264 video in MP4", "A random project file", "A raw screen recording"], answer: 0, why: "H.264 in MP4 is widely supported by browsers and devices." },
          { q: "What should you do before publishing an export?", options: ["Watch it once all the way through", "Delete the project file", "Change every cut again"], answer: 0, why: "A full watch-through catches export glitches before viewers do." },
        ],
      },
    ],
  },
  {
    id: "worldbuilding",
    title: "Worldbuilding Workshop",
    blurb: "Build a setting that creates stories instead of trivia.",
    glyph: "✦",
    accent: "#34d399",
    lessons: [
      {
        id: "wb-1",
        title: "Rules before places",
        body: [
          "A world becomes interesting when it has a rule that costs people something. Start with one hard rule: magic drains memory, the city floats only while its engine burns a rare fuel, or no one can lie inside the temple walls.",
          "Then ask who benefits from that rule and who pays for it. Places matter when they show the rule in action. A market that sells bottled memories tells the reader more than a page describing the economy.",
        ],
        quiz: [
          { q: "Where should worldbuilding often start?", options: ["With a long list of names", "With one hard rule that has a cost", "With a map and no people"], answer: 1, why: "A rule with a cost creates conflict and choices." },
          { q: "What makes a place feel meaningful?", options: ["It shows the world's rule in action", "It has the longest name", "It appears only in the appendix"], answer: 0, why: "Places are strongest when they reveal how the world works." },
          { q: "Why ask who pays for a rule?", options: ["It creates stakes and conflict", "It makes the map smaller", "It removes the need for characters"], answer: 0, why: "Cost and unfairness give characters something to struggle against." },
        ],
      },
      {
        id: "wb-2",
        title: "Factions and pressure",
        body: [
          "Factions are groups with the same goal and different ideas about how to reach it. Give each faction a real complaint and a real method; no group should be evil just for the plot. When two factions both have a point, the reader has to think.",
          "Pressure comes from time. A treaty expires in three days, a festival opens in one, or a storm arrives at dusk. A deadline turns a setting into a story because characters must choose before they are ready.",
        ],
        quiz: [
          { q: "What makes a faction feel real?", options: ["A real complaint and a method", "A scary name only", "Being pure evil with no reason"], answer: 0, why: "Credible goals and methods make factions interesting." },
          { q: "Why is a deadline useful in a story?", options: ["It forces choices before characters are ready", "It replaces the need for setting", "It stops all conflict"], answer: 0, why: "Time pressure turns background into decisions." },
          { q: "When is a conflict strongest?", options: ["When both sides have a fair point", "When one side has no reason at all", "When nobody wants anything"], answer: 0, why: "A fair point on both sides makes the choice harder." },
        ],
      },
      {
        id: "wb-3",
        title: "Showing a world through scenes",
        body: [
          "Do not open with a history lecture. Put a character in the middle of a normal task and let the world leak through details: how they pay, what they avoid, which words they use, what they are afraid to break.",
          "Keep a small story bible with three columns: rules, factions and open questions. Add to it only when a scene needs a fact. The best worldbuilding is discovered while writing, then checked against the rules you already set.",
        ],
        quiz: [
          { q: "How should a story introduce its world?", options: ["With a long history lecture", "Through a character's normal task and details", "By listing every country first"], answer: 1, why: "Details in action reveal the world without stopping the story." },
          { q: "What belongs in a small story bible?", options: ["Rules, factions and open questions", "Only character birthdays", "Every rejected idea ever written"], answer: 0, why: "Those three columns keep the world consistent and useful." },
          { q: "When should you add a new world detail?", options: ["When a scene needs it", "Only before writing starts", "Never after chapter one"], answer: 0, why: "Needs in a scene keep worldbuilding relevant." },
        ],
      },
    ],
  },
];

type AcademyProgress = { completed: string[]; xp: number; streak: number; lastDay: string };

function dayKeyClient(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function yesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dayKeyClient(d);
}

function LearningAcademy() {
  const table = useTable<AcademyProgress>("learning-academy");
  const [courseId, setCourseId] = useState<string | null>(null);
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const stored = table.items.find((item) => item.key === "progress")?.data;
  const progress: AcademyProgress = {
    completed: Array.isArray(stored?.completed) ? stored.completed : [],
    xp: Number(stored?.xp ?? 0) || 0,
    streak: Number(stored?.streak ?? 0) || 0,
    lastDay: typeof stored?.lastDay === "string" ? stored.lastDay : "",
  };

  const course = ACADEMY_COURSES.find((c) => c.id === courseId) ?? null;
  const lesson = course?.lessons.find((l) => l.id === lessonId) ?? null;

  const openCourse = (id: string) => {
    setCourseId(id);
    setLessonId(null);
    setAnswers({});
    setResult(null);
    setError(null);
  };

  const openLesson = (id: string) => {
    setLessonId(id);
    setAnswers({});
    setResult(null);
    setError(null);
  };

  const finishLesson = async () => {
    if (!lesson || !course) return;
    const answeredAll = lesson.quiz.every((_, index) => answers[index] !== undefined);
    if (!answeredAll) {
      setError("Answer all three questions before finishing the lesson.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const correct = lesson.quiz.reduce((sum, q, index) => sum + (answers[index] === q.answer ? 1 : 0), 0);
      const already = progress.completed.includes(lesson.id);
      const today = dayKeyClient();
      const nextStreak = progress.lastDay === today ? Math.max(1, progress.streak) : progress.lastDay === yesterdayKey() ? progress.streak + 1 : 1;
      const gained = already ? 0 : 20 + correct * 5;
      const next: AcademyProgress = {
        completed: already ? progress.completed : [...progress.completed, lesson.id],
        xp: progress.xp + gained,
        streak: nextStreak,
        lastDay: today,
      };
      await table.put("progress", next);
      setResult(
        already
          ? `Reviewed · ${correct}/3 correct. This lesson was already complete, so no extra XP was added.`
          : `Lesson complete · ${correct}/3 correct · +${gained} XP.`,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save your progress.");
    } finally {
      setBusy(false);
    }
  };

  const totalLessons = ACADEMY_COURSES.reduce((sum, c) => sum + c.lessons.length, 0);

  return (
    <div>
      <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="eyebrow">Your progress</p>
          <p data-testid="academy-progress" className="mt-1 text-[0.86rem] font-semibold text-white">
            {progress.xp} XP · {progress.completed.length}/{totalLessons} lessons complete · streak {progress.streak} day{progress.streak === 1 ? "" : "s"}
          </p>
        </div>
        {course ? (
          <button type="button" data-testid="academy-back-btn" className="btn btn-sm" onClick={() => { setCourseId(null); setLessonId(null); setResult(null); setError(null); }}>
            ← All courses
          </button>
        ) : null}
      </div>
      <ErrorText error={table.error} />
      {!course ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {ACADEMY_COURSES.map((item, index) => {
            const done = item.lessons.filter((l) => progress.completed.includes(l.id)).length;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`academy-course-${index}`}
                className="panel panel-hover p-5 text-left"
                onClick={() => openCourse(item.id)}
              >
                <span className="grid h-11 w-11 place-items-center rounded-2xl border border-white/10 text-lg" style={{ color: item.accent }}>{item.glyph}</span>
                <span className="mt-3 block text-lg font-semibold text-white">{item.title}</span>
                <span className="mt-1 block text-[0.78rem] leading-relaxed text-[#9a9ab0]">{item.blurb}</span>
                <span className="mt-3 block text-[0.68rem] font-semibold text-cyan-300">{done}/{item.lessons.length} lessons complete · {item.lessons.length * 3} quiz questions</span>
              </button>
            );
          })}
        </div>
      ) : !lesson ? (
        <div className="mt-4">
          <h2 className="display text-2xl">{course.title}</h2>
          <p className="mt-1 text-[0.82rem] text-[#9a9ab0]">{course.blurb}</p>
          <div className="mt-4 space-y-2">
            {course.lessons.map((item, index) => {
              const done = progress.completed.includes(item.id);
              return (
                <button key={item.id} type="button" data-testid={`academy-lesson-${index}`} className="panel panel-hover flex w-full items-center justify-between gap-3 p-4 text-left" onClick={() => openLesson(item.id)}>
                  <span>
                    <span className="block text-[0.84rem] font-semibold text-white">{index + 1}. {item.title}</span>
                    <span className="block text-[0.68rem] text-[#8b8b9e]">{item.body.length} short readings · {item.quiz.length} quiz questions</span>
                  </span>
                  <span className={done ? "chip chip-accent" : "chip"}>{done ? "Complete ✓" : "Open"}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="panel p-5">
            <button type="button" data-testid="academy-lesson-back" className="text-[0.68rem] font-bold uppercase tracking-[0.12em] text-cyan-300" onClick={() => { setLessonId(null); setResult(null); setError(null); }}>
              ← {course.title}
            </button>
            <h2 className="display mt-2 text-2xl">{lesson.title}</h2>
            <div className="mt-3 space-y-3">
              {lesson.body.map((paragraph) => (
                <p key={paragraph} className="text-[0.84rem] leading-relaxed text-[#c9c9d8]">{paragraph}</p>
              ))}
            </div>
          </section>
          <section className="panel p-5">
            <SectionTitle>Quick quiz</SectionTitle>
            <div className="space-y-4">
              {lesson.quiz.map((question, qIndex) => {
                const picked = answers[qIndex];
                return (
                  <div key={question.q}>
                    <p className="text-[0.82rem] font-medium text-white">{qIndex + 1}. {question.q}</p>
                    <div className="mt-2 grid gap-1.5">
                      {question.options.map((option, oIndex) => {
                        const isPicked = picked === oIndex;
                        const revealed = picked !== undefined;
                        const isAnswer = question.answer === oIndex;
                        return (
                          <button
                            key={option}
                            type="button"
                            data-testid={`academy-q${qIndex}-option-${oIndex}`}
                            className="rounded-lg border px-3 py-2 text-left text-[0.78rem] transition"
                            style={{
                              borderColor: revealed && (isPicked || isAnswer) ? (isAnswer ? "rgba(52,211,153,0.65)" : "rgba(251,113,133,0.65)") : "rgba(255,255,255,0.1)",
                              background: revealed && isAnswer ? "rgba(52,211,153,0.1)" : revealed && isPicked ? "rgba(251,113,133,0.09)" : "rgba(255,255,255,0.03)",
                              color: "#ececf5",
                            }}
                            onClick={() => setAnswers((prev) => ({ ...prev, [qIndex]: oIndex }))}
                          >
                            {option}
                          </button>
                        );
                      })}
                    </div>
                    {picked !== undefined ? (
                      <p className="mt-1.5 text-[0.72rem] leading-relaxed" style={{ color: picked === question.answer ? "#6ee7b7" : "#fda4af" }}>
                        {picked === question.answer ? "Correct. " : `Not quite — ${question.options[question.answer]}. `}
                        {question.why}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
            <button type="button" data-testid="academy-finish-btn" className="btn btn-primary btn-sm mt-4" onClick={() => void finishLesson()} disabled={busy}>
              {busy ? "Saving…" : "Finish lesson"}
            </button>
            <ErrorText error={error} testId="academy-error" />
            <Notice text={result} testId="academy-result" />
            <p className="mt-2 text-[0.64rem] leading-relaxed text-[#71728a]">
              A new lesson grants 20 XP plus 5 XP for each correct answer. Revisiting a completed lesson adds no XP. Progress is saved on your account.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}

/* ================================================================== */
/* export                                                              */
/* ================================================================== */

export function PlayApp({ slug }: { slug: "challenge-arcade" | "personality-lab" | "world-simulator" | "learning-academy" }) {
  return (
    <LabShell slug={slug}>
      {slug === "challenge-arcade" ? <ChallengeArcade /> : null}
      {slug === "personality-lab" ? <PersonalityLab /> : null}
      {slug === "world-simulator" ? <WorldSimulator /> : null}
      {slug === "learning-academy" ? <LearningAcademy /> : null}
    </LabShell>
  );
}
