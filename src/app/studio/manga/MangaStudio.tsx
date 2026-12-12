"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Eye,
  ImagePlus,
  Loader2,
  PenLine,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import type { StudioChapter, StudioPage, StudioSeries } from "@/lib/manga-studio";

type Busy = string | null;

async function request<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status}).`);
  return data;
}

async function uploadImage(file: File): Promise<string> {
  const form = new FormData();
  form.set("file", file);
  const response = await fetch("/api/uploads", { method: "POST", body: form });
  const data = (await response.json().catch(() => ({}))) as { url?: string; kind?: string; error?: string };
  if (!response.ok) throw new Error(data.error ?? "The image could not be uploaded.");
  if (data.kind !== "image" || !data.url) throw new Error("That file is not an image.");
  return data.url;
}

const splitGenres = (value: string) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 8);

export default function MangaStudio({ initial, handle }: { initial: StudioSeries[]; handle: string }) {
  const [manga, setManga] = useState(initial);
  const [activeId, setActiveId] = useState<number | null>(initial[0]?.id ?? null);
  const [chapterId, setChapterId] = useState<string | null>(initial[0]?.chapters[0]?.id ?? null);
  const [busy, setBusy] = useState<Busy>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(initial.length === 0);
  const [drawOpen, setDrawOpen] = useState(false);
  const [genreText, setGenreText] = useState(initial[0]?.genres.join(", ") ?? "");

  const active = manga.find((item) => item.id === activeId) ?? manga[0] ?? null;
  const chapter = active?.chapters.find((item) => item.id === chapterId) ?? active?.chapters[0] ?? null;

  useEffect(() => {
    if (!active) {
      setActiveId(null);
      setChapterId(null);
      setGenreText("");
      return;
    }
    if (active.id !== activeId) setActiveId(active.id);
    if (!active.chapters.some((item) => item.id === chapterId)) {
      setChapterId(active.chapters[0]?.id ?? null);
    }
    setGenreText(active.genres.join(", "));
  }, [active, activeId, chapterId]);

  async function refresh(selectSeries?: number | null, selectChapter?: string | null) {
    const data = await request<{ manga: StudioSeries[] }>("/api/studio/manga");
    setManga(data.manga);
    const nextSeries = data.manga.find((item) => item.id === selectSeries) ?? data.manga[0] ?? null;
    setActiveId(nextSeries?.id ?? null);
    setChapterId(selectChapter ?? nextSeries?.chapters[0]?.id ?? null);
  }

  async function run(label: string, work: () => Promise<void>) {
    setBusy(label);
    setError(null);
    setNotice(null);
    try {
      await work();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That action failed.");
    } finally {
      setBusy(null);
    }
  }

  function patchSeries(partial: Partial<StudioSeries>) {
    if (!active) return;
    setManga((items) => items.map((item) => (item.id === active.id ? { ...item, ...partial } : item)));
  }

  function patchChapter(partial: Partial<StudioChapter>) {
    if (!active || !chapter) return;
    setManga((items) =>
      items.map((item) =>
        item.id !== active.id
          ? item
          : {
              ...item,
              chapters: item.chapters.map((row) => (row.id === chapter.id ? { ...row, ...partial } : row)),
            },
      ),
    );
  }

  async function createSeries(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run("create", async () => {
      const coverFile = form.get("cover");
      const cover = coverFile instanceof File && coverFile.size > 0 ? await uploadImage(coverFile) : "";
      const result = await request<{ id: number }>("/api/studio/manga", "POST", {
        title: form.get("title"),
        description: form.get("description"),
        genre: form.get("genre"),
        cover,
      });
      await refresh(result.id);
      setCreateOpen(false);
      setNotice("Draft series created. Add a chapter next.");
    });
  }

  async function uploadCover(file: File | undefined) {
    if (!file || !active) return;
    await run("cover", async () => {
      const url = await uploadImage(file);
      await request(`/api/studio/manga/${active.id}`, "PATCH", { cover: url });
      await refresh(active.id, chapter?.id ?? null);
      setNotice("Cover saved.");
    });
  }

  async function saveSeries() {
    if (!active) return;
    await run("series", async () => {
      await request(`/api/studio/manga/${active.id}`, "PATCH", {
        title: active.title,
        description: active.description,
        genre: genreText,
        cover: active.cover,
      });
      await refresh(active.id, chapter?.id ?? null);
      setNotice("Series details saved.");
    });
  }

  async function publishSeries() {
    if (!active) return;
    await run("publish-series", async () => {
      await request(`/api/studio/manga/${active.id}`, "PATCH", { publish: true });
      await refresh(active.id, chapter?.id ?? null);
      setNotice("Series published. It now appears on the public manga list.");
    });
  }

  async function removeSeries() {
    if (!active) return;
    if (!window.confirm(`Delete "${active.title}" and all its chapters? This cannot be undone.`)) return;
    await run("delete-series", async () => {
      await request(`/api/studio/manga/${active.id}`, "DELETE");
      await refresh(null);
      setNotice("Series deleted.");
    });
  }

  async function addChapter() {
    if (!active) return;
    await run("add-chapter", async () => {
      const result = await request<{ id: string }>(`/api/studio/manga/${active.id}/chapters`, "POST", {});
      await refresh(active.id, result.id);
      setNotice("Chapter added as a draft.");
    });
  }

  async function saveChapter(publish = false) {
    if (!active || !chapter) return;
    await run(publish ? "publish-chapter" : "save-chapter", async () => {
      await request(`/api/studio/manga/${active.id}/chapters/${chapter.id}`, "PATCH", {
        title: chapter.title,
        summary: chapter.summary,
        pages: chapter.pages,
        ...(publish ? { publish: true } : {}),
      });
      await refresh(active.id, chapter.id);
      setNotice(publish ? "Chapter published." : "Chapter draft saved.");
    });
  }

  async function deleteChapter() {
    if (!active || !chapter) return;
    if (!window.confirm(`Delete chapter ${chapter.number}?`)) return;
    await run("delete-chapter", async () => {
      await request(`/api/studio/manga/${active.id}/chapters/${chapter.id}`, "DELETE");
      await refresh(active.id, null);
      setNotice("Chapter deleted.");
    });
  }

  async function addPageFiles(files: FileList | null) {
    if (!active || !chapter || !files?.length) return;
    await run("pages", async () => {
      const added: StudioPage[] = [];
      for (const file of Array.from(files)) {
        const url = await uploadImage(file);
        added.push({ url, description: "", dialogue: "" });
      }
      patchChapter({ pages: [...chapter.pages, ...added], pageCount: chapter.pages.length + added.length });
      setNotice(`${added.length} page${added.length === 1 ? "" : "s"} added. Save the draft to keep them.`);
    });
  }

  async function addDrawnPage(blob: Blob) {
    if (!active || !chapter) return;
    await run("draw", async () => {
      const file = new File([blob], `page-${Date.now()}.png`, { type: "image/png" });
      const url = await uploadImage(file);
      patchChapter({ pages: [...chapter.pages, { url, description: "", dialogue: "" }], pageCount: chapter.pages.length + 1 });
      setDrawOpen(false);
      setNotice("Drawn page added. Save the draft to keep it.");
    });
  }

  function updatePage(index: number, partial: Partial<StudioPage>) {
    if (!chapter) return;
    patchChapter({ pages: chapter.pages.map((page, pageIndex) => (pageIndex === index ? { ...page, ...partial } : page)) });
  }

  function movePage(index: number, direction: -1 | 1) {
    if (!chapter) return;
    const target = index + direction;
    if (target < 0 || target >= chapter.pages.length) return;
    const pages = [...chapter.pages];
    [pages[index], pages[target]] = [pages[target], pages[index]];
    patchChapter({ pages });
  }

  function removePage(index: number) {
    if (!chapter) return;
    patchChapter({ pages: chapter.pages.filter((_, pageIndex) => pageIndex !== index) });
  }

  async function ai(kind: "summary" | "panel" | "dialogue", pageIndex?: number) {
    if (!active || !chapter) return;
    const key = `${kind}-${pageIndex ?? "chapter"}`;
    setBusy(key);
    setError(null);
    try {
      const page = typeof pageIndex === "number" ? chapter.pages[pageIndex] : null;
      const context = [
        `Series: ${active.title}.`,
        `Chapter ${chapter.number}: ${chapter.title}.`,
        chapter.summary ? `Chapter summary: ${chapter.summary}.` : "",
        page?.description ? `Current panel idea: ${page.description}.` : "",
        page?.dialogue ? `Current dialogue: ${page.dialogue}.` : "",
      ]
        .filter(Boolean)
        .join(" ");
      const prompt =
        kind === "summary"
          ? `${context} Write a clear 2 to 3 sentence summary of this chapter. Return only the summary.`
          : kind === "panel"
            ? `${context} Rewrite the panel idea as one clear visual panel description for a manga artist. Return only the description.`
            : `${context} Suggest short manga dialogue for this page. Use at most four lines and no stage directions. Return only the dialogue.`;
      const text = await askAi(prompt);
      if (kind === "summary") patchChapter({ summary: text });
      else if (page) updatePage(pageIndex!, kind === "panel" ? { description: text } : { dialogue: text });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The AI request failed.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-7 grid gap-4 lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="panel h-fit p-3.5">
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow">Your series</p>
          <button className="btn btn-sm !px-2" onClick={() => setCreateOpen((value) => !value)}>
            <Plus size={12} /> New
          </button>
        </div>
        {createOpen && (
          <form onSubmit={createSeries} className="mt-3 grid gap-2 rounded-xl border border-white/[0.08] p-3" data-testid="studio-create">
            <input className="input text-[0.76rem]" name="title" placeholder="Series title" required />
            <input className="input text-[0.76rem]" name="genre" placeholder="Genres, comma separated" required />
            <textarea className="input min-h-20 text-[0.76rem]" name="description" placeholder="What is this story about?" />
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-white/15 p-2 text-[0.68rem] text-[#8b8b9e]">
              <ImagePlus size={13} /> <span>Cover (optional)</span>
              <input type="file" name="cover" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" />
            </label>
            <button className="btn btn-primary btn-sm" disabled={busy !== null} type="submit">
              {busy === "create" ? <Loader2 size={12} className="animate-spin" /> : <BookOpen size={12} />} Create draft
            </button>
          </form>
        )}
        <div className="mt-3 space-y-1.5">
          {manga.length === 0 && <p className="p-2 text-[0.7rem] leading-relaxed text-[#71728a]">No series yet. Create your first one.</p>}
          {manga.map((item) => (
            <button
              key={item.id}
              className="flex w-full items-center gap-2 rounded-lg border p-2 text-left transition-colors"
              style={{
                borderColor: item.id === active?.id ? "color-mix(in srgb, var(--t-accent-2) 55%, transparent)" : "rgba(255,255,255,0.06)",
                background: item.id === active?.id ? "color-mix(in srgb, var(--t-accent-2) 8%, transparent)" : "transparent",
              }}
              onClick={() => {
                setActiveId(item.id);
                setChapterId(item.chapters[0]?.id ?? null);
              }}
            >
              {item.cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.cover} alt="" className="h-11 w-8 shrink-0 rounded object-cover" />
              ) : (
                <span className="grid h-11 w-8 shrink-0 place-items-center rounded bg-white/[0.04] text-[#61627a]"><BookOpen size={12} /></span>
              )}
              <span className="min-w-0">
                <span className="block truncate text-[0.74rem]">{item.title}</span>
                <span className="block text-[0.6rem] text-[#71728a]">
                  {item.published ? "published" : "draft"} · {item.chapters.length} ch
                </span>
              </span>
            </button>
          ))}
        </div>
      </aside>

      <div className="min-w-0 space-y-4">
        {(error || notice) && (
          <p
            className={`rounded-xl border px-3 py-2 text-[0.73rem] ${error ? "border-rose-300/25 bg-rose-300/[0.07] text-rose-100" : "border-emerald-300/20 bg-emerald-300/[0.05] text-emerald-100"}`}
            role="status"
            data-testid="studio-notice"
          >
            {error || notice}
          </p>
        )}

        {!active ? (
          <section className="panel p-7 text-center">
            <PenLine className="mx-auto h-7 w-7 text-[#6f7083]" />
            <h2 className="display mt-3 text-2xl">Start your first series.</h2>
            <p className="mt-2 text-[0.76rem] text-[#8b8b9e]">Create a draft, add a chapter, then upload or draw the pages.</p>
          </section>
        ) : (
          <>
            <section className="panel p-4" data-testid="studio-series">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="eyebrow">Series details</p>
                  <p className="mt-1 text-[0.68rem] text-[#71728a]">by @{handle} · {active.published ? "published" : "draft"}</p>
                  {!active.published && (
                    <p className="mt-1 text-[0.68rem] text-[#fbbf24]">Only you can see this until you publish.</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {active.published ? (
                    <Link href={`/manga/${active.id}`} className="btn btn-sm"><Eye size={12} /> View public page</Link>
                  ) : (
                    <button className="btn btn-primary btn-sm" disabled={busy !== null} onClick={() => void publishSeries()}>
                      {busy === "publish-series" ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Publish series
                    </button>
                  )}
                  <button className="btn btn-ghost btn-sm text-rose-200" disabled={busy !== null} onClick={() => void removeSeries()}>
                    <Trash2 size={12} /> Delete
                  </button>
                </div>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <label className="text-[0.68rem] text-[#9a9ab0]">
                  Title
                  <input className="input mt-1 w-full" value={active.title} onChange={(event) => patchSeries({ title: event.target.value })} />
                </label>
                <label className="text-[0.68rem] text-[#9a9ab0]">
                  Genres
                  <input className="input mt-1 w-full" value={genreText} onChange={(event) => setGenreText(event.target.value)} />
                </label>
                <label className="text-[0.68rem] text-[#9a9ab0] sm:col-span-2">
                  Synopsis
                  <textarea className="input mt-1 min-h-24 w-full" value={active.description} onChange={(event) => patchSeries({ description: event.target.value })} />
                </label>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label className="btn btn-sm cursor-pointer">
                  <ImagePlus size={12} /> {busy === "cover" ? "Uploading…" : "Change cover"}
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={(event) => void uploadCover(event.target.files?.[0])} />
                </label>
                {active.cover && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={active.cover} alt="" className="h-12 w-9 rounded object-cover" />
                )}
                <button className="btn btn-sm" disabled={busy !== null} onClick={() => void saveSeries()}>
                  {busy === "series" ? <Loader2 size={12} className="animate-spin" /> : null} Save details
                </button>
              </div>
            </section>

            <section className="panel p-4" data-testid="studio-chapters">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="eyebrow">Chapters</p>
                  <p className="mt-1 text-[0.68rem] text-[#71728a]">Only the series owner can edit these pages.</p>
                </div>
                <button className="btn btn-sm" disabled={busy !== null} onClick={() => void addChapter()}>
                  {busy === "add-chapter" ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Add chapter
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {active.chapters.length === 0 && <p className="text-[0.72rem] text-[#71728a]">No chapters yet.</p>}
                {active.chapters.map((item) => (
                  <button
                    key={item.id}
                    className="chip"
                    style={{
                      borderColor: item.id === chapter?.id ? "color-mix(in srgb, var(--t-accent-2) 55%, transparent)" : undefined,
                      color: item.id === chapter?.id ? "white" : undefined,
                    }}
                    onClick={() => setChapterId(item.id)}
                  >
                    Ch. {item.number} {item.published ? "· live" : "· draft"}
                  </button>
                ))}
              </div>
            </section>

            {chapter && (
              <section className="panel p-4" data-testid="studio-chapter-editor">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="eyebrow">Chapter {chapter.number}</p>
                    <input
                      className="input mt-1 w-full text-[0.9rem]"
                      value={chapter.title}
                      onChange={(event) => patchChapter({ title: event.target.value })}
                      aria-label="Chapter title"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button className="btn btn-sm" disabled={busy !== null || chapter.pages.length === 0} onClick={() => void saveChapter(false)}>
                      {busy === "save-chapter" ? <Loader2 size={12} className="animate-spin" /> : null} Save draft
                    </button>
                    <button className="btn btn-primary btn-sm" disabled={busy !== null || chapter.published} onClick={() => void saveChapter(true)}>
                      {busy === "publish-chapter" ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                      {chapter.published ? "Published" : "Publish chapter"}
                    </button>
                    <button className="icon-btn text-rose-200" aria-label="Delete chapter" disabled={busy !== null} onClick={() => void deleteChapter()}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="mt-3 rounded-xl border border-white/[0.07] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[0.72rem] text-[#c9c9d8]">Chapter summary</p>
                    <button className="btn btn-sm !px-2" disabled={busy !== null} onClick={() => void ai("summary")} data-testid="ai-summary">
                      {busy === "summary-chapter" ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />} AI summary
                    </button>
                  </div>
                  <textarea
                    className="input mt-2 min-h-16 w-full text-[0.74rem]"
                    value={chapter.summary}
                    onChange={(event) => patchChapter({ summary: event.target.value })}
                    placeholder="A short summary for the chapter."
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <label className="btn btn-sm cursor-pointer">
                    <ImagePlus size={12} /> Add pages
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      multiple
                      className="sr-only"
                      data-testid="studio-page-upload"
                      onChange={(event) => void addPageFiles(event.target.files)}
                    />
                  </label>
                  <button className="btn btn-sm" onClick={() => setDrawOpen((value) => !value)}>
                    <PenLine size={12} /> {drawOpen ? "Close canvas" : "Draw a page"}
                  </button>
                  <span className="text-[0.66rem] text-[#71728a]">{chapter.pages.length} page(s)</span>
                </div>

                {drawOpen && <CanvasPad busy={busy === "draw"} onAdd={(blob) => void addDrawnPage(blob)} />}

                <div className="mt-3 space-y-2">
                  {chapter.pages.length === 0 && (
                    <p className="rounded-xl border border-dashed border-white/10 p-4 text-center text-[0.72rem] text-[#71728a]">
                      Add at least one page. Upload an image or draw on the canvas.
                    </p>
                  )}
                  {chapter.pages.map((page, index) => (
                    <div key={`${page.url}-${index}`} className="rounded-xl border border-white/[0.07] p-2.5" data-testid="studio-page">
                      <div className="flex gap-2.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={page.url} alt={`Page ${index + 1}`} className="h-28 w-20 shrink-0 rounded border border-white/10 object-cover" />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[0.64rem] uppercase tracking-wide text-[#71728a]">Page {index + 1}</span>
                            <div className="flex gap-0.5">
                              <button className="icon-btn !p-1" aria-label="Move page up" disabled={index === 0} onClick={() => movePage(index, -1)}><ArrowUp size={12} /></button>
                              <button className="icon-btn !p-1" aria-label="Move page down" disabled={index === chapter.pages.length - 1} onClick={() => movePage(index, 1)}><ArrowDown size={12} /></button>
                              <button className="icon-btn !p-1 text-rose-200" aria-label="Remove page" onClick={() => removePage(index)}><Trash2 size={12} /></button>
                            </div>
                          </div>
                          <div className="flex gap-1">
                            <button className="btn btn-sm !px-2 !py-1 text-[0.6rem]" disabled={busy !== null} onClick={() => void ai("panel", index)}>
                              {busy === `panel-${index}` ? <Loader2 size={10} className="animate-spin" /> : <Wand2 size={10} />} Panel
                            </button>
                            <button className="btn btn-sm !px-2 !py-1 text-[0.6rem]" disabled={busy !== null} onClick={() => void ai("dialogue", index)}>
                              {busy === `dialogue-${index}` ? <Loader2 size={10} className="animate-spin" /> : <Sparkles size={10} />} Dialogue
                            </button>
                          </div>
                          <input
                            className="input w-full !py-1 text-[0.68rem]"
                            value={page.description}
                            onChange={(event) => updatePage(index, { description: event.target.value })}
                            placeholder="Panel idea / description"
                            aria-label={`Page ${index + 1} description`}
                          />
                          <input
                            className="input w-full !py-1 text-[0.68rem]"
                            value={page.dialogue}
                            onChange={(event) => updatePage(index, { dialogue: event.target.value })}
                            placeholder="Dialogue"
                            aria-label={`Page ${index + 1} dialogue`}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}

async function askAi(prompt: string): Promise<string> {
  const response = await fetch("/api/ai/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      role: "assistant",
      thread: "manga-studio",
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? "The AI request failed.");
  }
  if ((response.headers.get("content-type") ?? "").includes("application/json")) {
    const data = (await response.json().catch(() => ({}))) as { error?: string; reply?: string };
    if (data.reply) return data.reply;
    throw new Error(data.error ?? "The AI returned no text.");
  }
  if (!response.body) throw new Error("The AI returned no text.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const raw of lines) {
      const line = raw.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const event = JSON.parse(payload) as { type?: string; text?: string; message?: string };
        if (event.type === "delta" && event.text) text += event.text;
        if (event.type === "error") throw new Error(event.message ?? "The AI stream failed.");
      } catch (error) {
        if (error instanceof Error && error.message !== "Unexpected end of JSON input") throw error;
      }
    }
  }
  const clean = text.trim();
  if (!clean) throw new Error("The AI returned no text. Check your model connection in AI Studio.");
  return clean;
}

function CanvasPad({ busy, onAdd }: { busy: boolean; onAdd: (blob: Blob) => void }) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const [colour, setColour] = useState("#111111");
  const [thickness, setThickness] = useState(6);

  useEffect(() => {
    const node = canvas.current;
    const context = node?.getContext("2d");
    if (!node || !context) return;
    context.fillStyle = "#f7f4ec";
    context.fillRect(0, 0, node.width, node.height);
  }, []);

  function point(event: ReactPointerEvent<HTMLCanvasElement>) {
    const node = canvas.current;
    if (!node) return { x: 0, y: 0 };
    const rect = node.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (node.width / rect.width),
      y: (event.clientY - rect.top) * (node.height / rect.height),
    };
  }

  function start(event: ReactPointerEvent<HTMLCanvasElement>) {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    drawing.current = true;
    const { x, y } = point(event);
    context.beginPath();
    context.moveTo(x, y);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const { x, y } = point(event);
    context.strokeStyle = colour;
    context.lineWidth = thickness;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.lineTo(x, y);
    context.stroke();
  }

  function end() {
    drawing.current = false;
  }

  function clear() {
    const node = canvas.current;
    const context = node?.getContext("2d");
    if (!node || !context) return;
    context.fillStyle = "#f7f4ec";
    context.fillRect(0, 0, node.width, node.height);
  }

  function add() {
    const node = canvas.current;
    if (!node) return;
    node.toBlob((blob) => blob && onAdd(blob), "image/png");
  }

  return (
    <div className="mt-3 rounded-xl border border-white/[0.07] p-2.5" data-testid="studio-canvas">
      <div className="flex flex-wrap items-center gap-1.5">
        <button className="chip" onClick={() => { setColour("#111111"); setThickness(6); }} style={{ color: colour === "#111111" ? "white" : undefined }}>Ink</button>
        <button className="chip" onClick={() => { setColour("#f7f4ec"); setThickness(18); }} style={{ color: colour === "#f7f4ec" ? "white" : undefined }}>Eraser</button>
        <button className="chip" onClick={clear}>Clear</button>
        <button className="btn btn-primary btn-sm ml-auto" disabled={busy} onClick={add}>
          {busy ? <Loader2 size={11} className="animate-spin" /> : <Plus size={11} />} Add drawing
        </button>
      </div>
      <canvas
        ref={canvas}
        width={720}
        height={1020}
        className="mt-2 w-full touch-none rounded-lg border border-white/10 bg-[#f7f4ec]"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerLeave={end}
        onPointerCancel={end}
        aria-label="Draw your manga page"
      />
      <p className="mt-1.5 text-[0.6rem] text-[#71728a]">Draw with a mouse, pen or finger. Pages save as PNG.</p>
    </div>
  );
}
