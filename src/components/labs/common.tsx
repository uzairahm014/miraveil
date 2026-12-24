"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { labApp, type LabSlug } from "@/lib/labs-catalog";

/* ------------------------------------------------------------------ */
/* tiny fetch helpers                                                  */
/* ------------------------------------------------------------------ */

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: unknown };
    if (typeof data?.error === "string" && data.error) return data.error;
  } catch {
    /* ignore */
  }
  return fallback;
}

export async function storePut(app: string, key: string, data: unknown): Promise<void> {
  const res = await fetch("/api/labs/store", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ app, key, data }),
  });
  if (!res.ok) throw new Error(await readError(res, "Could not save this item."));
}

export async function storeDel(app: string, key: string): Promise<void> {
  const res = await fetch(`/api/labs/store?app=${encodeURIComponent(app)}&key=${encodeURIComponent(key)}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await readError(res, "Could not delete this item."));
}

export type SavedItem<T> = { key: string; data: T; updatedAt: string };

/** Load, save and delete named items for one app. Backed by /api/labs/store. */
export function useTable<T>(app: string) {
  const [items, setItems] = useState<SavedItem<T>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/labs/store?app=${encodeURIComponent(app)}`, { cache: "no-store" });
      if (!res.ok) throw new Error(await readError(res, "Could not load saved items."));
      const data = (await res.json()) as { items?: SavedItem<T>[] };
      const list = Array.isArray(data.items) ? data.items : [];
      list.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
      setItems(list.filter((item) => item.data !== null && item.data !== undefined));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load saved items.");
    } finally {
      setLoading(false);
    }
  }, [app]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const put = useCallback(
    async (key: string, data: T) => {
      await storePut(app, key, data);
      setItems((prev) => [
        { key, data, updatedAt: new Date().toISOString() },
        ...prev.filter((item) => item.key !== key),
      ]);
    },
    [app],
  );

  const del = useCallback(
    async (key: string) => {
      await storeDel(app, key);
      setItems((prev) => prev.filter((item) => item.key !== key));
    },
    [app],
  );

  return { items, loading, error, reload, put, del, setItems };
}

/* ------------------------------------------------------------------ */
/* AI helper                                                           */
/* ------------------------------------------------------------------ */

export type AiReply = { text: string; model: string; builtin: boolean };

export async function askAi(app: LabSlug, system: string, prompt: string): Promise<AiReply> {
  const res = await fetch("/api/labs/ai", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ app, system, prompt }),
  });
  if (!res.ok) throw new Error(await readError(res, "The AI request failed."));
  const data = (await res.json()) as Partial<AiReply>;
  if (!data.text) throw new Error("The model returned an empty answer.");
  return { text: data.text, model: data.model || "Model", builtin: Boolean(data.builtin) };
}

export function useAi(app: LabSlug) {
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<AiReply | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    async (system: string, prompt: string) => {
      setBusy(true);
      setError(null);
      setReply(null);
      try {
        setReply(await askAi(app, system, prompt));
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "The AI request failed.");
      } finally {
        setBusy(false);
      }
    },
    [app],
  );
  return { busy, reply, error, run };
}

export function AiBox({ ai, testId }: { ai: ReturnType<typeof useAi>; testId: string }) {
  if (!ai.busy && !ai.reply && !ai.error) return null;
  return (
    <div data-testid={testId} className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
      {ai.busy ? (
        <p className="text-[0.78rem] text-[#a6a6b8]">Asking the model…</p>
      ) : ai.error ? (
        <p role="alert" className="text-[0.78rem] leading-relaxed text-rose-200">
          {ai.error}
        </p>
      ) : ai.reply ? (
        <>
          <p className="text-[0.58rem] font-bold uppercase tracking-[0.16em] text-[color:var(--t-accent-2)]">
            AI answer · {ai.reply.model}
            {ai.reply.builtin ? " (free model)" : ""}
          </p>
          <p className="mt-1.5 whitespace-pre-wrap text-[0.82rem] leading-relaxed text-[#d6d6e4]">{ai.reply.text}</p>
        </>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* layout + small UI pieces                                            */
/* ------------------------------------------------------------------ */

export function LabShell({ slug, children }: { slug: LabSlug; children: ReactNode }) {
  const meta = labApp(slug);
  return (
    <div data-testid={`app-${slug}`} className="mx-auto max-w-[1180px] pb-16 pt-4">
      <Link
        href="/apps"
        className="inline-flex items-center gap-1.5 text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[color:var(--t-accent-2)] transition hover:text-white"
      >
        ← All apps
      </Link>
      <header className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Miraveil Apps</p>
          <h1 className="display mt-1 text-3xl sm:text-4xl">{meta?.name ?? "App"}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#a6a6b8]">{meta?.tagline}</p>
        </div>
        <span
          className="grid h-12 w-12 flex-none place-items-center rounded-2xl border border-white/10 text-xl"
          style={{ color: meta?.accent, background: "rgba(255,255,255,0.04)" }}
          aria-hidden="true"
        >
          {meta?.glyph}
        </span>
      </header>
      <div className="mt-6">{children}</div>
    </div>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return <p className="text-sm text-[#8b8b9e]">{label}</p>;
}

export function ErrorText({ error, testId }: { error: string | null; testId?: string }) {
  if (!error) return null;
  return (
    <p
      role="alert"
      data-testid={testId}
      className="mt-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[0.78rem] leading-relaxed text-rose-200"
    >
      {error}
    </p>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-[0.78rem] text-[#8b8b9e]">{children}</p>;
}

export function Notice({ text, testId }: { text: string | null; testId?: string }) {
  if (!text) return null;
  return (
    <p data-testid={testId} className="mt-2 text-[0.76rem] font-medium text-emerald-200">
      {text}
    </p>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-[#9a9ab0]">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[0.66rem] leading-relaxed text-[#71728a]">{hint}</span> : null}
    </label>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-semibold text-white">{children}</h2>
      {right}
    </div>
  );
}

export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function localId(prefix = "id"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function fmtClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}:${String(m % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/* ------------------------------------------------------------------ */
/* real anime search (AniList through /api/labs/anime)                 */
/* ------------------------------------------------------------------ */

export type AnimeLite = {
  id: number;
  title: string;
  titleEnglish?: string | null;
  cover?: string | null;
  year?: number | null;
  format?: string | null;
  episodes?: number | null;
};

export function AnimeSearch({
  idPrefix,
  onPick,
  placeholder = "Search anime titles…",
}: {
  idPrefix: string;
  onPick: (anime: AnimeLite) => void;
  placeholder?: string;
}) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<AnimeLite[]>([]);
  const [searched, setSearched] = useState(false);

  const search = async () => {
    const query = q.trim();
    if (query.length < 2) {
      setError("Type at least 2 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    setSearched(false);
    try {
      const res = await fetch(`/api/labs/anime?q=${encodeURIComponent(query)}`, { cache: "no-store" });
      if (!res.ok) throw new Error(await readError(res, "Search failed."));
      const data = (await res.json()) as { results?: AnimeLite[] };
      setResults(Array.isArray(data.results) ? data.results : []);
      setSearched(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Search failed.");
      setResults([]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <input
          data-testid={`${idPrefix}-search-input`}
          className="input min-w-[200px] flex-1 px-3.5 py-2.5"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") void search();
          }}
          placeholder={placeholder}
          aria-label="Search anime"
        />
        <button
          type="button"
          data-testid={`${idPrefix}-search-btn`}
          className="btn btn-primary btn-sm"
          onClick={() => void search()}
          disabled={busy}
        >
          {busy ? "Searching…" : "Search"}
        </button>
      </div>
      <ErrorText error={error} />
      {searched && results.length === 0 ? <div className="mt-3"><Empty>No AniList titles matched. Try another spelling.</Empty></div> : null}
      {results.length > 0 ? (
        <ul className="mt-3 space-y-2" aria-label="Search results">
          {results.map((item, index) => (
            <li key={item.id}>
              <button
                type="button"
                data-testid={`${idPrefix}-result-${index}`}
                className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left transition hover:border-cyan-300/40 hover:bg-cyan-400/[0.06]"
                onClick={() => onPick(item)}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.84rem] font-semibold text-white">{item.title}</span>
                  <span className="block text-[0.68rem] text-[#8b8b9e]">
                    {[item.format, item.year, item.episodes ? `${item.episodes} eps` : null].filter(Boolean).join(" · ") || "Anime"}
                  </span>
                </span>
                <span className="text-[0.66rem] font-bold uppercase tracking-[0.12em] text-cyan-300">Pick</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
