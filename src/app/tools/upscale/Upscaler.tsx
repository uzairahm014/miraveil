"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Download, ImageUp, Loader2, RefreshCw, Smartphone, Upload } from "lucide-react";

type Preset = {
  id: string;
  label: string;
  hint: string;
  width?: number;
  height?: number;
  factor?: number;
};

const PRESETS: Preset[] = [
  { id: "4k-uhd", label: "4K UHD", hint: "3840 × 2160 · 16:9 wallpapers", width: 3840, height: 2160 },
  { id: "4k-portrait", label: "4K vertical", hint: "2160 × 3840 · phones and shorts", width: 2160, height: 3840 },
  { id: "4k-square", label: "4K square", hint: "3840 × 3840 · posts and prints", width: 3840, height: 3840 },
  { id: "2x", label: "2× size", hint: "Double the source width and height", factor: 2 },
  { id: "4x", label: "4× size", hint: "Quadruple the source width and height", factor: 4 },
  { id: "1080p", label: "Full HD", hint: "1920 × 1080 · fast and light", width: 1920, height: 1080 },
];

const MAX_SIDE = 8192;
const MAX_PIXELS = 34_000_000;

function clampByte(value: number): number {
  return value < 0 ? 0 : value > 255 ? 255 : value;
}

/** Mild unsharp mask so upscaled line art stays crisp without halos. */
function sharpen(canvas: HTMLCanvasElement, amount = 0.42): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas;
  const source = ctx.getImageData(0, 0, width, height);
  const src = source.data;
  const out = new Uint8ClampedArray(src);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = (y * width + x) * 4;
      for (let c = 0; c < 3; c += 1) {
        const p = i + c;
        const blur =
          (src[p - 4 - width * 4] +
            src[p - width * 4] +
            src[p + 4 - width * 4] +
            src[p - 4] +
            src[p] +
            src[p + 4] +
            src[p - 4 + width * 4] +
            src[p + width * 4] +
            src[p + 4 + width * 4]) /
          9;
        out[p] = clampByte(src[p] + amount * (src[p] - blur));
      }
    }
  }
  ctx.putImageData(new ImageData(out, width, height), 0, 0);
}

function coverRect(sw: number, sh: number, dw: number, dh: number) {
  const scale = Math.max(dw / sw, dh / sh);
  const w = sw * scale;
  const h = sh * scale;
  return { x: (dw - w) / 2, y: (dh - h) / 2, w, h };
}

function containRect(sw: number, sh: number, dw: number, dh: number) {
  const scale = Math.min(dw / sw, dh / sh);
  const w = sw * scale;
  const h = sh * scale;
  return { x: (dw - w) / 2, y: (dh - h) / 2, w, h };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("This file could not be read as an image."));
    img.src = url;
  });
}

export default function Upscaler() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceSize, setSourceSize] = useState({ w: 0, h: 0 });
  const [presetId, setPresetId] = useState("4k-uhd");
  const [fit, setFit] = useState<"cover" | "contain">("cover");
  const [format, setFormat] = useState<"png" | "jpeg" | "webp">("png");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState("");
  const [resultInfo, setResultInfo] = useState<{ w: number; h: number; bytes: number; ms: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  useEffect(() => {
    return () => {
      if (resultUrl) URL.revokeObjectURL(resultUrl);
    };
  }, [resultUrl]);

  const useFile = useCallback(async (next: File | null) => {
    setError(null);
    setResultInfo(null);
    setResultUrl("");
    if (!next) return;
    if (!/^image\/(png|jpeg|webp)$/.test(next.type)) {
      setError("Choose a PNG, JPG or WebP image.");
      return;
    }
    if (next.size > 30 * 1024 * 1024) {
      setError("That image is larger than 30 MB. Use a smaller file.");
      return;
    }
    try {
      const url = URL.createObjectURL(next);
      const img = await loadImage(url);
      setFile(next);
      setSourceUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return url;
      });
      setSourceSize({ w: img.naturalWidth, h: img.naturalHeight });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "This image could not be opened.");
    }
  }, []);

  const target = (() => {
    const preset = PRESETS.find((item) => item.id === presetId) ?? PRESETS[0];
    if (!sourceSize.w) return { w: 0, h: 0 };
    let w: number;
    let h: number;
    if (preset.width && preset.height) {
      w = preset.width;
      h = preset.height;
    } else {
      w = sourceSize.w * (preset.factor ?? 2);
      h = sourceSize.h * (preset.factor ?? 2);
    }
    if (w > MAX_SIDE || h > MAX_SIDE) {
      const scale = Math.min(MAX_SIDE / w, MAX_SIDE / h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }
    if (w * h > MAX_PIXELS) {
      const scale = Math.sqrt(MAX_PIXELS / (w * h));
      w = Math.floor(w * scale);
      h = Math.floor(h * scale);
    }
    return { w, h };
  })();

  const run = useCallback(async () => {
    if (!file || !sourceUrl || !target.w) return;
    setBusy(true);
    setError(null);
    setResultInfo(null);
    setResultUrl("");
    const started = performance.now();
    try {
      const img = await loadImage(sourceUrl);
      // Grow in steps of at most 2x so edges stay smooth before sharpening.
      let current: HTMLCanvasElement | HTMLImageElement = img;
      let cw = img.naturalWidth;
      let ch = img.naturalHeight;
      const finalW = target.w;
      const finalH = target.h;
      while (cw * 2 < finalW || ch * 2 < finalH) {
        const stepW = Math.min(finalW, cw * 2);
        const stepH = Math.min(finalH, ch * 2);
        const step = document.createElement("canvas");
        step.width = stepW;
        step.height = stepH;
        const sctx = step.getContext("2d");
        if (!sctx) throw new Error("Your browser ran out of canvas memory.");
        sctx.imageSmoothingEnabled = true;
        sctx.imageSmoothingQuality = "high";
        sctx.drawImage(current, 0, 0, stepW, stepH);
        current = step;
        cw = stepW;
        ch = stepH;
      }
      const canvas = document.createElement("canvas");
      canvas.width = finalW;
      canvas.height = finalH;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Your browser ran out of canvas memory.");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      const srcW = img.naturalWidth;
      const srcH = img.naturalHeight;
      const box =
        fit === "cover"
          ? coverRect(srcW, srcH, finalW, finalH)
          : containRect(srcW, srcH, finalW, finalH);
      ctx.fillStyle = "#05050a";
      ctx.fillRect(0, 0, finalW, finalH);
      ctx.drawImage(current, box.x, box.y, box.w, box.h);
      sharpen(canvas);
      const mime = format === "png" ? "image/png" : format === "jpeg" ? "image/jpeg" : "image/webp";
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.94));
      if (!blob) throw new Error("The export failed. Try a smaller target size.");
      setResultUrl(URL.createObjectURL(blob));
      setResultInfo({ w: finalW, h: finalH, bytes: blob.size, ms: Math.round(performance.now() - started) });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The upscale failed on this device.");
    } finally {
      setBusy(false);
    }
  }, [file, sourceUrl, target.w, target.h, fit, format]);

  const download = () => {
    if (!resultUrl || !file) return;
    const base = file.name.replace(/\.[^.]+$/, "");
    const ext = format === "jpeg" ? "jpg" : format;
    const a = document.createElement("a");
    a.href = resultUrl;
    a.download = `${base}-${target.w}x${target.h}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="mx-auto max-w-6xl pb-16">
      <div className="pt-8">
        <p className="eyebrow flex items-center gap-2">
          <ImageUp size={12} /> Studio tool
        </p>
        <h1 className="display mt-3 text-4xl sm:text-5xl">4K Upscaler</h1>
        <p className="mt-3 max-w-2xl text-[0.9rem] leading-relaxed text-[#a6a6b8]">
          Upscale anime art, wallpapers, screenshots or photos to 4K. The upscaler grows the image in smooth steps,
          sharpens the lines and exports PNG, JPG or WebP. Everything runs on your device, so no image is uploaded.
        </p>
        <p className="mt-3 flex max-w-2xl items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-[0.76rem] leading-relaxed text-[#c2c2d4]">
          <Smartphone size={14} className="mt-0.5 shrink-0 text-[color:var(--t-accent-2)]" />
          <span>
            The full 4K upscaler is optimised for the Miraveil mobile and desktop apps. This browser tab uses the same
            engine, but very large images can stop on phones with low memory.
          </span>
        </p>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <div
            className="panel grid min-h-[320px] place-items-center p-5 text-center"
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              void useFile(event.dataTransfer.files?.[0] ?? null);
            }}
            style={dragging ? { borderColor: "var(--t-accent-2)" } : undefined}
            data-tested="upscale-drop"
          >
            {sourceUrl ? (
              <div className="w-full">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[0.72rem] text-[#a6a6b8]">
                  <span className="truncate">
                    {file?.name} · {sourceSize.w} × {sourceSize.h} · {(file ? file.size / 1024 / 1024 : 0).toFixed(2)} MB
                  </span>
                  <button type="button" className="btn btn-sm" onClick={() => inputRef.current?.click()}>
                    <RefreshCw size={12} /> Change image
                  </button>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resultUrl || sourceUrl}
                  alt="Image preview"
                  className="mx-auto max-h-[420px] w-auto max-w-full rounded-xl border border-white/10"
                />
              </div>
            ) : (
              <div>
                <Upload size={26} className="mx-auto text-[color:var(--t-accent-2)]" />
                <p className="display mt-3 text-xl">Drop an image here</p>
                <p className="mt-1 text-[0.78rem] text-[#a6a6b8]">PNG, JPG or WebP up to 30 MB</p>
                <button type="button" className="btn btn-primary mt-4" onClick={() => inputRef.current?.click()}>
                  <Upload size={14} /> Choose image
                </button>
              </div>
            )}
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              data-tested="upscale-input"
              onChange={(event) => void useFile(event.target.files?.[0] ?? null)}
            />
          </div>

          {sourceUrl && resultInfo && resultUrl && (
            <div className="panel p-4" data-tested="upscale-result">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="eyebrow">Ready</p>
                  <p className="mt-1 text-[0.85rem] text-white">
                    {resultInfo.w} × {resultInfo.h} · {(resultInfo.bytes / 1024 / 1024).toFixed(2)} MB ·{" "}
                    {(resultInfo.ms / 1000).toFixed(1)} s
                  </p>
                </div>
                <button type="button" className="btn btn-primary" onClick={download}>
                  <Download size={14} /> Download {format === "jpeg" ? "JPG" : format.toUpperCase()}
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="panel h-fit p-4">
          <p className="eyebrow">Upscale settings</p>
          <div className="mt-3 space-y-1.5">
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors"
                style={{
                  borderColor: presetId === preset.id ? "color-mix(in srgb, var(--t-accent) 55%, transparent)" : "rgba(255,255,255,0.08)",
                  background: presetId === preset.id ? "color-mix(in srgb, var(--t-accent) 14%, transparent)" : "rgba(255,255,255,0.02)",
                }}
                onClick={() => setPresetId(preset.id)}
                data-preset={preset.id}
              >
                <span>
                  <span className="block text-[0.82rem] text-white">{preset.label}</span>
                  <span className="block text-[0.66rem] text-[#8b8b9e]">{preset.hint}</span>
                </span>
                {presetId === preset.id && <span className="h-2 w-2 rounded-full bg-[color:var(--t-accent-2)]" />}
              </button>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <label className="text-[0.72rem] text-[#a6a6b8]">
              Shape
              <select
                className="input mt-1 w-full"
                value={fit}
                onChange={(event) => setFit(event.target.value as "cover" | "contain")}
              >
                <option value="cover">Fill frame</option>
                <option value="contain">Fit inside</option>
              </select>
            </label>
            <label className="text-[0.72rem] text-[#a6a6b8]">
              Format
              <select
                className="input mt-1 w-full"
                value={format}
                onChange={(event) => setFormat(event.target.value as "png" | "jpeg" | "webp")}
              >
                <option value="png">PNG</option>
                <option value="webp">WebP</option>
                <option value="jpeg">JPG</option>
              </select>
            </label>
          </div>

          {sourceSize.w > 0 && (
            <p className="mt-3 text-[0.72rem] text-[#8b8b9e]" data-tested="upscale-dims">
              {sourceSize.w} × {sourceSize.h} → <span className="text-white">{target.w} × {target.h}</span>
            </p>
          )}

          {error && (
            <p className="mt-3 flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-400/[0.06] px-3 py-2 text-[0.76rem] text-rose-200" role="alert">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {error}
            </p>
          )}

          <button
            type="button"
            className="btn btn-primary mt-4 w-full justify-center"
            disabled={!file || !target.w || busy}
            onClick={() => void run()}
            data-tested="upscale-run"
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <ImageUp size={15} />}
            {busy ? "Upscaling…" : "Upscale to 4K"}
          </button>
          <p className="mt-2 text-[0.66rem] leading-relaxed text-[#61627a]">
            Very large sizes use a lot of memory. If the tab stops, choose Full HD or 2×, or close other tabs. True 4K
            AI detail rebuild is planned for the mobile and desktop apps only.
          </p>
        </aside>
      </div>
    </div>
  );
}
