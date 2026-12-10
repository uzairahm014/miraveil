import { averageSpeed, projectEnd, sourceTimeAt, speedAt, valueAt, type Project } from "./types";
import { renderFrame, type MediaMap } from "./render";

export type ExportFormat = {
  mime: string;
  label: string;
  extension: string;
  videoCodec: string;
};

export function supportedFormats(): ExportFormat[] {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") return [];
  const candidates: ExportFormat[] = [
    { mime: 'video/mp4;codecs="avc1.42E01E,mp4a.40.2"', label: "MP4 · H.264 + AAC", extension: "mp4", videoCodec: "H.264" },
    { mime: "video/mp4", label: "MP4 (browser encoder)", extension: "mp4", videoCodec: "MP4" },
    { mime: 'video/webm;codecs="vp9,opus"', label: "WebM · VP9 + Opus", extension: "webm", videoCodec: "VP9" },
    { mime: 'video/webm;codecs="vp8,opus"', label: "WebM · VP8 + Opus", extension: "webm", videoCodec: "VP8" },
    { mime: "video/webm", label: "WebM", extension: "webm", videoCodec: "VP8/VP9" },
  ];
  return candidates.filter((format) => {
    try {
      return MediaRecorder.isTypeSupported(format.mime);
    } catch {
      return false;
    }
  });
}

export type ExportOptions = {
  project: Project;
  media: MediaMap;
  getBlob: (assetId: string) => Promise<Blob | null>;
  format?: ExportFormat;
  fps?: number;
  bitrate?: number;
  width?: number;
  height?: number;
  includeAudio: boolean;
  onStage: (stage: string) => void;
  onProgress: (progress: number) => void;
  signal: AbortSignal;
};

export type ExportResult = {
  blob: Blob;
  mime: string;
  extension: string;
  audioIncluded: boolean;
  duration: number;
  width: number;
  height: number;
  fps: number;
  capturedFps: number;
  note: string;
};

async function buildAudioMix(
  project: Project,
  getBlob: (assetId: string) => Promise<Blob | null>,
  onStage: (stage: string) => void,
): Promise<AudioBuffer | null> {
  const duration = projectEnd(project);
  const sampleRate = 44100;
  const audioClips = project.clips.filter(
    (clip) => (clip.kind === "audio" || clip.kind === "video") && clip.assetId && clip.volume > 0,
  );
  if (audioClips.length === 0) return null;

  const OfflineCtor =
    window.OfflineAudioContext ??
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!OfflineCtor) return null;
  const ctx = new OfflineCtor(2, Math.ceil(duration * sampleRate), sampleRate);
  const cache = new Map<string, AudioBuffer | null>();
  let sources = 0;

  for (const clip of audioClips) {
    const track = project.tracks.find((t) => t.id === clip.trackId);
    if (!track || track.muted) continue;
    if (!clip.assetId) continue;
    onStage(`Decoding audio · ${clip.name}`);
    let buffer: AudioBuffer | null | undefined = cache.get(clip.assetId);
    if (buffer === undefined) {
      try {
        const blob = await getBlob(clip.assetId);
        if (!blob) {
          cache.set(clip.assetId, null);
          buffer = null;
        } else {
          buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
          cache.set(clip.assetId, buffer);
        }
      } catch {
        buffer = null;
        cache.set(clip.assetId, null);
      }
    }
    if (!buffer) continue;

    const speed = Math.max(0.05, averageSpeed(clip));
    const offset = Math.min(clip.inPoint, Math.max(0, buffer.duration - 0.05));
    const sourceSeconds = Math.min(Math.max(0, buffer.duration - offset), clip.duration * speed);
    if (sourceSeconds <= 0.02) continue;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = Math.min(4, Math.max(0.25, speed));
    const gain = ctx.createGain();
    const baseVolume = valueAt(clip, "volume", 0);
    gain.gain.setValueAtTime(Math.max(0, Math.min(1, baseVolume)), clip.start);
    const volumeKeys = clip.keyframes
      .filter((key) => key.property === "volume")
      .sort((a, b) => a.time - b.time);
    for (const key of volumeKeys) {
      const when = clip.start + Math.max(0, Math.min(clip.duration, key.time));
      gain.gain.linearRampToValueAtTime(Math.max(0, Math.min(1, key.value)), when);
    }
    source.connect(gain).connect(ctx.destination);
    source.start(clip.start, offset, sourceSeconds);
    sources++;
  }

  if (sources === 0) return null;
  onStage("Mixing audio track");
  return ctx.startRendering();
}

function pickFormat(): ExportFormat | null {
  const formats = supportedFormats();
  return formats[0] ?? null;
}

export async function exportTimeline(options: ExportOptions): Promise<ExportResult> {
  const { project, media, signal, onStage, onProgress, includeAudio } = options;
  if (typeof MediaRecorder === "undefined") {
    throw new Error("This browser does not support MediaRecorder, so export cannot run here.");
  }
  const format = options.format ?? pickFormat();
  if (!format) {
    throw new Error("This browser reports no supported recording format. Try Chrome or Edge.");
  }

  onStage("Preparing audio");
  const audioBuffer = includeAudio ? await buildAudioMix(project, options.getBlob, onStage) : null;
  if (signal.aborted) throw new DOMException("Export cancelled", "AbortError");

  const fps = Math.min(120, Math.max(12, options.fps ?? project.fps));
  const width = Math.min(7680, Math.max(320, Math.round(options.width ?? project.width)));
  const height = Math.min(7680, Math.max(240, Math.round(options.height ?? project.height)));
  if (width * height > 7680 * 4320) {
    throw new Error("This export is larger than 8K. Choose 8K or a smaller size.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas is unavailable, so export cannot run.");

  const duration = projectEnd(project);
  const stream = canvas.captureStream(fps);
  let audioContext: AudioContext | null = null;
  let audioSource: AudioBufferSourceNode | null = null;
  let audioDestination: MediaStreamAudioDestinationNode | null = null;

  if (audioBuffer) {
    audioContext = new AudioContext();
    audioDestination = audioContext.createMediaStreamDestination();
    audioSource = audioContext.createBufferSource();
    audioSource.buffer = audioBuffer;
    audioSource.connect(audioDestination);
    for (const track of audioDestination.stream.getAudioTracks()) stream.addTrack(track);
  }

  const recorder = new MediaRecorder(stream, {
    mimeType: format.mime,
    videoBitsPerSecond: options.bitrate ?? 6_000_000,
    audioBitsPerSecond: 128_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error("The recorder stopped with an error."));
  });

  const elements = [...media.values()].filter(
    (element): element is HTMLVideoElement | HTMLAudioElement =>
      element instanceof HTMLVideoElement || element instanceof HTMLAudioElement,
  );
  const previousMuted = elements.map((element) => element.muted);
  const previousRate = elements.map((element) => element.playbackRate);
  elements.forEach((element) => {
    element.muted = true;
    element.pause();
  });

  onStage("Rendering frames");
  renderFrame(ctx, project, 0, media);

  recorder.start(400);
  if (audioContext && audioSource) {
    await audioContext.resume();
    audioSource.start(audioContext.currentTime + 0.08);
  }

  const start = performance.now();
  let cancelled = false;
  let rendered = 0;

  const frame = () => {
    if (signal.aborted) {
      cancelled = true;
      if (recorder.state !== "inactive") recorder.stop();
      return;
    }
    const elapsed = Math.min(duration, (performance.now() - start) / 1000);
    renderFrame(ctx, project, elapsed, media);
    rendered += 1;

    for (const clip of project.clips) {
      if (clip.kind === "text" || clip.kind === "image" || !clip.assetId) continue;
      const element = media.get(clip.assetId);
      if (!(element instanceof HTMLVideoElement) && !(element instanceof HTMLAudioElement)) continue;
      const active = elapsed >= clip.start && elapsed < clip.start + clip.duration;
      if (!active) {
        if (!element.paused) element.pause();
        continue;
      }
      const local = elapsed - clip.start;
      const target = sourceTimeAt(clip, local);
      if (Math.abs(element.currentTime - target) > 0.4) {
        try {
          element.currentTime = target;
        } catch {
          /* seek may fail while metadata loads */
        }
      }
      element.playbackRate = Math.min(8, Math.max(0.0625, speedAt(clip, local)));
      if (element.paused) {
        void element.play().catch(() => undefined);
      }
    }

    onProgress(Math.min(1, elapsed / duration));
    if (elapsed >= duration) {
      if (recorder.state !== "inactive") recorder.stop();
      return;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  await stopped;
  onProgress(1);

  elements.forEach((element, index) => {
    element.pause();
    element.muted = previousMuted[index] ?? true;
    element.playbackRate = previousRate[index] ?? 1;
  });
  for (const track of stream.getVideoTracks()) track.stop();
  if (audioSource) {
    try {
      audioSource.stop();
    } catch {
      /* already stopped */
    }
  }
  if (audioContext) await audioContext.close().catch(() => undefined);

  if (cancelled) throw new DOMException("Export cancelled", "AbortError");

  const blob = new Blob(chunks, { type: format.mime.split(";")[0] });
  if (blob.size === 0) throw new Error("The recorder produced an empty file. Try a shorter timeline.");
  const capturedFps = duration > 0 ? rendered / duration : 0;
  return {
    blob,
    mime: format.mime,
    extension: format.extension,
    audioIncluded: Boolean(audioBuffer),
    duration,
    width,
    height,
    fps,
    capturedFps,
    note: `${audioBuffer ? "Real-time capture with a mixed audio track." : includeAudio ? "No decodable audio clip was found in the timeline, so this file is silent." : "Audio was switched off for this export."} Requested ${fps} fps at ${width}×${height}. The canvas updated ${capturedFps.toFixed(1)} times per second. This is not the frame rate stored in the file; the browser encoder decides that. Inspect the file before publishing.`
  };
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15_000);
}
