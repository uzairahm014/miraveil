"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, Trash2, UploadCloud, X, CheckCircle2 } from "lucide-react";
import { uploadFile } from "@/lib/client-upload";
import type { WallpaperCardData } from "./types";

export default function UploadPanel({ signedIn, defaultOpen = false }: { signedIn: boolean; defaultOpen?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [uploads, setUploads] = useState<WallpaperCardData[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const loadUploads = useCallback(async () => {
    try {
      const res = await fetch("/api/wallpapers/upload");
      if (res.ok) {
        const data = (await res.json()) as { items: WallpaperCardData[] };
        setUploads(data.items);
      }
    } catch {
      /* no session or network */
    }
  }, []);

  useEffect(() => {
    if (open && signedIn) void loadUploads();
  }, [open, signedIn, loadUploads]);

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0] ?? null;
    setError(null);
    setDone(null);
    if (!next) {
      setFile(null);
      return;
    }
    const video = next.type.startsWith("video/");
    const limit = video ? 8 * 1024 * 1024 : 2 * 1024 * 1024;
    if (next.size > limit) {
      setError(video ? "Videos up to 8 MB. Choose a shorter clip." : "Images up to 2 MB. Choose a smaller image.");
      setFile(null);
      return;
    }
    setFile(next);
    if (!title) setTitle(next.name.replace(/\.[^.]+$/, ""));
  }

  async function submit() {
    if (!file) {
      setError("Choose a video or image first.");
      return;
    }
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const res = await uploadFile("/api/wallpapers/upload", file, { title });
      const data = (await res.json()) as { error?: string; item?: WallpaperCardData };
      if (!res.ok) {
        setError(data.error ?? "The upload failed.");
        return;
      }
      setDone(data.item?.kind === "live" ? "Live wallpaper uploaded. Preview it below." : "Wallpaper uploaded.");
      setFile(null);
      setTitle("");
      if (inputRef.current) inputRef.current.value = "";
      await loadUploads();
      router.refresh();
    } catch {
      setError("Network error during the upload.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this wallpaper and its file?")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/wallpapers/upload?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setError(data.error ?? "Could not delete that upload.");
        return;
      }
      setUploads((current) => current.filter((item) => item.id !== id));
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="upload" className="panel mt-10 overflow-hidden">
      <button className="flex w-full items-center justify-between gap-3 p-5 text-left" onClick={() => setOpen((value) => !value)}>
        <span className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.06]">
            <UploadCloud size={16} />
          </span>
          <span>
            <span className="block text-[0.88rem] font-medium">Upload your own wallpaper</span>
            <span className="mt-0.5 block text-[0.7rem] text-[#8b8b9e]">JPEG, PNG or WebP up to 2 MB · MP4, WebM or MOV up to 8 MB</span>
          </span>
        </span>
        <span className="chip">{open ? "Close" : "Open"}</span>
      </button>

      {open && (
        <div className="border-t border-white/[0.07] p-5">
          {!signedIn ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[0.8rem] text-[#a6a6b8]">Sign in to upload your own stills or live wallpapers.</p>
              <Link href="/login?next=/wallpapers%23upload" className="btn btn-primary btn-sm">
                Sign in
              </Link>
            </div>
          ) : (
            <>
              <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
                <label className="flex cursor-pointer flex-col justify-center rounded-xl border border-dashed border-white/15 bg-black/20 px-3 py-3 text-[0.75rem] text-[#a6a6b8] hover:border-white/30">
                  <input
                    ref={inputRef}
                    type="file"
                    accept=".mp4,.webm,.mov,.jpg,.jpeg,.png,.webp,video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={pick}
                  />
                  <span className="truncate">{file ? file.name : "Choose a file"}</span>
                  <span className="mt-1 text-[0.65rem] text-[#61627a]">
                    {file
                      ? `${(file.size / (1024 * 1024)).toFixed(1)} MB · ${file.type || "unknown type"}`
                      : "Images up to 2 MB become stills. Videos up to 8 MB become live wallpapers."}
                  </span>
                </label>
                <input
                  className="input self-center"
                  placeholder="Title (optional)"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={90}
                  aria-label="Wallpaper title"
                />
                <button className="btn btn-primary self-center" onClick={submit} disabled={busy}>
                  {busy ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />}
                  {busy ? "Uploading…" : "Upload"}
                </button>
              </div>

              <p className="mt-2 text-[0.66rem] leading-relaxed text-[#61627a]">
                Only upload work you own or have permission to share. Images up to 2 MB, videos up to 8 MB. Your file is stored
                in Miraveil's database, not rehosted elsewhere.
              </p>

              {error && <p className="mt-3 flex items-center gap-2 text-[0.75rem] text-[#fca5a5]"><X size={13} /> {error}</p>}
              {done && <p className="mt-3 flex items-center gap-2 text-[0.75rem] text-emerald-300"><CheckCircle2 size={13} /> {done}</p>}

              {uploads.length > 0 && (
                <div className="mt-5">
                  <p className="eyebrow mb-2">Your uploads · {uploads.length}</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                    {uploads.map((item) => (
                      <div key={item.id} className="group relative overflow-hidden rounded-xl border border-white/10 bg-black/30">
                        {item.thumb ? (
                          item.kind === "live" ? (
                            <video src={item.thumb} muted loop playsInline preload="metadata" className="aspect-video w-full object-cover" />
                          ) : (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={item.thumb} alt={item.title} loading="lazy" className="aspect-video w-full object-cover" />
                          )
                        ) : (
                          <div className="aspect-video w-full bg-white/[0.04]" />
                        )}
                        <div className="flex items-center justify-between gap-1 p-2">
                          <span className="truncate text-[0.65rem] text-[#c9c9d8]">{item.title}</span>
                          <button
                            onClick={() => remove(item.id)}
                            className="text-[#71728a] hover:text-[#fca5a5]"
                            aria-label={`Delete ${item.title}`}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                        <span className="absolute left-1.5 top-1.5 chip bg-black/60 text-[0.55rem]">{item.kind}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
