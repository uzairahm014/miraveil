"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Download, Image as ImageIcon, Loader2, Lock, Sparkles, Wand2 } from "lucide-react";
import { ASPECTS, STYLE_PRESETS } from "./types";
import type { GeneratedImage, ImageJob } from "./types";
import { jsonFetch } from "./client-data";
import { useTheme } from "@/components/Providers";

type QuotaState = { jobs: ImageJob[]; used: number; limit: number; remaining: number; safety: string };

export default function ImageStudio({ signedIn }: { signedIn: boolean }) {
  const { theme, setTheme } = useTheme();
  const [prompt, setPrompt] = useState("");
  const [aspect, setAspect] = useState<string>("portrait");
  const [style, setStyle] = useState<string>("");
  const [quota, setQuota] = useState<QuotaState | null>(null);
  const [image, setImage] = useState<GeneratedImage | null>(null);
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!signedIn) return;
    try {
      const data = await jsonFetch<QuotaState>("/api/images/generate");
      setQuota(data);
    } catch {
      /* quota card stays empty until the account is ready */
    }
  }, [signedIn]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!busy) return;
    setElapsed(0);
    const timer = setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [busy]);

  async function generate(event: React.FormEvent) {
    event.preventDefault();
    const clean = prompt.trim();
    if (clean.length < 5) {
      setError("Describe the image in at least 5 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const fullPrompt = style ? `${clean}, ${style}` : clean;
      const data = await jsonFetch<{ image: GeneratedImage; used: number; limit: number; remaining: number; safety: string }>(
        "/api/images/generate",
        { method: "POST", body: JSON.stringify({ prompt: fullPrompt, aspect }) },
      );
      setImage(data.image);
      setQuota((prev) => (prev ? { ...prev, used: data.used, limit: data.limit, remaining: data.remaining } : prev));
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Generation failed.");
      await load();
    } finally {
      setBusy(false);
    }
  }

  function useAsWallpaper(url: string) {
    setTheme({ ...theme, wallpaper: url, wallpaperKind: "image", opacity: 0.45 });
    setNotice("Set as your app wallpaper. You can change it in Settings → Appearance.");
  }

  const pct = quota && quota.limit > 0 ? Math.min(100, Math.round((quota.used / quota.limit) * 100)) : 0;

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
      <section className="panel p-5">
        <div className="flex items-center gap-2">
          <Wand2 size={16} style={{ color: "var(--t-accent-2)" }} />
          <h2 className="text-sm font-medium">Generate an image</h2>
          <span className="chip">Free · 1536px max</span>
        </div>

        <form className="mt-4 space-y-4" onSubmit={generate}>
          <div>
            <label htmlFor="image-prompt">Prompt</label>
            <textarea
              id="image-prompt"
              className="input mt-1.5 min-h-[110px] resize-y text-[0.84rem]"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              maxLength={800}
              placeholder="An original anime character on a rain-soaked rooftop, city lights below, cinematic rim light…"
            />
            <div className="mt-1 flex justify-between text-[0.65rem] text-[#5f6074]">
              <span>Describe the subject, light and mood.</span>
              <span>{prompt.length}/800</span>
            </div>
          </div>

          <div>
            <p className="text-[0.78rem] text-[#9a9ab0]">Aspect</p>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {ASPECTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAspect(item.id)}
                  className="chip"
                  style={{
                    borderColor: aspect === item.id ? "color-mix(in srgb, var(--t-accent) 55%, transparent)" : undefined,
                    background: aspect === item.id ? "color-mix(in srgb, var(--t-accent) 16%, transparent)" : undefined,
                    color: aspect === item.id ? "white" : undefined,
                  }}
                >
                  {item.label} <span className="text-[#6f7083]">{item.hint}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[0.78rem] text-[#9a9ab0]">Style hint</p>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {STYLE_PRESETS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setStyle(style === item ? "" : item)}
                  className="chip max-w-full overflow-hidden text-ellipsis"
                  style={{
                    borderColor: style === item ? "color-mix(in srgb, var(--t-accent-2) 55%, transparent)" : undefined,
                    background: style === item ? "color-mix(in srgb, var(--t-accent-2) 12%, transparent)" : undefined,
                    color: style === item ? "white" : undefined,
                  }}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-400/[0.06] p-3 text-[0.76rem] text-rose-200">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {error}
            </p>
          )}
          {notice && (
            <p className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] p-3 text-[0.76rem] text-emerald-200">
              {notice}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button className="btn btn-primary" disabled={busy || !signedIn}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
              {busy ? `Generating… ${elapsed}s` : "Generate"}
            </button>
            <span className="text-[0.7rem] text-[#6f7083]">
              {!signedIn
                ? "Sign in to use the image studio."
                : quota
                  ? `${quota.remaining} of ${quota.limit} left today`
                  : "Checking quota…"}
            </span>
          </div>
          <p className="flex items-start gap-2 text-[0.68rem] leading-relaxed text-[#6f7083]">
            <Lock size={12} className="mt-0.5 shrink-0" />
            Safe mode is always on. Uncensored generation is not offered. Prompts for sexual content, minors, real-person
            deepfakes or graphic violence are rejected before they reach the image service.
          </p>
        </form>

        <div className="mt-6 border-t border-white/[0.07] pt-5">
          {image ? (
            <div>
              <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-black/30">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.url} alt={image.prompt} className="max-h-[560px] w-full object-contain" />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <a href={image.url} download className="btn btn-sm">
                  <Download size={13} /> Download
                </a>
                <button className="btn btn-sm" onClick={() => useAsWallpaper(image.url)}>
                  Set as app wallpaper
                </button>
                <span className="text-[0.65rem] text-[#6f7083]">
                  {image.width > 0 ? `${image.width} × ${image.height} · ` : ""}
                  generated with the free service
                </span>
              </div>
              <p className="mt-2 text-[0.7rem] leading-relaxed text-[#8b8b9e]">{image.prompt}</p>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 py-14 text-center">
              <ImageIcon size={22} className="text-[#5f6074]" />
              <p className="mt-3 text-[0.82rem] text-[#8b8b9e]">Your image appears here.</p>
              <p className="mt-1 max-w-sm text-[0.7rem] leading-relaxed text-[#5f6074]">
                Generation runs through Pollinations, a free third-party service. It can be busy or slow. A failure is
                shown as a failure, never as a finished image.
              </p>
            </div>
          )}
        </div>
      </section>

      <aside className="space-y-4">
        <section className="panel p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">Daily allowance</h3>
            <span className="chip chip-accent">Free</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${pct}%`, background: "linear-gradient(90deg, var(--t-accent), var(--t-accent-2))" }}
            />
          </div>
          <p className="mt-2 text-[0.72rem] text-[#8b8b9e]">
            {quota ? `${quota.used} used · ${quota.remaining} left · resets 00:00 UTC` : "Sign in to see your quota."}
          </p>
          <p className="mt-3 text-[0.66rem] leading-relaxed text-[#6f7083]">
            Image generation is free during the beta and uses a shared public inference service. The daily cap keeps the
            free service usable for everyone. No payment is taken.
          </p>
        </section>

        <section className="panel p-4">
          <h3 className="text-sm font-medium">Recent images</h3>
          {!quota || quota.jobs.length === 0 ? (
            <p className="mt-2 text-[0.72rem] leading-relaxed text-[#6f7083]">No generations yet.</p>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2">
              {quota.jobs.map((job) => (
                <button
                  key={job.id}
                  className="group relative overflow-hidden rounded-lg border border-white/[0.07] bg-black/30 text-left"
                  onClick={() => {
                    if (job.status === "complete" && job.url) {
                      setImage({
                        url: job.url,
                        prompt: job.prompt,
                        width: 0,
                        height: 0,
                        createdAt: job.created_at,
                      });
                    }
                  }}
                  title={job.error ?? job.prompt}
                >
                  {job.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={job.url} alt={job.prompt} loading="lazy" className="aspect-square w-full object-cover transition-transform group-hover:scale-105" />
                  ) : (
                    <div className="grid aspect-square w-full place-items-center p-2 text-center text-[0.6rem] text-rose-200">
                      Failed
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </section>
      </aside>
    </div>
  );
}
