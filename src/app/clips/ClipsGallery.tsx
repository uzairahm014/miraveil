"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Download, Heart, Play, Scissors, Search, X } from "lucide-react";
import { removeClipFromLibrary, saveClipToLibrary } from "./actions";

export type Clip = {
  id: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  src: string;
  poster: string | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  duration: number | null;
  license: string;
};

const SAVED_KEY = "miraveil.clips.saved";

function seconds(value: number | null): string {
  if (!value || !Number.isFinite(value)) return "—";
  const whole = Math.round(value);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function resolution(clip: Clip): string {
  if (!clip.width || !clip.height) return "MP4";
  return `${clip.width}×${clip.height}`;
}

function ClipCard({ clip, saved, onToggleSave, onOpen }: { clip: Clip; saved: boolean; onToggleSave: () => void; onOpen: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [broken, setBroken] = useState(false);

  return (
    <article className="group overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0c0d14]">
      <div
        className="relative aspect-video cursor-pointer overflow-hidden bg-[#080910]"
        onClick={onOpen}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onOpen();
          }
        }}
        onMouseEnter={() => {
          const video = videoRef.current;
          if (video) void video.play().catch(() => undefined);
        }}
        onMouseLeave={() => {
          const video = videoRef.current;
          if (video) {
            video.pause();
            video.currentTime = 0;
          }
        }}
      >
        {broken ? (
          <div className="grid h-full place-items-center px-4 text-center text-[0.72rem] text-[#8b8b9e]">
            The file is missing from public/clips. Re-run the asset pipeline.
          </div>
        ) : (
          <video
            ref={videoRef}
            src={clip.src}
            poster={clip.poster ?? undefined}
            muted
            loop
            playsInline
            preload="metadata"
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
            onError={() => setBroken(true)}
          />
        )}
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20" />
        <span className="absolute left-2.5 top-2.5 rounded-full border border-white/15 bg-black/55 px-2 py-0.5 text-[0.6rem] uppercase tracking-wider text-[#d5d5e2] backdrop-blur">
          {clip.category}
        </span>
        <span className="absolute bottom-2.5 right-2.5 rounded-full bg-black/60 px-2 py-0.5 text-[0.6rem] text-[#d5d5e2] backdrop-blur">
          {seconds(clip.duration)}
        </span>
        <span className="absolute inset-0 grid place-items-center opacity-0 transition-opacity group-hover:opacity-100">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-white/90 text-[#07070c] shadow-xl">
            <Play size={16} fill="currentColor" />
          </span>
        </span>
      </div>
      <div className="p-3.5">
        <div className="flex items-start justify-between gap-2">
          <button onClick={onOpen} className="min-w-0 text-left">
            <h3 className="truncate text-[0.84rem] font-medium">{clip.title}</h3>
            <p className="mt-0.5 text-[0.65rem] text-[#61627a]">
              {resolution(clip)}
              {clip.fps ? ` · ${clip.fps} fps` : ""}
            </p>
          </button>
          <button
            onClick={onToggleSave}
            className="icon-btn h-8 w-8 shrink-0"
            aria-label={saved ? "Remove from saved" : "Save clip"}
            aria-pressed={saved}
          >
            <Heart size={13} fill={saved ? "currentColor" : "none"} className={saved ? "text-[#fb7185]" : ""} />
          </button>
        </div>
        <div className="mt-3 flex items-center gap-1.5">
          <a href={clip.src} download className="btn btn-sm flex-1">
            <Download size={12} /> Download
          </a>
          <a href="/editor" className="btn btn-sm flex-1">
            <Scissors size={12} /> Editor
          </a>
        </div>
      </div>
    </article>
  );
}

export default function ClipsGallery({
  clips,
  categories,
  signedIn,
  initialSaved,
}: {
  clips: Clip[];
  categories: string[];
  signedIn: boolean;
  initialSaved: string[];
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [savedOnly, setSavedOnly] = useState(false);
  const [saved, setSaved] = useState<string[]>(initialSaved);
  const [open, setOpen] = useState<Clip | null>(null);
  const [copied, setCopied] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SAVED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const local = parsed.filter((item): item is string => typeof item === "string");
          setSaved((current) => [...new Set([...current, ...local])]);
        }
      }
    } catch {
      /* ignore corrupt local data */
    }
  }, []);

  function toggleSave(clip: Clip) {
    const wasSaved = saved.includes(clip.id);
    const next = wasSaved ? saved.filter((item) => item !== clip.id) : [...saved, clip.id];
    setSaved(next);
    setSyncError(null);
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(next));
    } catch {
      /* storage may be blocked */
    }
    if (!signedIn) return;
    void (async () => {
      const result = wasSaved
        ? await removeClipFromLibrary(clip.id)
        : await saveClipToLibrary({ id: clip.id, title: clip.title, src: clip.src, category: clip.category });
      if (!result.ok) {
        setSaved((current) => (wasSaved ? [...new Set([...current, clip.id])] : current.filter((item) => item !== clip.id)));
        setSyncError(result.error ?? "Could not sync your library.");
        try {
          localStorage.setItem(SAVED_KEY, JSON.stringify(wasSaved ? [...new Set([...next, clip.id])] : next.filter((item) => item !== clip.id)));
        } catch {
          /* ignore */
        }
      }
    })();
  }

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return clips.filter((clip) => {
      if (category !== "All" && clip.category !== category) return false;
      if (savedOnly && !saved.includes(clip.id)) return false;
      if (!term) return true;
      return (
        clip.title.toLowerCase().includes(term) ||
        clip.category.toLowerCase().includes(term) ||
        clip.description.toLowerCase().includes(term) ||
        clip.tags.some((tag) => tag.toLowerCase().includes(term))
      );
    });
  }, [clips, query, category, savedOnly, saved]);

  return (
    <div>
      <div className="panel mb-5 flex flex-col gap-3 p-3 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="flex min-w-0 flex-1 items-center gap-2.5 rounded-full border border-white/10 bg-black/30 px-3.5 py-2">
            <Search size={15} className="text-[#8b8b9e]" />
            <span className="sr-only">Search clips</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search transitions, glitch, grain…"
              className="min-w-0 flex-1 bg-transparent text-[0.82rem] outline-none placeholder:text-[#61627a]"
            />
            {query && (
              <button onClick={() => setQuery("")} aria-label="Clear search" className="text-[#8b8b9e] hover:text-white">
                <X size={14} />
              </button>
            )}
          </label>
          <button
            className={`btn btn-sm ${savedOnly ? "chip-accent" : ""}`}
            onClick={() => setSavedOnly((current) => !current)}
            aria-pressed={savedOnly}
          >
            <Heart size={12} fill={savedOnly ? "currentColor" : "none"} /> Saved · {saved.length}
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {["All", ...categories].map((item) => (
            <button
              key={item}
              className="chip"
              onClick={() => setCategory(item)}
              style={
                category === item
                  ? {
                      borderColor: "color-mix(in srgb, var(--t-accent) 55%, transparent)",
                      background: "color-mix(in srgb, var(--t-accent) 16%, transparent)",
                      color: "white",
                    }
                  : undefined
              }
              aria-pressed={category === item}
            >
              {item}
            </button>
          ))}
          <span className="ml-auto self-center text-[0.66rem] text-[#61627a]">
            {filtered.length} of {clips.length}
          </span>
        </div>
      </div>

      {syncError && (
        <div className="mb-4 rounded-xl border border-[#fb7185]/40 bg-[#fb7185]/10 px-4 py-2.5 text-[0.76rem] text-[#fecdd3]" role="status">
          {syncError} The clip is still saved on this device.
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="panel px-6 py-14 text-center">
          <p className="text-sm text-[#8b8b9e]">No clips match that filter.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((clip) => (
            <ClipCard
              key={clip.id}
              clip={clip}
              saved={saved.includes(clip.id)}
              onToggleSave={() => toggleSave(clip)}
              onOpen={() => setOpen(clip)}
            />
          ))}
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
          <button className="absolute inset-0 bg-black/80 backdrop-blur-md" aria-label="Close clip" onClick={() => setOpen(null)} />
          <div className="glass relative z-10 w-full max-w-4xl overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-3">
              <div className="min-w-0">
                <p className="eyebrow truncate">{open.category}</p>
                <h2 className="display truncate text-lg">{open.title}</h2>
              </div>
              <button className="icon-btn" onClick={() => setOpen(null)} aria-label="Close clip">
                <X size={16} />
              </button>
            </div>
            <div className="bg-black">
              <video src={open.src} poster={open.poster ?? undefined} controls autoPlay loop playsInline className="max-h-[62vh] w-full" />
            </div>
            <div className="flex flex-wrap items-center gap-2 p-4">
              <span className="chip">{resolution(open)}</span>
              {open.fps ? <span className="chip">{open.fps} fps</span> : null}
              <span className="chip">{seconds(open.duration)}</span>
              {open.tags.slice(0, 3).map((tag) => (
                <span key={tag} className="chip">
                  #{tag}
                </span>
              ))}
              <div className="ml-auto flex flex-wrap gap-2">
                <button
                  className="btn btn-sm"
                  onClick={() => toggleSave(open)}
                  aria-pressed={saved.includes(open.id)}
                >
                  <Heart size={12} fill={saved.includes(open.id) ? "currentColor" : "none"} />
                  {saved.includes(open.id) ? (signedIn ? "Saved to library" : "Saved on device") : "Save clip"}
                </button>
                <button
                  className="btn btn-sm"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(new URL(open.src, window.location.origin).toString());
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1600);
                    } catch {
                      setCopied(false);
                    }
                  }}
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy link"}
                </button>
                <a href={open.src} download className="btn btn-primary btn-sm">
                  <Download size={12} /> Download
                </a>
              </div>
            </div>
            <p className="px-4 pb-4 text-[0.65rem] text-[#61627a]">
              {open.license}
              {open.description ? ` · ${open.description}` : ""}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
