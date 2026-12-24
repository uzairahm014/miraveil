"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Empty, ErrorText, Field, LabShell, Notice, SectionTitle } from "./common";

/* ================================================================== */
/* 12. Voice Experience                                                */
/* ================================================================== */

const VOICE_PRESETS = [
  "Welcome to Miraveil. The city is quiet, the lights are low, and the next episode is ready.",
  "Tonight in Neon Downtown: rain on the glass, a train above the street, and one more chapter before sleep.",
  "Sakura District at dusk. Lanterns on, petals in the air, and a cup of tea waiting at the end of the lane.",
];

function VoiceExperience() {
  const [text, setText] = useState(VOICE_PRESETS[0]);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceURI, setVoiceURI] = useState("");
  const [rate, setRate] = useState(1);
  const [pitch, setPitch] = useState(1);
  const [status, setStatus] = useState<"idle" | "speaking" | "paused" | "unsupported">("idle");
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    const ok = typeof window !== "undefined" && "speechSynthesis" in window;
    setSupported(ok);
    if (!ok) {
      setStatus("unsupported");
      return;
    }
    const synth = window.speechSynthesis;
    const load = () => {
      const list = synth.getVoices();
      setVoices(list);
      setVoiceURI((current) => current || list[0]?.voiceURI || "");
    };
    load();
    synth.addEventListener("voiceschanged", load);
    return () => {
      synth.removeEventListener("voiceschanged", load);
      synth.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedVoice = voices.find((voice) => voice.voiceURI === voiceURI) ?? null;

  const speak = () => {
    if (!supported) {
      setError("This browser does not provide the Web Speech API. Try current Chrome, Edge or Safari.");
      return;
    }
    const clean = text.trim();
    if (!clean) {
      setError("Write something to speak first.");
      return;
    }
    setError(null);
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(clean.slice(0, 2000));
    try {
      if (selectedVoice) utterance.voice = selectedVoice;
    } catch {
      /* fall back to the browser default voice */
    }
    utterance.rate = Math.max(0.5, Math.min(2, rate));
    utterance.pitch = Math.max(0.5, Math.min(2, pitch));
    utterance.onstart = () => setStatus("speaking");
    utterance.onend = () => setStatus("idle");
    utterance.onerror = (event) => {
      if (event.error === "interrupted" || event.error === "canceled") return;
      setError(`The browser voice stopped: ${event.error}. Try another installed voice.`);
      setStatus("idle");
    };
    utteranceRef.current = utterance;
    synth.speak(utterance);
    setStatus("speaking");
  };

  const pause = () => {
    if (!supported) return;
    window.speechSynthesis.pause();
    setStatus("paused");
  };

  const resume = () => {
    if (!supported) return;
    window.speechSynthesis.resume();
    setStatus("speaking");
  };

  const stop = () => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setStatus("idle");
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
      <section className="panel p-5">
        <SectionTitle right={<span className="chip" data-testid="voice-status">{status === "unsupported" ? "Not supported" : status}</span>}>
          Text to speech
        </SectionTitle>
        <Field label="Text" hint="Uses the voices installed in your browser. The text is not uploaded to Miraveil.">
          <textarea data-testid="voice-text" className="input min-h-[140px] px-3 py-2" value={text} onChange={(event) => setText(event.target.value)} placeholder="Type or paste text to speak" />
        </Field>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Voice">
            <select data-testid="voice-select" className="input px-3 py-2" value={voiceURI} onChange={(event) => setVoiceURI(event.target.value)} disabled={!voices.length}>
              {voices.length === 0 ? <option value="">No voices reported</option> : null}
              {voices.map((voice) => (
                <option key={voice.voiceURI} value={voice.voiceURI}>
                  {voice.name} ({voice.lang}){voice.default ? " · default" : ""}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Rate ${rate.toFixed(1)}×`}>
              <input data-testid="voice-rate" type="range" min={0.5} max={2} step={0.1} value={rate} onChange={(event) => setRate(Number(event.target.value))} className="w-full" />
            </Field>
            <Field label={`Pitch ${pitch.toFixed(1)}`}>
              <input data-testid="voice-pitch" type="range" min={0.5} max={2} step={0.1} value={pitch} onChange={(event) => setPitch(Number(event.target.value))} className="w-full" />
            </Field>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" data-testid="voice-speak-btn" className="btn btn-primary btn-sm" onClick={speak} disabled={!supported}>
            Speak
          </button>
          <button type="button" data-testid="voice-pause-btn" className="btn btn-sm" onClick={pause} disabled={!supported || status !== "speaking"}>
            Pause
          </button>
          <button type="button" data-testid="voice-resume-btn" className="btn btn-sm" onClick={resume} disabled={!supported || status !== "paused"}>
            Resume
          </button>
          <button type="button" data-testid="voice-stop-btn" className="btn btn-sm" onClick={stop} disabled={!supported}>
            Stop
          </button>
        </div>
        <ErrorText error={error} testId="voice-error" />
        {status === "unsupported" ? (
          <p className="mt-3 rounded-xl border border-amber-300/30 bg-amber-400/10 px-3 py-2 text-[0.76rem] leading-relaxed text-amber-100">
            This browser has no speech synthesis. The rest of the app still works; try a current desktop browser for voice.
          </p>
        ) : null}
        <p className="mt-3 text-[0.68rem] leading-relaxed text-[#71728a]">
          The voice quality depends on the voices your operating system or browser provides. Some systems have only one or two. Nothing is recorded and no microphone is used.
        </p>
      </section>

      <aside className="panel h-fit p-5">
        <SectionTitle>Preset scripts</SectionTitle>
        <div className="space-y-2">
          {VOICE_PRESETS.map((preset, index) => (
            <button
              key={preset}
              type="button"
              data-testid={`voice-preset-${index}`}
              className="w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left text-[0.78rem] leading-relaxed text-[#c9c9d8] transition hover:border-cyan-300/40"
              onClick={() => {
                setText(preset);
                setError(null);
              }}
            >
              {preset}
            </button>
          ))}
        </div>
        <h3 className="mt-5 text-[0.72rem] font-bold uppercase tracking-[0.14em] text-[#9a9ab0]">This browser</h3>
        <p className="mt-2 text-[0.74rem] leading-relaxed text-[#9a9ab0]">
          {voices.length ? `${voices.length} voice${voices.length === 1 ? "" : "s"} reported. Active: ${selectedVoice ? `${selectedVoice.name} (${selectedVoice.lang})` : "browser default"}.` : "No installed voices were reported. Speak may still use a system default."}
        </p>
        <p className="mt-2 text-[0.64rem] text-[#71728a]">Speech runs on your device through the Web Speech API.</p>
      </aside>
    </div>
  );
}

/* ================================================================== */
/* 14. Image Understanding                                             */
/* ================================================================== */

type PaletteColour = { hex: string; share: number };
type ImageAnalysis = {
  fileName: string;
  fileSize: number;
  width: number;
  height: number;
  aspect: string;
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  palette: PaletteColour[];
  summary: string;
};

function channelHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, "0")).join("")}`;
}

async function analyzeImage(file: File): Promise<ImageAnalysis> {
  if (!file.type.startsWith("image/")) throw new Error("That file is not an image.");
  if (file.size > 20 * 1024 * 1024) throw new Error("Use an image smaller than 20 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = new window.Image();
    image.decoding = "async";
    image.src = url;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("The browser could not read that image format."));
    });
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("The image has no readable size.");
    const maxSide = 420;
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("This browser blocked the image canvas.");
    ctx.drawImage(image, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);
    let sumLum = 0;
    let sumLumSq = 0;
    let sumSat = 0;
    let sumWarm = 0;
    let pixels = 0;
    const buckets = new Map<string, { r: number; g: number; b: number; n: number }>();
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3] / 255;
      if (alpha < 0.4) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sumLum += lum;
      sumLumSq += lum * lum;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      sumSat += sat;
      sumWarm += (r - b) / 255;
      const key = `${r >> 4}-${g >> 4}-${b >> 4}`;
      const bucket = buckets.get(key);
      if (bucket) {
        bucket.r += r;
        bucket.g += g;
        bucket.b += b;
        bucket.n += 1;
      } else {
        buckets.set(key, { r, g, b, n: 1 });
      }
      pixels += 1;
    }
    if (!pixels) throw new Error("The image has no visible pixels.");
    const meanLum = sumLum / pixels;
    const variance = Math.max(0, sumLumSq / pixels - meanLum * meanLum);
    const brightness = Math.round((meanLum / 255) * 100);
    const contrast = Math.round((Math.sqrt(variance) / 128) * 100);
    const saturation = Math.round((sumSat / pixels) * 100);
    const warmth = Math.round((sumWarm / pixels) * 100);
    const total = pixels;
    const palette = [...buckets.values()]
      .sort((a, b) => b.n - a.n)
      .slice(0, 6)
      .map((bucket) => ({
        hex: channelHex(bucket.r / bucket.n, bucket.g / bucket.n, bucket.b / bucket.n),
        share: Math.round((bucket.n / total) * 100),
      }));
    const ratio = image.naturalWidth / image.naturalHeight;
    const aspect = ratio > 1.45 ? "wide" : ratio < 0.72 ? "portrait" : "near square";
    const lightWord = brightness > 66 ? "bright" : brightness < 34 ? "dark" : "mid-tone";
    const contrastWord = contrast > 32 ? "high contrast" : contrast < 16 ? "soft contrast" : "balanced contrast";
    const colourWord = saturation > 46 ? "colourful" : saturation < 16 ? "muted" : "moderately saturated";
    const warmthWord = warmth > 8 ? "warm" : warmth < -8 ? "cool" : "neutral";
    const summary = `A ${lightWord}, ${contrastWord} image with a ${colourWord} and ${warmthWord} palette. The ${aspect} frame is ${image.naturalWidth}×${image.naturalHeight}.`;
    return {
      fileName: file.name,
      fileSize: file.size,
      width: image.naturalWidth,
      height: image.naturalHeight,
      aspect,
      brightness,
      contrast,
      saturation,
      warmth,
      palette,
      summary,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function ImageUnderstanding() {
  const [preview, setPreview] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<ImageAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  const handleFile = useCallback(async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setAnalysis(null);
    setPreview((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(file);
    });
    try {
      setAnalysis(await analyzeImage(file));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not read the image.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  return (
    <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
      <section className="panel p-5">
        <SectionTitle>Upload an image</SectionTitle>
        <label
          className={`grid cursor-pointer place-items-center rounded-2xl border-2 border-dashed px-5 py-10 text-center transition ${dragging ? "border-cyan-300/70 bg-cyan-400/[0.08]" : "border-white/15 bg-white/[0.02] hover:border-cyan-300/40"}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            void handleFile(event.dataTransfer.files?.[0]);
          }}
        >
          <input
            data-testid="image-input"
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
          <span className="text-[0.9rem] font-semibold text-white">{busy ? "Reading pixels…" : "Drop an image or click to choose"}</span>
          <span className="mt-1 text-[0.72rem] text-[#8b8b9e]">PNG, JPEG, WebP, GIF · up to 20 MB</span>
        </label>
        <ErrorText error={error} testId="image-error" />
        {preview ? (
          <div className="mt-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img data-testid="image-preview" src={preview} alt="Uploaded preview" className="max-h-72 w-full rounded-xl border border-white/10 object-contain bg-black/30" />
          </div>
        ) : null}
        <p className="mt-3 text-[0.68rem] leading-relaxed text-[#71728a]">
          The image is read on this device with a canvas and never leaves the browser. This app reads pixels only: it does not identify characters, objects or the anime a screenshot comes from.
        </p>
      </section>

      <section className="panel p-5">
        <SectionTitle>Pixel report</SectionTitle>
        {!analysis ? (
          <Empty>No image analysed yet. Choose an image to get its size, light, contrast, saturation, warmth and six-colour palette.</Empty>
        ) : (
          <div data-testid="image-result">
            <p className="text-[0.84rem] font-semibold text-white">{analysis.fileName}</p>
            <p className="text-[0.68rem] text-[#8b8b9e]">
              {(analysis.fileSize / 1024).toFixed(0)} KB · {analysis.aspect} frame
            </p>
            <p data-testid="image-summary" className="mt-2 text-[0.82rem] leading-relaxed text-[#c9c9d8]">{analysis.summary}</p>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <p className="text-[0.6rem] uppercase tracking-[0.1em] text-[#8b8b9e]">Size</p>
                <p data-testid="image-dimensions" className="mt-0.5 font-mono text-[0.8rem] font-bold text-white">{analysis.width}×{analysis.height}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <p className="text-[0.6rem] uppercase tracking-[0.1em] text-[#8b8b9e]">Brightness</p>
                <p data-testid="image-brightness" className="mt-0.5 font-mono text-[0.8rem] font-bold text-white">{analysis.brightness}%</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <p className="text-[0.6rem] uppercase tracking-[0.1em] text-[#8b8b9e]">Contrast</p>
                <p data-testid="image-contrast" className="mt-0.5 font-mono text-[0.8rem] font-bold text-white">{analysis.contrast}%</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <p className="text-[0.6rem] uppercase tracking-[0.1em] text-[#8b8b9e]">Saturation</p>
                <p data-testid="image-saturation" className="mt-0.5 font-mono text-[0.8rem] font-bold text-white">{analysis.saturation}%</p>
              </div>
            </div>
            <div className="mt-3">
              <div className="flex items-center justify-between text-[0.72rem]">
                <span className="text-[#9a9ab0]">Warm ↔ cool balance</span>
                <span className="font-mono font-bold text-white">{analysis.warmth > 0 ? `+${analysis.warmth}` : analysis.warmth}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-gradient-to-r from-sky-400 via-white/20 to-amber-400">
                <div className="mx-auto h-full w-1 bg-white" style={{ marginLeft: `${50 + Math.max(-45, Math.min(45, analysis.warmth))}%` }} />
              </div>
            </div>
            <h3 className="mt-4 text-[0.68rem] font-bold uppercase tracking-[0.14em] text-[#9a9ab0]">Dominant colours</h3>
            <div data-testid="image-palette" className="mt-2 grid gap-2 sm:grid-cols-2">
              {analysis.palette.map((colour) => (
                <div key={colour.hex} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5">
                  <span className="h-6 w-6 flex-none rounded-md border border-white/20" style={{ background: colour.hex }} />
                  <span className="font-mono text-[0.68rem] text-[#d6d6e4]">{colour.hex}</span>
                  <span className="ml-auto text-[0.64rem] text-[#8b8b9e]">{colour.share}%</span>
                </div>
              ))}
            </div>
            <Notice text="Palette colours are quantised averages of the visible pixels, not a designer palette." testId="image-note" />
          </div>
        )}
      </section>
    </div>
  );
}

/* ================================================================== */
/* export                                                              */
/* ================================================================== */

export function MediaApp({ slug }: { slug: "voice-experience" | "image-understanding" }) {
  return (
    <LabShell slug={slug}>
      {slug === "voice-experience" ? <VoiceExperience /> : null}
      {slug === "image-understanding" ? <ImageUnderstanding /> : null}
    </LabShell>
  );
}
