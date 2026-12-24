"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronLeft,
  Download,
  Loader2,
  PanelLeft,
  Redo2,
  Save,
  Scissors,
  Sparkles,
  SlidersHorizontal,
  Undo2,
  X,
} from "lucide-react";
import type { Asset, AssetKind, Clip, Project } from "./types";
import {
  clamp,
  defaultEffects,
  makeClip,
  makeStickerClip,
  projectEnd,
  sourceTimeAt,
  speedAt,
  uid,
  valueAt,
  withStandardTracks,
} from "./types";
import { UPLOAD_CHUNK_BYTES, UPLOAD_MAX_BYTES, UPLOAD_MAX_CHUNKS } from "@/lib/upload-constants";
import { uploadJson } from "@/lib/client-upload";
import { deleteMedia, getMedia, putMedia } from "./idb";
import { readLocalProject, readRecoveryBackup, saveLocalProject, saveRecoveryBackup } from "./local";
import { renderFrame, renderThumbnail, type MediaMap } from "./render";
import { MediaPanel, type LibraryTrack } from "./MediaPanel";
import { Inspector } from "./Inspector";
import { PreviewStage } from "./PreviewStage";
import { Timeline } from "./Timeline";
import { ExportDialog } from "./ExportDialog";

type Access = "ok" | "signin" | "missing";
type LoadState = "loading" | "ready" | "missing" | "signin";
type SaveState = "idle" | "saving" | "saved" | "local" | "error";

function cloneProject(project: Project): Project {
  return JSON.parse(JSON.stringify(project)) as Project;
}

function detectKind(file: File): AssetKind | null {
  if (file.type.startsWith("video/")) return "video";
  if (file.type.startsWith("audio/")) return "audio";
  if (file.type.startsWith("image/")) return "image";
  // Some systems report an empty MIME type for media files. Fall back to the file name.
  if (/\.(mp4|m4v|webm|mov|ogv|mkv)$/i.test(file.name)) return "video";
  if (/\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|weba)$/i.test(file.name)) return "audio";
  if (/\.(png|jpe?g|webp|gif|avif|bmp)$/i.test(file.name)) return "image";
  if (/\.(ttf|otf|woff2?)$/i.test(file.name)) return "font";
  return null;
}

function waitForMetadata(el: HTMLMediaElement): Promise<void> {
  return new Promise((resolve, reject) => {
    if (el.readyState >= 1) {
      resolve();
      return;
    }
    const timer = window.setTimeout(() => reject(new Error("Timed out reading this file. The browser may not support its codec.")), 9000);
    el.addEventListener(
      "loadedmetadata",
      () => {
        window.clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
    el.addEventListener(
      "error",
      () => {
        window.clearTimeout(timer);
        reject(new Error("This browser could not decode the file."));
      },
      { once: true },
    );
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default function EditorWorkspace({
  projectId,
  initialProject,
  signedIn,
  access,
}: {
  projectId: string;
  initialProject: Project | null;
  signedIn: boolean;
  access: Access;
}) {
  const [project, setProject] = useState<Project | null>(null);
  const projectRef = useRef<Project | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [pps, setPps] = useState(56);
  const [snap, setSnap] = useState(true);
  const [guides, setGuides] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: "info" | "error" } | null>(null);
  const [importing, setImporting] = useState(false);
  const [musicBusy, setMusicBusy] = useState<string | null>(null);
  const [mediaVersion, setMediaVersion] = useState(0);
  const [missingAssets, setMissingAssets] = useState<string[]>([]);
  const [showExport, setShowExport] = useState(false);
  const [drawer, setDrawer] = useState<"media" | "inspect" | null>(null);
  const [historyTick, setHistoryTick] = useState(0);
  const [busySaving, setBusySaving] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");

  const mediaRef = useRef<MediaMap>(new Map());
  const urlsRef = useRef<Map<string, string>>(new Map());
  const blobsRef = useRef<Map<string, Blob>>(new Map());
  const uploadPromisesRef = useRef<Map<string, Promise<string>>>(new Map());
  const uploadedIdsRef = useRef<Map<string, string>>(new Map());
  const mediaSyncErrorRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playheadRef = useRef(0);
  const undoRef = useRef<Project[]>([]);
  const redoRef = useRef<Project[]>([]);
  const toastTimer = useRef<number | null>(null);

  const activeProject = project;
  const selectedClip = activeProject?.clips.find((clip) => clip.id === selectedClipId) ?? null;
  const end = activeProject ? projectEnd(activeProject) : 12;

  const isRemote = signedIn && !projectId.startsWith("local-");

  const flash = useCallback((text: string, tone: "info" | "error" = "info") => {
    setToast({ text, tone });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  useEffect(() => {
    playheadRef.current = playhead;
  }, [playhead]);

  /* ------------------------------- load project ------------------------------ */

  const hydrateMedia = useCallback(async (target: Project) => {
    const missing: string[] = [];
    await Promise.all(
      target.assets.map(async (asset) => {
        if (asset.kind !== "font" && mediaRef.current.has(asset.id)) return;
        try {
          if (asset.uploadId) uploadedIdsRef.current.set(asset.id, asset.uploadId);
          let blob = blobsRef.current.get(asset.id) ?? (await getMedia(target.id, asset.id));
          if (!blob && asset.uploadId) {
            const response = await fetch(`/api/uploads/${asset.uploadId}`, { cache: "no-store" });
            if (response.ok) {
              blob = await response.blob();
              blobsRef.current.set(asset.id, blob);
              await putMedia(target.id, asset.id, blob).catch(() => undefined);
            }
          }
          if (!blob) {
            missing.push(asset.name);
            return;
          }
          blobsRef.current.set(asset.id, blob);
          let url = urlsRef.current.get(asset.id);
          if (!url) {
            url = URL.createObjectURL(blob);
            urlsRef.current.set(asset.id, url);
          }
          if (asset.kind === "font") {
            const family = asset.family ?? `MV ${asset.id}`;
            const face = new FontFace(family, `url(${url})`);
            await face.load();
            document.fonts.add(face);
            return;
          }
          if (asset.kind === "image") {
            const image = new Image();
            image.src = url;
            await image.decode().catch(
              () =>
                new Promise<void>((resolve, reject) => {
                  image.onload = () => resolve();
                  image.onerror = () => reject(new Error("Image failed to load"));
                }),
            );
            mediaRef.current.set(asset.id, image);
            return;
          }
          const element = document.createElement(asset.kind === "audio" ? "audio" : "video") as
            | HTMLVideoElement
            | HTMLAudioElement;
          if (element instanceof HTMLVideoElement) element.playsInline = true;
          element.preload = "auto";
          element.muted = false;
          element.src = url;
          await waitForMetadata(element);
          mediaRef.current.set(asset.id, element);
        } catch {
          missing.push(asset.name);
        }
      }),
    );
    setMissingAssets(missing);
    setMediaVersion((version) => version + 1);
  }, []);

  useEffect(() => {
    if (access === "signin") {
      setLoadState("signin");
      return;
    }
    const local = readLocalProject(projectId);
    const recovery = readRecoveryBackup(projectId);
    const candidates = [initialProject, local, recovery].filter((item): item is Project => Boolean(item));
    const chosen = candidates.sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    )[0];
    if (!chosen) {
      setLoadState("missing");
      return;
    }
    const normalized = withStandardTracks(chosen);
    projectRef.current = normalized;
    setProject(normalized);
    setPlayhead(0);
    setLoadState("ready");
    if (recovery && chosen === recovery) {
      flash("Restored the newest local copy from this browser.");
    } else if (local && initialProject && chosen === local) {
      flash("Restored a newer local autosave from this browser.");
    }
    void hydrateMedia(chosen);
    // Media hydration is intentionally one-shot per project.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  useEffect(() => {
    const elements = mediaRef.current;
    const urls = urlsRef.current;
    return () => {
      elements.forEach((element) => {
        if (element instanceof HTMLMediaElement) element.pause();
      });
      elements.clear();
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  /* --------------------------------- mutation -------------------------------- */

  const recordHistory = useCallback((before: Project) => {
    undoRef.current.push(cloneProject(before));
    if (undoRef.current.length > 60) undoRef.current.shift();
    redoRef.current = [];
    setHistoryTick((tick) => tick + 1);
  }, []);

  const applyProject = useCallback((next: Project) => {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    projectRef.current = stamped;
    setProject(stamped);
  }, []);

  const commit = useCallback(
    (updater: (draft: Project) => Project, history = true) => {
      const current = projectRef.current;
      if (!current) return;
      const before = cloneProject(current);
      const next = updater(cloneProject(current));
      if (history) recordHistory(before);
      applyProject(next);
    },
    [applyProject, recordHistory],
  );

  const undo = useCallback(() => {
    const previous = undoRef.current.pop();
    if (!previous) return;
    const current = projectRef.current;
    if (current) redoRef.current.push(cloneProject(current));
    applyProject(previous);
    setHistoryTick((tick) => tick + 1);
  }, [applyProject]);

  const redo = useCallback(() => {
    const next = redoRef.current.pop();
    if (!next) return;
    const current = projectRef.current;
    if (current) undoRef.current.push(cloneProject(current));
    applyProject(next);
    setHistoryTick((tick) => tick + 1);
  }, [applyProject]);

  /* --------------------------------- persistence ----------------------------- */

  const uploadAssetToAccount = useCallback(
    async (asset: Asset): Promise<string> => {
      if (asset.uploadId) return asset.uploadId;
      const known = uploadedIdsRef.current.get(asset.id);
      if (known) return known;
      const existing = uploadPromisesRef.current.get(asset.id);
      if (existing) return existing;
      const blob = blobsRef.current.get(asset.id);
      if (!blob) throw new Error(`${asset.name} is not in this browser yet.`);

      const promise = (async () => {
        const file = new File([blob], asset.name, { type: asset.mime || blob.type || "application/octet-stream" });
        if (file.size > 4 * 1024 * 1024) {
          const partId = uid("up_");
          const chunkSize = UPLOAD_CHUNK_BYTES;
          const chunkCount = Math.ceil(file.size / chunkSize);
          if (chunkCount > UPLOAD_MAX_CHUNKS) throw new Error(`${asset.name} is too large for the account upload path.`);
          let storedId: string | null = null;
          for (let index = 0; index < chunkCount; index += 1) {
            const start = index * chunkSize;
            const form = new FormData();
            form.set("chunked", "1");
            form.set("uploadId", partId);
            form.set("chunkIndex", String(index));
            form.set("chunkCount", String(chunkCount));
            form.set("totalBytes", String(file.size));
            form.set("name", file.name);
            form.set("mime", file.type);
            form.append("file", file.slice(start, Math.min(file.size, start + chunkSize)), file.name);
            const response = await fetch("/api/uploads", { method: "POST", body: form });
            const payload = (await response.json().catch(() => ({}))) as { id?: string; error?: string; pending?: boolean };
            if (!response.ok) throw new Error(payload.error || "The source file could not be uploaded.");
            if (!payload.pending) storedId = payload.id ?? null;
          }
          if (!storedId) throw new Error("The upload did not return a stored file id.");
          uploadedIdsRef.current.set(asset.id, storedId);
          return storedId;
        }

        const form = new FormData();
        form.append("file", file, file.name);
        const response = await fetch("/api/uploads", { method: "POST", body: form });
        const payload = (await response.json().catch(() => ({}))) as { id?: string; error?: string };
        if (!response.ok || !payload.id) throw new Error(payload.error || "The source file could not be uploaded.");
        uploadedIdsRef.current.set(asset.id, payload.id);
        return payload.id;
      })();

      uploadPromisesRef.current.set(asset.id, promise);
      try {
        return await promise;
      } finally {
        uploadPromisesRef.current.delete(asset.id);
      }
    },
    [],
  );

  const persistProject = useCallback(
    async (target: Project): Promise<boolean> => {
      let synced = target;
      const failures: string[] = [];
      if (signedIn && !target.id.startsWith("local-")) {
        const pending = target.assets.filter((asset) => !asset.uploadId && asset.kind !== "font");
        const ids = new Map<string, string>();
        await Promise.all(
          pending.map(async (asset) => {
            try {
              const uploadId = await uploadAssetToAccount(asset);
              if (uploadId) {
                ids.set(asset.id, uploadId);
                uploadedIdsRef.current.set(asset.id, uploadId);
              }
            } catch (error) {
              failures.push(`${asset.name}: ${error instanceof Error ? error.message : "upload failed"}`);
            }
          }),
        );
        if (ids.size > 0) {
          const addIds = (project: Project): Project => ({
            ...project,
            assets: project.assets.map((asset) =>
              ids.has(asset.id) ? { ...asset, uploadId: ids.get(asset.id) } : asset,
            ),
          });
          synced = addIds(target);
          const current = projectRef.current;
          if (current) {
            const next = addIds(current);
            projectRef.current = next;
            setProject(next);
          }
        }
      }

      mediaSyncErrorRef.current = failures.length > 0;
      if (failures.length > 0) {
        flash(`Timeline saved, but ${failures.length} source file${failures.length === 1 ? "" : "s"} did not sync. ${failures[0]}`, "error");
      }

      const thumb = renderThumbnail(synced, playheadRef.current, mediaRef.current, 480);
      saveLocalProject(synced, thumb);
      if (!signedIn || target.id.startsWith("local-")) {
        setSaveState("local");
        setLastSaved(new Date());
        return true;
      }
      setBusySaving(true);
      try {
        const response = await fetch(`/api/editor/projects/${target.id}`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: synced.name, data: synced, thumb }),
        });
        if (!response.ok) throw new Error("Save failed");
        setSaveState(failures.length > 0 ? "error" : "saved");
        setLastSaved(new Date());
        return true;
      } catch {
        setSaveState("error");
        return false;
      } finally {
        setBusySaving(false);
      }
    },
    [flash, signedIn, uploadAssetToAccount],
  );

  useEffect(() => {
    if (!project) return;
    setSaveState("saving");
    const timer = window.setTimeout(() => {
      void persistProject(project);
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [project, persistProject]);

  useEffect(() => {
    const beforeUnload = () => {
      if (projectRef.current) saveRecoveryBackup(projectRef.current);
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, []);

  const saveNow = useCallback(async () => {
    if (!projectRef.current) return;
    setSaveState("saving");
    const saved = await persistProject(projectRef.current);
    if (saved && !mediaSyncErrorRef.current) {
      flash("Project saved.");
    } else if (!saved) {
      flash("The account copy did not save. Your work is still stored in this browser.", "error");
    }
  }, [persistProject, flash]);

  /* ---------------------------------- playback ------------------------------- */

  useEffect(() => {
    if (!playing || !project) return;
    let raf = 0;
    let last = performance.now();
    const limit = projectEnd(project);
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setPlayhead((current) => {
        const next = current + dt;
        if (next >= limit) {
          setPlaying(false);
          return limit;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, project]);

  useEffect(() => {
    if (!project) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== project.width || canvas.height !== project.height) {
      canvas.width = project.width;
      canvas.height = project.height;
    }
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;
    renderFrame(ctx, project, playhead, mediaRef.current, {
      guides,
      selectedClipId,
    });
  }, [project, playhead, selectedClipId, guides, mediaVersion]);

  // Keep every media element in step with the playhead. Videos are muted only
  // during export; here their audio is part of the preview mix.
  useEffect(() => {
    if (!project) return;
    const activeIds = new Set<string>();
    for (const clip of project.clips) {
      if (!clip.assetId) continue;
      const track = project.tracks.find((item) => item.id === clip.trackId);
      if (!track || track.hidden) continue;
      const element = mediaRef.current.get(clip.assetId);
      if (!(element instanceof HTMLVideoElement) && !(element instanceof HTMLAudioElement)) continue;
      const local = clamp(playhead - clip.start, 0, clip.duration);
      const active = playhead >= clip.start && playhead < clip.start + clip.duration && !track.muted;
      const target = sourceTimeAt(clip, local);
      if (active) {
        activeIds.add(clip.assetId);
        element.volume = clamp(valueAt(clip, "volume", local), 0, 1);
        element.muted = false;
        if (playing) {
          if (Math.abs(element.currentTime - target) > 0.28) {
            try {
              element.currentTime = target;
            } catch {
              /* ignore seek during load */
            }
          }
          const rate = clamp(speedAt(clip, local), 0.0625, 8);
          if (Math.abs(element.playbackRate - rate) > 0.01) element.playbackRate = rate;
          if (element.paused) void element.play().catch(() => undefined);
        } else {
          element.pause();
          if (Math.abs(element.currentTime - target) > 0.04) {
            try {
              element.currentTime = target;
            } catch {
              /* ignore */
            }
          }
        }
      }
    }
    for (const [assetId, element] of mediaRef.current) {
      if (!(element instanceof HTMLVideoElement) && !(element instanceof HTMLAudioElement)) continue;
      if (!activeIds.has(assetId)) {
        if (!element.paused) element.pause();
      }
    }
  }, [project, playhead, playing, mediaVersion]);

  useEffect(() => {
    if (selectedClipId && project && !project.clips.some((clip) => clip.id === selectedClipId)) {
      setSelectedClipId(null);
    }
  }, [project, selectedClipId]);

  useEffect(() => {
    if (project && playhead > projectEnd(project)) setPlayhead(projectEnd(project));
  }, [project, playhead]);

  /* ---------------------------------- actions -------------------------------- */

  const seek = useCallback((time: number) => {
    setPlayhead(clamp(time, 0, activeProject ? projectEnd(activeProject) : 12));
  }, [activeProject]);

  const splitSelected = useCallback(() => {
    const current = projectRef.current;
    if (!current) return;
    const clip = current.clips.find((item) => item.id === selectedClipId);
    if (!clip) {
      flash("Select a clip to split.", "error");
      return;
    }
    const splitAt = playheadRef.current;
    if (splitAt <= clip.start + 0.08 || splitAt >= clip.start + clip.duration - 0.08) {
      flash("Move the playhead inside the clip first.", "error");
      return;
    }
    const offset = splitAt - clip.start;
    const leftDuration = offset;
    const rightDuration = clip.duration - offset;
    commit((draft) => {
      const target = draft.clips.find((item) => item.id === clip.id);
      if (!target) return draft;
      const right: Clip = {
        ...JSON.parse(JSON.stringify(target)),
        id: uid("clip_"),
        start: splitAt,
        duration: rightDuration,
        inPoint: sourceTimeAt(target, leftDuration),
        keyframes: target.keyframes
          .filter((key) => key.time >= leftDuration)
          .map((key) => ({ ...key, id: uid("kf_"), time: key.time - leftDuration })),
        name: `${target.name} B`,
      };
      target.duration = leftDuration;
      target.keyframes = target.keyframes.filter((key) => key.time <= leftDuration);
      draft.clips.push(right);
      return draft;
    });
    flash("Clip split at the playhead.");
  }, [selectedClipId, commit, flash]);

  const duplicateSelected = useCallback(() => {
    const current = projectRef.current;
    if (!current || !selectedClipId) {
      flash("Select a clip to duplicate.", "error");
      return;
    }
    const clip = current.clips.find((item) => item.id === selectedClipId);
    if (!clip) return;
    const copy = JSON.parse(JSON.stringify(clip)) as Clip;
    copy.id = uid("clip_");
    copy.name = `${clip.name} copy`;
    copy.start = clip.start + clip.duration;
    copy.keyframes = copy.keyframes.map((key) => ({ ...key, id: uid("kf_") }));
    commit((draft) => {
      draft.clips.push(copy);
      return draft;
    });
    setSelectedClipId(copy.id);
    flash("Clip duplicated after the original.");
  }, [selectedClipId, commit, flash]);

  const deleteSelected = useCallback(
    (ripple: boolean) => {
      const current = projectRef.current;
      if (!current || !selectedClipId) return;
      const clip = current.clips.find((item) => item.id === selectedClipId);
      if (!clip) return;
      commit((draft) => {
        draft.clips = draft.clips.filter((item) => item.id !== clip.id);
        if (ripple) {
          for (const item of draft.clips) {
            if (item.trackId === clip.trackId && item.start >= clip.start + clip.duration - 0.001) {
              item.start = Math.max(0, item.start - clip.duration);
            }
          }
        }
        return draft;
      });
      setSelectedClipId(null);
      flash(ripple ? "Clip removed and the gap closed." : "Clip removed.");
    },
    [selectedClipId, commit, flash],
  );

  const addText = useCallback(() => {
    const current = projectRef.current;
    if (!current) return;
    const textTrack = current.tracks.find((track) => track.kind === "text") ?? current.tracks[0];
    if (textTrack.locked) {
      flash("The titles track is locked.", "error");
      return;
    }
    const clip = makeClip("text", null, textTrack.id, playheadRef.current);
    commit((draft) => {
      draft.clips.push(clip);
      return draft;
    });
    setSelectedClipId(clip.id);
    setDrawer("inspect");
  }, [commit, flash]);

  const addAssetToTimeline = useCallback(
    (asset: Asset) => {
      const current = projectRef.current;
      if (!current) return;
      if (asset.kind === "font") {
        flash("Font loaded. Select a text clip to use it.");
        return;
      }
      const at = playheadRef.current;
      const overlaps = (trackId: string) =>
        current.clips.some((clip) => clip.trackId === trackId && at >= clip.start && at < clip.start + clip.duration);
      const videoTracks = current.tracks.filter((track) => track.kind === "video");
      const imageTracks = current.tracks.filter((track) => track.kind === "image");
      const audioTracks = current.tracks.filter((track) => track.kind === "audio");
      const visualTracks = current.tracks.filter(
        (track) => track.kind !== "text" && track.kind !== "audio" && track.kind !== "music",
      );
      const pool =
        asset.kind === "audio"
          ? audioTracks.length > 0
            ? audioTracks
            : current.tracks.filter((item) => item.kind === "music")
          : asset.kind === "image"
            ? imageTracks.length > 0
              ? imageTracks
              : visualTracks
            : videoTracks.length > 0
              ? videoTracks
              : visualTracks;

      // Prefer a free track of the right kind, then fall back to the first one.
      const track = pool.find((item) => !item.locked && !overlaps(item.id)) ?? pool[0];
      if (!track) return;
      if (track.locked) {
        flash("That track is locked.", "error");
        return;
      }
      // When the playhead already sits on a clip in that lane, add after the last
      // clip instead of stacking two clips on top of each other.
      const laneEnd = current.clips
        .filter((clip) => clip.trackId === track.id)
        .reduce((max, clip) => Math.max(max, clip.start + clip.duration), 0);
      const startAt = overlaps(track.id) ? Math.round(laneEnd * 100) / 100 : at;
      const clip = makeClip(asset.kind, asset, track.id, startAt);
      commit((draft) => {
        draft.clips.push(clip);
        return draft;
      });
      setSelectedClipId(clip.id);
      flash(`${asset.name} added at ${startAt.toFixed(1)}s.`);
    },
    [commit, flash],
  );

  const addSticker = useCallback(
    (emoji: string) => {
      const current = projectRef.current;
      if (!current) return;
      const track =
        current.tracks.find((item) => item.kind === "overlay" && !item.locked) ??
        current.tracks.find((item) => item.kind === "overlay") ??
        current.tracks.find((item) => item.kind === "video" && !item.locked);
      if (!track) {
        flash("Add an overlay or video lane for stickers.", "error");
        return;
      }
      if (track.locked) {
        flash("The sticker lane is locked.", "error");
        return;
      }
      const clip = makeStickerClip(emoji, track.id, playheadRef.current);
      commit((draft) => {
        draft.clips.push(clip);
        return draft;
      });
      setSelectedClipId(clip.id);
      setDrawer("inspect");
      flash(`Sticker ${emoji} added at ${playheadRef.current.toFixed(1)}s.`);
    },
    [commit, flash],
  );

  const addMusic = useCallback(
    async (track: LibraryTrack) => {
      const current = projectRef.current;
      if (!current) return;
      const lane =
        current.tracks.find((item) => item.kind === "music" && !item.locked) ??
        current.tracks.find((item) => item.kind === "music") ??
        current.tracks.find((item) => item.kind === "audio" && !item.locked);
      if (!lane) {
        flash("Add a music lane first.", "error");
        return;
      }
      if (lane.locked) {
        flash("The music lane is locked.", "error");
        return;
      }
      setMusicBusy(track.id);
      try {
        const response = await fetch(track.src);
        if (!response.ok) throw new Error("The music file could not be loaded.");
        const blob = await response.blob();
        const assetId = uid("asset_");
        const asset: Asset = {
          id: assetId,
          name: `${track.title} · ${track.artist}`,
          kind: "audio",
          mime: blob.type || "audio/mpeg",
          size: blob.size,
          duration: track.duration,
        };
        blobsRef.current.set(assetId, blob);
        const url = URL.createObjectURL(blob);
        urlsRef.current.set(assetId, url);
        await putMedia(current.id, assetId, blob).catch(() => {
          flash("This track plays now but could not be stored offline.", "error");
        });
        const element = document.createElement("audio");
        element.preload = "auto";
        element.src = url;
        await waitForMetadata(element);
        if (Number.isFinite(element.duration)) asset.duration = element.duration;
        mediaRef.current.set(assetId, element);
        const clip = makeClip("audio", asset, lane.id, playheadRef.current);
        clip.name = `${track.title} · ${track.artist}`;
        commit((draft) => {
          draft.assets.push(asset);
          draft.clips.push(clip);
          return draft;
        });
        setSelectedClipId(clip.id);
        setMediaVersion((version) => version + 1);
        flash(`${track.title} added to the music lane.`);
      } catch (error) {
        flash(error instanceof Error ? error.message : "The music track could not be added.", "error");
      } finally {
        setMusicBusy(null);
      }
    },
    [commit, flash],
  );

  const importFiles = useCallback(
    async (files: File[]) => {
      if (!projectRef.current) return;
      if (files.length === 0) return;
      setImporting(true);
      const target = projectRef.current;
      const imported: Asset[] = [];
      const restored: string[] = [];
      const claimed = new Set<string>();
      let addedBytes = 0;
      for (const file of files) {
        const kind = detectKind(file);
        if (!kind) {
          flash(`${file.name} is not a supported media type.`, "error");
          continue;
        }
        if (file.size > UPLOAD_MAX_BYTES) {
          flash(`${file.name} is larger than the 200 MB import limit.`, "error");
          continue;
        }
        // A project saved on the account can arrive with its timeline but
        // without the browser media. Match a re-imported source back to the
        // existing asset by name, kind and size so the clips play again.
        const reusable = target.assets.find(
          (item) =>
            !claimed.has(item.id) &&
            item.name === file.name &&
            item.kind === kind &&
            item.size === file.size &&
            !mediaRef.current.has(item.id),
        );
        const assetId = reusable?.id ?? uid("asset_");
        claimed.add(assetId);
        const asset: Asset = reusable
          ? { ...reusable }
          : {
              id: assetId,
              name: file.name,
              kind,
              mime: file.type || "application/octet-stream",
              size: file.size,
              family: kind === "font" ? `MV ${assetId}` : undefined,
            };
        try {
          blobsRef.current.set(assetId, file);
          const url = URL.createObjectURL(file);
          urlsRef.current.set(assetId, url);
          await putMedia(target.id, assetId, file).catch(() => {
            flash("This file plays now but could not be stored offline. Re-import it after a reload.", "error");
          });
          if (kind === "font") {
            const face = new FontFace(asset.family!, `url(${url})`);
            await face.load();
            document.fonts.add(face);
          } else if (kind === "image") {
            const image = new Image();
            image.src = url;
            await image.decode();
            asset.width = image.naturalWidth;
            asset.height = image.naturalHeight;
            mediaRef.current.set(assetId, image);
          } else {
            const element = document.createElement(kind === "audio" ? "audio" : "video") as HTMLVideoElement | HTMLAudioElement;
            if (element instanceof HTMLVideoElement) element.playsInline = true;
            element.preload = "auto";
            element.muted = true;
            element.src = url;
            await waitForMetadata(element);
            asset.duration = Number.isFinite(element.duration) ? element.duration : undefined;
            if (element instanceof HTMLVideoElement) {
              asset.width = element.videoWidth;
              asset.height = element.videoHeight;
            }
            mediaRef.current.set(assetId, element);
          }
          addedBytes += file.size;
          if (reusable) restored.push(file.name);
          else imported.push(asset);
        } catch (error) {
          URL.revokeObjectURL(urlsRef.current.get(assetId) ?? "");
          urlsRef.current.delete(assetId);
          blobsRef.current.delete(assetId);
          mediaRef.current.delete(assetId);
          flash(
            `${file.name}: ${error instanceof Error ? error.message : "could not be read"}.`,
            "error",
          );
        }
      }
      const addedToTimeline: string[] = [];
      if (imported.length > 0) {
        // New files drop straight onto the timeline so they play at once. Files
        // re-imported to repair a saved project only refill it and never add
        // duplicate clips.
        for (const asset of imported) {
          if (asset.kind === "font") continue;
          addAssetToTimeline(asset);
          addedToTimeline.push(asset.name);
        }
        commit((draft) => {
          draft.assets.push(...imported);
          return draft;
        });
      }
      if (imported.length > 0 || restored.length > 0) {
        if (restored.length > 0) {
          setMissingAssets((current) => current.filter((name) => !restored.includes(name)));
        }
        setMediaVersion((version) => version + 1);
        const parts: string[] = [];
        if (imported.length > 0) {
          parts.push(
            `${imported.length} file${imported.length === 1 ? "" : "s"} imported${addedToTimeline.length > 0 ? " and added to the timeline" : ""}`,
          );
        }
        if (restored.length > 0) parts.push(`${restored.length} source file${restored.length === 1 ? "" : "s"} restored`);
        flash(`${parts.join(", ")}. ${formatBytes(addedBytes)}.`);
      }
      setImporting(false);
    },
    [addAssetToTimeline, commit, flash],
  );

  const removeAsset = useCallback(
    (assetId: string) => {
      const current = projectRef.current;
      if (!current) return;
      if (
        !window.confirm(
          "Remove this asset and every clip that uses it? Undo restores the timeline, but the file must be imported again.",
        )
      )
        return;
      commit((draft) => {
        draft.assets = draft.assets.filter((asset) => asset.id !== assetId);
        draft.clips = draft.clips.filter((clip) => clip.assetId !== assetId);
        return draft;
      });
      const element = mediaRef.current.get(assetId);
      if (element instanceof HTMLMediaElement) element.pause();
      mediaRef.current.delete(assetId);
      const url = urlsRef.current.get(assetId);
      if (url) URL.revokeObjectURL(url);
      urlsRef.current.delete(assetId);
      blobsRef.current.delete(assetId);
      if (projectRef.current) void deleteMedia(projectRef.current.id, assetId).catch(() => undefined);
      flash("Asset removed.");
    },
    [commit, flash],
  );

  const updateClip = useCallback(
    (clipId: string, updater: (clip: Clip) => void) => {
      commit((draft) => {
        const clip = draft.clips.find((item) => item.id === clipId);
        if (clip) updater(clip);
        return draft;
      });
    },
    [commit],
  );

  const toggleTrack = useCallback(
    (trackId: string, key: "locked" | "muted" | "hidden") => {
      commit((draft) => {
        const track = draft.tracks.find((item) => item.id === trackId);
        if (track) track[key] = !track[key];
        return draft;
      });
    },
    [commit],
  );

  /* --------------------------------- shortcuts ------------------------------- */

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        return;
      }
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && event.key.toLowerCase() === "y") {
        event.preventDefault();
        redo();
        return;
      }
      if (mod && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveNow();
        return;
      }
      if (mod && event.key.toLowerCase() === "d") {
        event.preventDefault();
        duplicateSelected();
        return;
      }
      if (event.code === "Space") {
        event.preventDefault();
        setPlaying((value) => !value);
        return;
      }
      if (event.key.toLowerCase() === "s" && !mod) {
        event.preventDefault();
        splitSelected();
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        if (selectedClipId) {
          event.preventDefault();
          deleteSelected(event.shiftKey);
        }
        return;
      }
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        const step = event.shiftKey ? 1 : 1 / (projectRef.current?.fps ?? 30);
        seek(playheadRef.current + (event.key === "ArrowRight" ? step : -step));
        return;
      }
      if (event.key === "Home") {
        event.preventDefault();
        seek(0);
        return;
      }
      if (event.key === "End") {
        event.preventDefault();
        seek(projectRef.current ? projectEnd(projectRef.current) : 0);
        return;
      }
      if (event.key.toLowerCase() === "j") {
        event.preventDefault();
        seek(playheadRef.current - 1);
        return;
      }
      if (event.key.toLowerCase() === "l") {
        event.preventDefault();
        seek(playheadRef.current + 1);
        return;
      }
      if (event.key === "Escape") setSelectedClipId(null);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [deleteSelected, duplicateSelected, redo, saveNow, seek, selectedClipId, splitSelected, undo]);

  useEffect(() => {
    if (!toast) return;
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, [toast]);

  async function runAiEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const current = projectRef.current;
    if (!current) return;
    const visualClips = current.clips.filter((clip) => clip.kind === "video" || clip.kind === "image");
    if (!visualClips.length) {
      setAiError("Add at least one video or image clip to the timeline first.");
      return;
    }
    setAiBusy(true);
    setAiError("");
    try {
      const response = await fetch("/api/editor/ai-edit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          prompt: aiPrompt,
          clips: visualClips.map((clip) => ({ id: clip.id, kind: clip.kind, name: clip.name, start: clip.start, duration: clip.duration })),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        summary?: string;
        edits?: Array<{
          clipId: string;
          speed?: number;
          transition?: { type: string; duration: number } | null;
          effects?: Partial<Clip["effects"]>;
          transform?: Partial<Clip["transform"]>;
        }>;
      };
      if (!response.ok) throw new Error(data.error || "AI Edit could not reach the configured model.");
      const byId = new Map((data.edits ?? []).map((edit) => [edit.clipId, edit]));
      if (!byId.size) throw new Error("The model returned no usable edits. Try a clearer instruction.");
      commit((draft) => ({
        ...draft,
        clips: draft.clips.map((clip) => {
          const edit = byId.get(clip.id);
          if (!edit) return clip;
          const transition = edit.transition === undefined
            ? clip.transition
            : edit.transition === null
              ? null
              : { type: edit.transition.type as NonNullable<Clip["transition"]>["type"], duration: edit.transition.duration };
          return {
            ...clip,
            speedStart: edit.speed ?? clip.speedStart,
            speedEnd: edit.speed ?? clip.speedEnd,
            transition,
            effects: { ...clip.effects, ...edit.effects },
            transform: { ...clip.transform, ...edit.transform },
          };
        }),
      }));
      flash(data.summary || `AI Edit updated ${byId.size} clip${byId.size === 1 ? "" : "s"}.`);
      setAiOpen(false);
      setAiPrompt("");
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "AI Edit failed.");
    } finally {
      setAiBusy(false);
    }
  }

  const undoCount = undoRef.current.length;
  const redoCount = redoRef.current.length;
  // historyTick keeps the counts fresh after pushes.
  const counts = useMemo(() => ({ undo: undoCount, redo: redoCount }), [undoCount, redoCount, historyTick]);

  /* ----------------------------------- render -------------------------------- */

  if (loadState === "signin") {
    return (
      <div className="fixed inset-0 z-[80] grid place-items-center bg-[#06070b] px-4">
        <div className="panel max-w-md p-7 text-center">
          <Scissors size={26} className="mx-auto text-[#8b8b9e]" />
          <h1 className="display mt-4 text-2xl">Sign in to open this project</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#8b8b9e]">
            Synced projects belong to an account. Guest projects stay in this browser and open without signing in.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Link href="/login" className="btn btn-primary">Sign in</Link>
            <Link href="/editor" className="btn">Back to editor</Link>
          </div>
        </div>
      </div>
    );
  }

  if (loadState === "missing") {
    return (
      <div className="fixed inset-0 z-[80] grid place-items-center bg-[#06070b] px-4">
        <div className="panel max-w-md p-7 text-center">
          <AlertTriangle size={24} className="mx-auto text-amber-300" />
          <h1 className="display mt-4 text-2xl">Project not found</h1>
          <p className="mt-2 text-sm text-[#8b8b9e]">
            This project is not in your account or this browser’s local store. It may have been deleted.
          </p>
          <Link href="/editor" className="btn btn-primary mt-5">Back to the editor</Link>
        </div>
      </div>
    );
  }

  if (loadState === "loading" || !activeProject) {
    return (
      <div className="fixed inset-0 z-[80] grid place-items-center bg-[#06070b]">
        <div className="flex flex-col items-center gap-4">
          <div className="eclipse-loader" />
          <p className="eyebrow">Loading timeline</p>
        </div>
      </div>
    );
  }

  const saveLabel =
    saveState === "saving"
      ? "Saving…"
      : saveState === "error"
        ? "Not saved"
        : saveState === "local"
          ? "Saved on this device"
          : lastSaved
            ? `Saved ${lastSaved.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
            : "Saved";

  return (
    <div className="editor-shell fixed inset-0 z-[80] flex flex-col overflow-hidden bg-[#06070b] text-[#ececf5]">
      <header className="flex h-14 shrink-0 items-center gap-1.5 border-b border-white/[0.07] bg-[#08090f] px-2 sm:px-3">
        <Link href="/editor" className="icon-btn h-9 w-9" aria-label="Back to projects">
          <ArrowLeft size={16} />
        </Link>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/mark.svg" alt="" className="hidden h-6 w-6 sm:block" />
        <input
          value={activeProject.name}
          onChange={(event) => {
            const name = event.target.value;
            commit((draft) => ({ ...draft, name }), false);
          }}
          className="min-w-0 max-w-[180px] flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-[0.84rem] font-medium outline-none hover:border-white/10 focus:border-white/20 sm:max-w-xs"
          aria-label="Project name"
        />
        <span className="chip hidden md:inline-flex">
          {activeProject.width}×{activeProject.height} · {activeProject.fps} fps
        </span>
        <span className={`hidden items-center gap-1 text-[0.68rem] sm:flex ${saveState === "error" ? "text-rose-300" : "text-[#7f8094]"}`}>
          {saveState === "saving" || busySaving ? <Loader2 size={11} className="animate-spin" /> : saveState === "error" ? <AlertTriangle size={11} /> : <Check size={11} />}
          {saveLabel}
        </span>

        <div className="ml-auto flex items-center gap-1">
          <button className="icon-btn h-8 w-8" onClick={undo} disabled={counts.undo === 0} aria-label="Undo" title="Undo (Ctrl+Z)">
            <Undo2 size={14} />
          </button>
          <button className="icon-btn h-8 w-8" onClick={redo} disabled={counts.redo === 0} aria-label="Redo" title="Redo (Ctrl+Shift+Z)">
            <Redo2 size={14} />
          </button>
          <button className="icon-btn hidden h-8 w-8 sm:inline-flex" onClick={() => void saveNow()} aria-label="Save now" title="Save now (Ctrl+S)">
            <Save size={14} />
          </button>
          <button className="icon-btn h-8 w-8 xl:hidden" onClick={() => setDrawer("media")} aria-label="Open media panel">
            <PanelLeft size={14} />
          </button>
          <button className="icon-btn h-8 w-8 xl:hidden" onClick={() => setDrawer("inspect")} aria-label="Open inspector">
            <SlidersHorizontal size={14} />
          </button>
          <button
            className="btn btn-sm"
            onClick={() => {
              setAiError("");
              setAiOpen((open) => !open);
            }}
            disabled={!signedIn || !activeProject.clips.some((clip) => clip.kind === "video" || clip.kind === "image")}
            title={!signedIn ? "Sign in and connect a model in AI Studio" : "Generate a prompt-directed edit from the current timeline"}
            aria-label="AI Edit"
          >
            <Sparkles size={13} /> <span className="hidden sm:inline">AI Edit</span>
          </button>
          <button className="btn btn-primary btn-sm ml-1" onClick={() => setShowExport(true)} aria-label="Export">
            <Download size={13} /> <span className="hidden sm:inline">Export</span>
          </button>
        </div>
      </header>

      {aiOpen && (
        <section className="border-b border-violet-300/15 bg-violet-400/[0.06] px-4 py-3" aria-label="AI Edit panel">
          <form className="mx-auto flex max-w-5xl flex-wrap items-end gap-2" onSubmit={(event) => void runAiEdit(event)}>
            <label className="min-w-[240px] flex-1 text-[0.68rem] text-[#c6c4da]">
              Describe how you want the existing clips edited
              <textarea
                className="input mt-1 min-h-16 w-full resize-y rounded-xl"
                value={aiPrompt}
                onChange={(event) => setAiPrompt(event.target.value)}
                placeholder="Give this edit a cinematic violet look, use soft zoom transitions, and slow the opening shots."
                maxLength={800}
                required
                minLength={8}
                disabled={aiBusy}
              />
            </label>
            <button className="btn btn-primary btn-sm" type="submit" disabled={aiBusy || aiPrompt.trim().length < 8}>
              {aiBusy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              {aiBusy ? "Making edit…" : "Apply AI edit"}
            </button>
            <button className="icon-btn h-8 w-8" type="button" onClick={() => setAiOpen(false)} aria-label="Close AI Edit">
              <X size={14} />
            </button>
            <p className="w-full text-[0.63rem] text-[#8e8da4]">
              AI applies speed, transitions, color, and movement to current visual clips. It receives clip names and timings, not the video or audio files. Connect a model in <Link href="/ai" className="underline underline-offset-2">AI Studio</Link>.
            </p>
            {aiError && <p className="w-full text-[0.68rem] text-rose-200" role="alert">{aiError}</p>}
          </form>
        </section>
      )}

      {missingAssets.length > 0 && (
        <div className="flex items-center gap-2 border-b border-amber-400/20 bg-amber-400/[0.08] px-4 py-1.5 text-[0.7rem] text-amber-200">
          <AlertTriangle size={12} />
          {missingAssets.length} source file{missingAssets.length === 1 ? "" : "s"} missing from this browser: {missingAssets.slice(0, 3).join(", ")}
          {missingAssets.length > 3 ? "…" : ""}. Timeline data is safe; re-import the files to restore preview.
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-[250px] shrink-0 flex-col border-r border-white/[0.07] bg-[#07080e] xl:flex">
          <MediaPanel
            project={activeProject}
            mediaVersion={mediaVersion}
            importing={importing}
            onImport={importFiles}
            onAddAsset={addAssetToTimeline}
            onAddText={addText}
            onAddSticker={addSticker}
            onAddMusic={(track) => void addMusic(track)}
            musicBusy={musicBusy}
            onRemoveAsset={removeAsset}
            urls={urlsRef.current}
          />
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <PreviewStage
            canvasRef={canvasRef}
            project={activeProject}
            playhead={playhead}
            end={end}
            playing={playing}
            guides={guides}
            onToggleGuides={() => setGuides((value) => !value)}
            onTogglePlay={() => setPlaying((value) => !value)}
            onSeek={seek}
            onStep={(delta) => seek(playhead + delta)}
          />
        </div>

        <aside className="hidden w-[312px] shrink-0 border-l border-white/[0.07] bg-[#07080e] xl:block">
          <Inspector
            project={activeProject}
            clip={selectedClip}
            playhead={playhead}
            onUpdateClip={updateClip}
            onCommitProject={commit}
            onAddText={addText}
            onSelectPresetProject={(next, selectedId) => {
              applyProject(next);
              if (selectedId) setSelectedClipId(selectedId);
            }}
            onRecordHistory={recordHistory}
          />
        </aside>
      </div>

      <Timeline
        project={activeProject}
        selectedClipId={selectedClipId}
        playhead={playhead}
        pps={pps}
        snap={snap}
        onSelectClip={setSelectedClipId}
        onSeek={seek}
        onApplyProject={applyProject}
        onCommit={commit}
        onRecordHistory={recordHistory}
        onPps={setPps}
        onToggleSnap={() => setSnap((value) => !value)}
        onSplit={splitSelected}
        onDelete={() => deleteSelected(false)}
        onRippleDelete={() => deleteSelected(true)}
        onAddText={addText}
        onDuplicate={duplicateSelected}
        onToggleTrack={toggleTrack}
      />

      {drawer && (
        <div className="fixed inset-0 z-[95] xl:hidden">
          <button className="absolute inset-0 bg-black/70 backdrop-blur-sm" aria-label="Close panel" onClick={() => setDrawer(null)} />
          <div className="absolute inset-y-0 right-0 w-[88%] max-w-[340px] border-l border-white/10 bg-[#08090f]">
            <div className="flex h-12 items-center justify-between border-b border-white/[0.07] px-3">
              <span className="eyebrow">{drawer === "media" ? "Media" : "Inspector"}</span>
              <button className="icon-btn h-8 w-8" onClick={() => setDrawer(null)} aria-label="Close panel">
                <ChevronLeft size={15} />
              </button>
            </div>
            <div className="h-[calc(100%-3rem)] overflow-y-auto">
              {drawer === "media" ? (
                <MediaPanel
                  project={activeProject}
                  mediaVersion={mediaVersion}
                  importing={importing}
                  onImport={importFiles}
                  onAddAsset={addAssetToTimeline}
                  onAddText={addText}
                  onAddSticker={addSticker}
                  onAddMusic={(track) => void addMusic(track)}
                  musicBusy={musicBusy}
                  onRemoveAsset={removeAsset}
                  urls={urlsRef.current}
                />
              ) : (
                <Inspector
                  project={activeProject}
                  clip={selectedClip}
                  playhead={playhead}
                  onUpdateClip={updateClip}
                  onCommitProject={commit}
                  onAddText={addText}
                  onSelectPresetProject={(next, selectedId) => {
                    applyProject(next);
                    if (selectedId) setSelectedClipId(selectedId);
                  }}
                  onRecordHistory={recordHistory}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`pointer-events-none fixed bottom-4 left-1/2 z-[100] max-w-[90vw] -translate-x-1/2 rounded-full border px-4 py-2 text-[0.75rem] backdrop-blur ${
            toast.tone === "error" ? "border-rose-400/30 bg-rose-950/80 text-rose-100" : "border-white/15 bg-[#11121c]/90 text-[#e4e4ef]"
          }`}
        >
          {toast.text}
        </div>
      )}

      <ExportDialog
        open={showExport}
        onClose={() => setShowExport(false)}
        project={activeProject}
        media={mediaRef.current}
        playhead={playhead}
        signedIn={signedIn}
        getBlob={async (assetId) => blobsRef.current.get(assetId) ?? (await getMedia(activeProject.id, assetId))}
        onNotify={flash}
        onPublish={async ({ file, title, caption }) => {
          if (!signedIn) throw new Error("Sign in before publishing an edit.");
          const stored = await uploadJson<{ url: string }>("/api/community/upload", file, { scope: "post" });
          const response = await fetch("/api/community/posts", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              title,
              body: caption || "Made with the Miraveil editor.",
              kind: "edit",
              mediaUrl: stored.url,
            }),
          });
          const payload = (await response.json().catch(() => ({}))) as { error?: string; post?: { id?: string } };
          if (!response.ok) throw new Error(payload.error || "The edit upload completed, but the post could not be published.");
          if (!payload.post?.id) throw new Error("The edit was published, but its viewing link was not returned.");
          return `/community?post=${encodeURIComponent(payload.post.id)}`;
        }}
      />
    </div>
  );
}
