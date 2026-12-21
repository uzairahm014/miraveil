"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Film,
  ImageDown,
  Loader2,
  MonitorPlay,
  Square,
  Upload,
  X,
} from "lucide-react";
import type { MediaMap } from "./render";
import { renderFrame } from "./render";
import { projectEnd, type Project } from "./types";
import {
  downloadBlob,
  exportTimeline,
  supportedFormats,
  type ExportFormat,
  type ExportResult,
} from "./export";

type Props = {
  open: boolean;
  onClose: () => void;
  project: Project;
  media: MediaMap;
  playhead: number;
  signedIn: boolean;
  getBlob: (assetId: string) => Promise<Blob | null>;
  onNotify: (text: string, tone?: "info" | "error") => void;
  onPublish: (input: { file: File; title: string; caption: string }) => Promise<string>;
};

type Resolution = { id: string; label: string; width: number; height: number; disabled?: boolean };

const EIGHT_K_PIXELS = 7680 * 4320;

function isEightKSize(width: number, height: number): boolean {
  return width * height >= EIGHT_K_PIXELS;
}

function fallbackOffer(project: Project): string {
  const aspect = project.width / project.height;
  if (Math.abs(aspect - 9 / 16) < 0.05) return "the 1080p and 720p story sizes";
  if (Math.abs(aspect - 1) < 0.05) return "the 1080p and 720p square sizes";
  if (Math.abs(aspect - 4 / 3) < 0.05) return "the 4K and Full HD sizes";
  return "the 4K and 1080p sizes";
}

function resolutionsFor(project: Project, eightK: boolean): Resolution[] {
  const aspect = project.width / project.height;
  const list: Resolution[] = [];
  if (eightK || !isEightKSize(project.width, project.height)) {
    list.push({ id: "project", label: `Project · ${project.width}×${project.height}`, width: project.width, height: project.height });
  }
  const add = (id: string, label: string, width: number, height: number) => {
    if (width === project.width && height === project.height) return;
    if (!list.some((item) => item.width === width && item.height === height)) {
      list.push({ id, label, width, height });
    }
  };
  if (Math.abs(aspect - 16 / 9) < 0.05) {
    if (eightK) add("8k", "8K UHD · 7680×4320", 7680, 4320);
    add("4k", "4K · 3840×2160", 3840, 2160);
    add("1440", "1440p · 2560×1440", 2560, 1440);
    add("1080", "Full HD · 1920×1080", 1920, 1080);
    add("720", "HD · 1280×720", 1280, 720);
  } else if (Math.abs(aspect - 4 / 3) < 0.05) {
    add("4k-43", "4K · 3840×2880", 3840, 2880);
    add("1440-43", "1440p · 1920×1440", 1920, 1440);
    add("1080-43", "Full HD · 1440×1080", 1440, 1080);
  } else if (Math.abs(aspect - 9 / 16) < 0.05) {
    if (eightK) add("story-8k", "8K story · 4320×7680", 4320, 7680);
    add("story-1440", "1440p story · 1440×2560", 1440, 2560);
    add("story-1080", "Story · 1080×1920", 1080, 1920);
    add("story-720", "Story · 720×1280", 720, 1280);
  } else if (Math.abs(aspect - 1) < 0.05) {
    add("square-1440", "Square · 1440×1440", 1440, 1440);
    add("square-1080", "Square · 1080×1080", 1080, 1080);
    add("square-720", "Square · 720×720", 720, 720);
  }
  return list;
}

const BITRATES = [
  { value: 4_000_000, label: "4 Mbps · small file" },
  { value: 8_000_000, label: "8 Mbps · balanced" },
  { value: 14_000_000, label: "14 Mbps · high" },
  { value: 24_000_000, label: "24 Mbps · maximum" },
];

function slug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || "miraveil-edit";
}

function bytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

async function probePresetEncoder(
  format: ExportFormat,
  width: number,
  height: number,
  fps: number,
): Promise<{ ok: boolean; reason: string }> {
  if (width * height <= 1920 * 1080 && fps <= 30) return { ok: true, reason: "" };
  let canvas: HTMLCanvasElement | null = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    canvas.width = 0;
    canvas.height = 0;
    return { ok: false, reason: `The browser refused a ${width}×${height} canvas.` };
  }
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder;
  try {
    stream = canvas.captureStream(fps);
    recorder = new MediaRecorder(stream, { mimeType: format.mime, videoBitsPerSecond: 2_000_000 });
  } catch {
    stream?.getTracks().forEach((track) => track.stop());
    canvas.width = 0;
    canvas.height = 0;
    return { ok: false, reason: `The encoder rejected a ${width}×${height} stream (${format.videoCodec}).` };
  }
  return new Promise((resolve) => {
    let settled = false;
    let drawTimer: number | null = null;
    const finish = (ok: boolean, reason: string) => {
      if (settled) return;
      settled = true;
      if (drawTimer !== null) window.clearInterval(drawTimer);
      if (recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          /* already stopping */
        }
      }
      stream?.getTracks().forEach((track) => track.stop());
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
        canvas = null;
      }
      resolve({ ok, reason });
    };
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) finish(true, `${format.videoCodec} produced data at ${width}×${height} ${fps} fps.`);
    };
    recorder.onerror = () => finish(false, "The encoder stopped with an error during the preset test.");
    try {
      recorder.start(120);
      context.fillStyle = "#101020";
      context.fillRect(0, 0, Math.min(64, width), Math.min(64, height));
      drawTimer = window.setInterval(() => {
        if (!canvas) return;
        context.fillStyle = "#101020";
        context.fillRect(0, 0, Math.min(160, width), Math.min(160, height));
      }, Math.max(16, Math.round(1000 / fps)));
      setTimeout(() => finish(false, "The preset test did not produce data in 2.5 seconds."), 2500);
    } catch {
      finish(false, "The preset test could not start.");
    }
  });
}

let eightKProbePromise: Promise<{ ok: boolean; reason: string }> | null = null;

function probeEightKOnce(): Promise<{ ok: boolean; reason: string }> {
  eightKProbePromise ??= probeEightKEncoder();
  return eightKProbePromise;
}

async function probeEightKEncoder(): Promise<{ ok: boolean; reason: string }> {
  const format = supportedFormats()[0];
  if (!format) return { ok: false, reason: "No recording format is available in this browser." };
  let canvas: HTMLCanvasElement | null = document.createElement("canvas");
  canvas.width = 7680;
  canvas.height = 4320;
  const context = canvas.getContext("2d");
  if (!context) {
    canvas.width = 0;
    canvas.height = 0;
    return { ok: false, reason: "The browser refused a 7680×4320 canvas." };
  }
  context.fillStyle = "#101020";
  context.fillRect(0, 0, 64, 64);
  const stream = canvas.captureStream(1);
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, { mimeType: format.mime, videoBitsPerSecond: 1_500_000 });
  } catch {
    stream.getTracks().forEach((track) => track.stop());
    canvas.width = 0;
    canvas.height = 0;
    return { ok: false, reason: `The encoder rejected an 8K recording stream (${format.videoCodec}).` };
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean, reason: string) => {
      if (settled) return;
      settled = true;
      if (recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          /* already stopping */
        }
      }
      stream.getTracks().forEach((track) => track.stop());
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
        canvas = null;
      }
      resolve({ ok, reason });
    };
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) finish(true, `${format.videoCodec} produced 8K data in a short encoder test.`);
    };
    recorder.onerror = () => finish(false, "The encoder stopped with an error during the 8K test.");
    try {
      recorder.start(120);
      context.fillRect(0, 0, 64, 64);
      setTimeout(() => {
        if (canvas) context.fillRect(0, 0, 128, 128);
      }, 250);
      setTimeout(() => finish(false, "The 8K encoder test did not produce data in 2.5 seconds."), 2500);
    } catch {
      finish(false, "The 8K encoder test could not start.");
    }
  });
}

function seconds(value: number): string {
  const m = Math.floor(value / 60);
  const s = Math.round(value % 60);
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export function ExportDialog({ open, onClose, project, media, playhead, signedIn, getBlob, onNotify, onPublish }: Props) {
  const [formats, setFormats] = useState<ExportFormat[]>([]);
  const [formatMime, setFormatMime] = useState("");
  const [resolution, setResolution] = useState("project");
  const [fps, setFps] = useState(30);
  const [bitrate, setBitrate] = useState(8_000_000);
  const [includeAudio, setIncludeAudio] = useState(true);
  const [running, setRunning] = useState(false);
  const [stage, setStage] = useState("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [stillBusy, setStillBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishedHref, setPublishedHref] = useState<string | null>(null);
  const [publishTitle, setPublishTitle] = useState(project.name);
  const [publishCaption, setPublishCaption] = useState("");
  const [presetCheck, setPresetCheck] = useState<{ key: string; checking: boolean; ok: boolean; reason: string }>({
    key: "",
    checking: false,
    ok: true,
    reason: "",
  });
  const encoderProbeDoneRef = useRef(false);
  const [capability, setCapability] = useState({
    eightK: false,
    highFps: false,
    cores: 0,
    memory: 0,
    checked: false,
    reason: "",
  });
  const abortRef = useRef<AbortController | null>(null);

  const duration = projectEnd(project);
  const resolutions = resolutionsFor(project, capability.eightK);
  const activeResolution = resolutions.find((item) => item.id === resolution) ?? resolutions[0];
  const activeFormat = formats.find((item) => item.mime === formatMime) ?? formats[0] ?? null;
  const clipCount = project.clips.length;
  const audioClips = project.clips.filter((clip) => (clip.kind === "audio" || clip.kind === "video") && clip.assetId).length;
  const presetKey = `${activeFormat?.mime ?? "none"}|${activeResolution.width}x${activeResolution.height}|${fps}`;
  const presetReady = presetCheck.key === presetKey && !presetCheck.checking;
  const presetBlocked = presetReady && !presetCheck.ok;
  const presetPending = !presetReady;

  useEffect(() => {
    if (!open) return;
    const list = supportedFormats();
    setFormats(list);
    setFormatMime((current) => (list.some((item) => item.mime === current) ? current : list[0]?.mime ?? ""));
    setFps(project.fps);
    setResolution("project");
    setResult(null);
    setPublishTitle(project.name);
    setPublishCaption("");
    setPublishError(null);
    setPublishedHref(null);
    setError(null);
    setProgress(0);
    setStage("");
    const cores = navigator.hardwareConcurrency ?? 0;
    const memory = Number((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 0);
    const formats = list;
    encoderProbeDoneRef.current = false;
    setCapability({
      eightK: false,
      highFps: formats.length > 0 && cores >= 4,
      cores,
      memory,
      checked: false,
      reason: "Testing the encoder with one 8K frame before offering 8K.",
    });
    let cancelled = false;
    void probeEightKOnce().then((result) => {
      if (cancelled) return;
      encoderProbeDoneRef.current = true;
      setCapability({
        eightK: result.ok,
        highFps: formats.length > 0 && cores >= 4,
        cores,
        memory,
        checked: true,
        reason: result.reason,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [open, project.fps]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !running) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, running, onClose]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!open || !activeFormat || !capability.checked || !encoderProbeDoneRef.current) return;
    let cancelled = false;
    setPresetCheck({ key: presetKey, checking: true, ok: true, reason: "" });
    void probePresetEncoder(activeFormat, activeResolution.width, activeResolution.height, fps).then((checked) => {
      if (cancelled) return;
      setPresetCheck({ key: presetKey, checking: false, ok: checked.ok, reason: checked.reason });
    });
    return () => {
      cancelled = true;
    };
  }, [open, presetKey, activeFormat, activeResolution.width, activeResolution.height, fps, capability.checked]);

  if (!open) return null;

  async function start() {
    if (running) return;
    if (!activeFormat) {
      setError("This browser did not report a supported recording format. Use Chrome or Edge.");
      return;
    }
    if (presetPending) {
      setError("Wait for the preset test to finish, then start the export.");
      return;
    }
    if (presetBlocked) {
      setError(`This browser cannot encode this preset. ${presetCheck.reason} Choose another resolution or frame rate.`);
      return;
    }
    if (fps === 120 && !capability.highFps) {
      setError("120 fps is not available on this device. Choose 60 fps or lower.");
      return;
    }
    if (!capability.eightK && isEightKSize(activeResolution.width, activeResolution.height)) {
      setError(`The 8K encoder test did not pass, so this render was not started. Choose ${fallbackOffer(project)} instead.`);
      return;
    }
    if (activeResolution.width * activeResolution.height > 7680 * 4320) {
      setError("This size is larger than 8K. Choose 8K or a smaller size.");
      return;
    }
    setRunning(true);
    setError(null);
    setResult(null);
    setProgress(0);
    setStage("Testing this preset");
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const preflight = await probePresetEncoder(activeFormat, activeResolution.width, activeResolution.height, fps);
      if (!preflight.ok) {
        throw new Error(
          `This browser cannot encode ${activeResolution.label} at ${fps} fps with ${activeFormat.videoCodec}. ${preflight.reason} Choose 1080p, 1440p at 30 fps, or the other format.`,
        );
      }
      setStage("Preparing");
      const output = await exportTimeline({
        project,
        media,
        getBlob,
        format: activeFormat,
        fps,
        bitrate,
        includeAudio,
        width: activeResolution.width,
        height: activeResolution.height,
        onStage: (next) => setStage(next),
        onProgress: (value) => setProgress(Math.max(0, Math.min(1, value))),
        signal: controller.signal,
      });
      setResult(output);
      setStage("Finished");
      onNotify(`Export ready · ${bytes(output.blob.size)}`);
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === "AbortError") {
        setStage("Cancelled");
        setProgress(0);
        onNotify("Export cancelled. No file was made.", "error");
      } else {
        const message = caught instanceof Error ? caught.message : "The export failed.";
        setError(message);
        setStage("");
      }
    } finally {
      abortRef.current = null;
      setRunning(false);
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  function close() {
    if (running || publishing || stillBusy) return;
    onClose();
  }

  async function exportStill() {
    if (stillBusy) return;
    const hasVisibleClip = project.clips.some(
      (clip) => clip.kind !== "audio" && clip.start <= playhead && playhead < clip.start + clip.duration,
    );
    if (!hasVisibleClip) {
      onNotify("Move the playhead over an image, video or title before exporting a still.", "error");
      return;
    }
    setStillBusy(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = project.width;
      canvas.height = project.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("This browser could not create the image canvas.");
      renderFrame(context, project, playhead, media);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((value) => (value ? resolve(value) : reject(new Error("The PNG image could not be encoded."))), "image/png");
      });
      downloadBlob(blob, `${slug(project.name)}-frame-${Math.floor(playhead * 1000)}.png`);
      onNotify(`PNG still saved · ${bytes(blob.size)}`);
    } catch (caught) {
      onNotify(caught instanceof Error ? caught.message : "Could not export this image frame.", "error");
    } finally {
      setStillBusy(false);
    }
  }

  async function publish() {
    if (!result || publishing || result.blob.size > 200 * 1024 * 1024) return;
    setPublishing(true);
    setPublishError(null);
    try {
      const title = publishTitle.trim().slice(0, 120) || project.name;
      const file = new File([result.blob], `${slug(title)}.${result.extension}`, { type: result.mime });
      const href = await onPublish({ file, title, caption: publishCaption.trim().slice(0, 2000) });
      setPublishedHref(href);
      onNotify("Your edit is published in the community feed.");
    } catch (caught) {
      setPublishError(caught instanceof Error ? caught.message : "The edit could not be published.");
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center px-3 py-6">
      <button className="absolute inset-0 bg-black/75 backdrop-blur-md" aria-label="Close export panel" onClick={close} />
      <div className="relative z-10 flex max-h-full w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0a0b12] shadow-[0_40px_120px_rgba(0,0,0,0.7)]">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg" style={{ background: "color-mix(in srgb, var(--t-accent) 22%, transparent)" }}>
              <Film size={15} />
            </span>
            <div>
              <p className="text-[0.85rem] font-medium">Export edit</p>
              <p className="text-[0.65rem] text-[#7c7d90]">
                {project.width}×{project.height} source · {clipCount} clips · {seconds(duration)}
              </p>
            </div>
          </div>
          <button className="icon-btn h-8 w-8" onClick={close} disabled={running} aria-label="Close export panel">
            <X size={15} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <section className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
            <div>
              <p className="flex items-center gap-2 text-[0.74rem] font-medium text-[#d7d7e3]"><ImageDown size={13} /> Photo / frame export</p>
              <p className="mt-1 text-[0.64rem] leading-relaxed text-[#7c7d90]">Export the edited image at the playhead as a full-size PNG.</p>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => void exportStill()} disabled={stillBusy || running}>
              {stillBusy ? <Loader2 size={13} className="animate-spin" /> : <ImageDown size={13} />}
              {stillBusy ? "Saving PNG…" : "Export still"}
            </button>
          </section>

          {formats.length === 0 ? (
            <div className="rounded-xl border border-amber-400/25 bg-amber-400/[0.07] p-4 text-[0.78rem] leading-relaxed text-amber-100">
              <p className="flex items-center gap-2 font-medium">
                <AlertTriangle size={14} /> No encoder is available in this browser
              </p>
              <p className="mt-1.5 text-amber-100/80">
                MediaRecorder reported no supported video format. Export is blocked here. Chrome or Edge on desktop usually supports WebM and sometimes MP4.
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-[0.72rem] leading-relaxed text-[#a6a6b8]">
                <p className="flex items-center gap-2 text-[#d7d7e3]">
                  <MonitorPlay size={13} /> Real-time capture
                </p>
                <p className="mt-1.5">
                  The editor records the preview canvas for the full {seconds(duration)} of the timeline. Keep this tab visible until it
                  finishes. Cancel at any time; no partial file is offered as a success.
                </p>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[0.7rem] text-[#a6a6b8]">Format</span>
                  <select
                    className="input mt-1 py-2 text-[0.78rem]"
                    value={activeFormat?.mime ?? ""}
                    onChange={(event) => setFormatMime(event.target.value)}
                    disabled={running}
                  >
                    {formats.map((format) => (
                      <option key={format.mime} value={format.mime}>
                        {format.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[0.7rem] text-[#a6a6b8]">Resolution</span>
                  <select
                    className="input mt-1 py-2 text-[0.78rem]"
                    value={activeResolution.id}
                    onChange={(event) => setResolution(event.target.value)}
                    disabled={running}
                  >
                    {resolutions.map((item) => (
                      <option key={item.id} value={item.id} disabled={item.disabled}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[0.7rem] text-[#a6a6b8]">Frame rate</span>
                  <select
                    className="input mt-1 py-2 text-[0.78rem]"
                    value={fps}
                    onChange={(event) => setFps(Number(event.target.value))}
                    disabled={running}
                  >
                    {[24, 25, 30, 50, 60, 120].map((value) => (
                      <option key={value} value={value} disabled={value === 120 && !capability.highFps}>
                        {value} fps{value === 120 ? (capability.highFps ? " · capture rate shown after export" : " · not available") : ""}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[0.7rem] text-[#a6a6b8]">Video bitrate</span>
                  <select
                    className="input mt-1 py-2 text-[0.78rem]"
                    value={bitrate}
                    onChange={(event) => setBitrate(Number(event.target.value))}
                    disabled={running}
                  >
                    {BITRATES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] px-3 py-2.5">
                <span>
                  <span className="block text-[0.76rem]">Include audio</span>
                  <span className="mt-0.5 block text-[0.65rem] text-[#7c7d90]">
                    {audioClips === 0
                      ? "No audio or video clips are in this timeline, so the file will be silent."
                      : `${audioClips} clip${audioClips === 1 ? "" : "s"} will be mixed at their timeline volume.`}
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={includeAudio}
                  onChange={(event) => setIncludeAudio(event.target.checked)}
                  disabled={running}
                  className="h-4 w-4 accent-cyan-400"
                />
              </label>

              <div className="mt-3 flex items-start gap-2 text-[0.65rem] leading-relaxed text-[#6d6e82]">
                <Square size={11} className="mt-0.5 shrink-0" />
                <p>
                  Speed ramps are rendered by sampling the source at the remapped time. Slow motion uses frame blending, not optical
                  flow. The exported file matches the preview, including this limit.
                </p>
              </div>

              <div className={`mt-3 rounded-xl border p-3 text-[0.65rem] leading-relaxed ${capability.eightK ? "border-cyan-400/20 bg-cyan-400/[0.05] text-cyan-100/80" : "border-amber-400/25 bg-amber-400/[0.06] text-amber-100/80"}`}>
                <p className="font-medium text-[0.72rem]">
                  {!capability.checked
                    ? "Testing the 8K encoder"
                    : capability.eightK
                      ? "8K passed a short encoder test"
                      : "8K is not available in this browser"}
                </p>
                <p className="mt-1">
                  {!capability.checked
                    ? capability.reason
                    : capability.eightK
                      ? `${capability.reason} This device reports ${capability.cores || "unknown"} CPU threads${capability.memory ? ` and ${capability.memory} GB memory` : ""}. A long 8K render can still drop frames. The result reports the measured capture rate.`
                      : `${capability.reason} Offered instead: ${fallbackOffer(project)}. 8K cannot be selected.`}
                </p>
              </div>

              {presetBlocked && (
                <div className="mt-3 rounded-xl border border-rose-400/30 bg-rose-500/[0.08] p-3 text-[0.7rem] leading-relaxed text-rose-100">
                  <p className="flex items-center gap-2 font-medium">
                    <AlertTriangle size={13} /> This preset is disabled
                  </p>
                  <p className="mt-1 text-rose-100/80">
                    {presetCheck.reason} Choose another resolution or frame rate.
                  </p>
                </div>
              )}

              {(running || progress > 0) && !result && (
                <div className="mt-4 rounded-xl border border-white/[0.08] bg-black/25 p-3">
                  <div className="flex items-center justify-between text-[0.7rem] text-[#c9c9d8]">
                    <span className="flex items-center gap-2">
                      {running ? <Loader2 size={12} className="animate-spin" /> : null}
                      {stage || "Working"}
                    </span>
                    <span className="font-mono tabular-nums text-[#8b8b9e]">{Math.round(progress * 100)}%</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full transition-[width] duration-200"
                      style={{ width: `${Math.round(progress * 100)}%`, background: "linear-gradient(90deg, var(--t-accent), var(--t-accent-2))" }}
                    />
                  </div>
                </div>
              )}

              {error && (
                <div className="mt-4 rounded-xl border border-rose-400/30 bg-rose-500/[0.08] p-3 text-[0.75rem] leading-relaxed text-rose-100">
                  <p className="flex items-center gap-2 font-medium">
                    <AlertTriangle size={13} /> Export failed
                  </p>
                  <p className="mt-1 text-rose-100/80">{error}</p>
                </div>
              )}

              {result && (
                <div className="mt-4 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.06] p-3.5">
                  <p className="flex items-center gap-2 text-[0.8rem] font-medium text-emerald-100">
                    <CheckCircle2 size={15} /> File encoded
                  </p>
                  <dl className="mt-2.5 grid grid-cols-2 gap-y-1.5 text-[0.68rem]">
                    <dt className="text-[#86a99b]">Size</dt>
                    <dd className="text-right font-mono tabular-nums text-emerald-50">{bytes(result.blob.size)}</dd>
                    <dt className="text-[#86a99b]">Format</dt>
                    <dd className="text-right text-emerald-50">{result.extension.toUpperCase()} · {result.mime.split(";")[0]}</dd>
                    <dt className="text-[#86a99b]">Length</dt>
                    <dd className="text-right font-mono tabular-nums text-emerald-50">{seconds(result.duration)}</dd>
                    <dt className="text-[#86a99b]">Resolution</dt>
                    <dd className="text-right font-mono tabular-nums text-emerald-50">{result.width}×{result.height}</dd>
                    <dt className="text-[#86a99b]">Requested fps</dt>
                    <dd className="text-right font-mono tabular-nums text-emerald-50">{result.fps} fps</dd>
                    <dt className="text-[#86a99b]">Canvas updates</dt>
                    <dd className="text-right font-mono tabular-nums text-emerald-50">{result.capturedFps.toFixed(1)}/s</dd>
                    <dt className="text-[#86a99b]">Audio</dt>
                    <dd className="text-right text-emerald-50">{result.audioIncluded ? "Included" : "Silent"}</dd>
                  </dl>
                  <p className="mt-2 text-[0.65rem] leading-relaxed text-emerald-100/70">
                    {result.note} Canvas updates are not the file frame rate; the browser encoder decides that. Check the downloaded file.
                  </p>
                  <button
                    className="btn btn-primary btn-sm mt-3 w-full"
                    onClick={() => {
                      downloadBlob(result.blob, `${slug(project.name)}-${Date.now()}.${result.extension}`);
                      onNotify("Download started.");
                    }}
                  >
                    <Download size={13} /> Download {result.extension.toUpperCase()}
                  </button>
                  <div className="mt-4 border-t border-emerald-100/10 pt-3">
                    <p className="flex items-center gap-2 text-[0.76rem] font-medium text-emerald-50"><Upload size={13} /> Share this edit</p>
                    <p className="mt-1 text-[0.64rem] leading-relaxed text-emerald-100/65">Publish the exported video so people can watch it in the Community · Edits feed. Upload limit: 200 MB.</p>
                    {!signedIn ? (
                      <p className="mt-2 text-[0.67rem] text-amber-100/80">Sign in to publish. Your project and export remain available here.</p>
                    ) : publishedHref ? (
                      <a href={publishedHref} onClick={close} className="btn btn-sm mt-3 w-full">View published edits</a>
                    ) : (
                      <>
                        <input className="input mt-3 py-2 text-[0.72rem]" aria-label="Edit title" maxLength={120} value={publishTitle} onChange={(event) => setPublishTitle(event.target.value)} placeholder="Edit title" disabled={publishing} />
                        <textarea className="input mt-2 min-h-16 resize-y py-2 text-[0.72rem]" aria-label="Edit caption" maxLength={2000} value={publishCaption} onChange={(event) => setPublishCaption(event.target.value)} placeholder="Caption (optional)" disabled={publishing} />
                        {result.blob.size > 200 * 1024 * 1024 && <p className="mt-2 text-[0.66rem] text-amber-100/80">This export exceeds the 200 MB upload limit. Lower the bitrate or resolution, then export again.</p>}
                        {publishError && <p className="mt-2 text-[0.68rem] text-rose-200">{publishError}</p>}
                        <button type="button" className="btn btn-primary btn-sm mt-3 w-full" onClick={() => void publish()} disabled={publishing || result.blob.size > 200 * 1024 * 1024}>
                          {publishing ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                          {publishing ? "Uploading and publishing…" : "Publish edit"}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] px-4 py-3">
          <span className="text-[0.63rem] text-[#646578]">
            {activeFormat ? `Encoder: ${activeFormat.videoCodec}` : "Encoder unavailable"}
          </span>
          <div className="flex items-center gap-2">
            {running ? (
              <button className="btn btn-sm" onClick={stop}>
                Cancel export
              </button>
            ) : (
              <button className="btn btn-sm" onClick={close}>
                Close
              </button>
            )}
            <button
              className="btn btn-primary btn-sm"
              onClick={() => void start()}
              disabled={running || !activeFormat || formats.length === 0 || presetPending || presetBlocked}
            >
              {running || presetPending ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
              {presetPending ? "Checking preset…" : running ? "Exporting…" : result ? "Export again" : "Start export"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
