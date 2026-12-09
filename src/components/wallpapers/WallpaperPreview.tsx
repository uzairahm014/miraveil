"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Heart,
  Info,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { WallpaperCardData } from "./types";

export default function WallpaperPreview({
  item,
  isPremium,
  signedIn,
  onClose,
  onLike,
}: {
  item: WallpaperCardData | null;
  isPremium: boolean;
  signedIn: boolean;
  onClose: () => void;
  onLike: (id: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [muted, setMuted] = useState(true);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    setNotice(null);
    setCopied(false);
    setMuted(true);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [item, onClose]);

  if (!item) return null;

  const source = item.source || item.external;
  const locked = false;
  void isPremium;

  async function download() {
    if (!item) return;
    if (locked) return;
    if (!item.local) {
      if (source) window.open(source, "_blank", "noopener,noreferrer");
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/wallpapers/download", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      const data = (await res.json()) as { url?: string; external?: string; error?: string };
      if (!res.ok) {
        setNotice(data.error ?? "The download could not start.");
        return;
      }
      if (data.url) {
        const extension = data.url.split(".").pop()?.split(/[?#]/)[0] ?? "";
        const slug = item.title.replace(/[^\w -]/g, "").trim() || "wallpaper";
        const link = document.createElement("a");
        link.href = data.url;
        link.download = extension ? `${slug}.${extension}` : slug;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setNotice("The file is downloading from this Miraveil server.");
      } else if (data.external) {
        window.open(data.external, "_blank", "noopener,noreferrer");
      }
    } catch {
      setNotice("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    const base = item?.kind === "live" ? "/wallpapers/live" : "/wallpapers";
    const url = `${window.location.origin}${base}?q=${encodeURIComponent(item?.title ?? "")}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice("Clipboard access was blocked by the browser.");
    }
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={item.title}>
      <button className="absolute inset-0 bg-black/85 backdrop-blur-md" onClick={onClose} aria-label="Close preview" />
      <div className="glass relative z-10 grid max-h-[92vh] w-full max-w-6xl overflow-hidden rounded-2xl lg:grid-cols-[1.65fr_1fr]">
        <div className="relative flex min-h-[220px] items-center justify-center bg-black/60">
          {item.kind === "live" && item.video ? (
            <video
              ref={videoRef}
              key={item.id}
              src={item.video}
              poster={item.thumb ?? undefined}
              autoPlay
              loop
              muted={muted}
              playsInline
              controls={false}
              className="max-h-[58vh] w-full bg-black object-contain lg:max-h-[92vh]"
              onError={() => setNotice("This video did not load. The source may block playback or have moved.")}
            />
          ) : item.thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.thumb} alt={item.title} className="max-h-[72vh] w-full object-contain" />
          ) : (
            <div className="p-10 text-center text-sm text-[#8b8b9e]">No preview file is available for this item.</div>
          )}

          {item.kind === "live" && item.video && (
            <button
              onClick={() => {
                setMuted((value) => {
                  if (videoRef.current) videoRef.current.muted = !value;
                  return !value;
                });
              }}
              className="icon-btn absolute bottom-3 right-3 bg-black/60"
              aria-label={muted ? "Unmute preview" : "Mute preview"}
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
          )}
          <span className="absolute left-3 top-3 chip bg-black/60">{item.kind === "live" ? "Live" : "Still"} · {item.style || "Original"}</span>
        </div>

        <div className="flex min-h-0 flex-col overflow-y-auto p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="eyebrow">{item.category || "Miraveil library"}</p>
              <h2 className="display mt-2 text-2xl leading-tight">{item.title}</h2>
            </div>
            <button className="icon-btn shrink-0" onClick={onClose} aria-label="Close">
              <X size={16} />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {item.anime && <span className="chip">{item.anime}</span>}
            {item.character && <span className="chip">{item.character}</span>}
            {item.orientation && <span className="chip">{item.orientation}</span>}
            {item.tags
              .split(";")
              .map((tag) => tag.trim())
              .filter(Boolean)
              .slice(0, 4)
              .map((tag) => (
                <span key={tag} className="chip">{tag}</span>
              ))}
          </div>

          <div className="mt-4 flex items-center gap-2">
            <button
              className="btn btn-sm"
              onClick={() => onLike(item.id)}
              aria-pressed={item.liked}
              title={signedIn ? "Save to favourites" : "Sign in to save"}
            >
              <Heart size={14} fill={item.liked ? "currentColor" : "none"} className={item.liked ? "text-[#f472b6]" : ""} />
              {item.likes} {item.likes === 1 ? "like" : "likes"}
            </button>
            <button className="btn btn-sm" onClick={copyLink}>
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy link"}
            </button>
          </div>

          <div className="mt-5 space-y-2.5">
            {item.local ? (
              <button className="btn btn-primary w-full" onClick={download} disabled={busy}>
                <Download size={15} /> {busy ? "Preparing…" : "Download this wallpaper"}
              </button>
            ) : source ? (
              <a href={source} target="_blank" rel="noopener noreferrer" className="btn btn-primary w-full">
                <ExternalLink size={15} /> Get it from the source
              </a>
            ) : (
              <p className="text-[0.78rem] text-[#8b8b9e]">No source link is recorded for this wallpaper.</p>
            )}

            {source && (item.local || locked) && (
              <a href={source} target="_blank" rel="noopener noreferrer" className="btn w-full text-[0.78rem]">
                <ExternalLink size={14} /> View the creator&apos;s page
              </a>
            )}

            <p className="text-[0.7rem] leading-relaxed text-[#71728a]">
              Every Miraveil feature is free while the community grows. Third-party files always open at their creator&apos;s page.
            </p>
          </div>

          {!item.local && (
            <p className="mt-4 flex gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-[0.7rem] leading-relaxed text-[#8b8b9e]">
              <Info size={14} className="mt-0.5 shrink-0" />
              This file is hosted by a third-party creator. Miraveil does not rehost it. The link is shown as recorded in the
              supplied dataset and has not been re-checked by this build.
            </p>
          )}

          {notice && <p className="mt-3 text-[0.72rem] text-[#c9c9d8]">{notice}</p>}

          {item.origin === "lively-csv" && (
            <p className="mt-5 border-t border-white/[0.07] pt-3 text-[0.66rem] leading-relaxed text-[#61627a]">
              Source: livelywallpaper.app / motionbgs.com dataset. Rights stay with the original creators. Do not redistribute
              files you do not own.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
