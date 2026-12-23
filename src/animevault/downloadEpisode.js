/**
 * Browser episode download pipeline.
 *
 * 1. Ask /api/stream/download-source for a muxed HLS stream (video + audio).
 * 2. Read the playlist and every segment through /api/stream/hls.
 * 3. Decrypt AES-128 segments in the browser when the playlist asks for it.
 * 4. Transmux MPEG-TS to a real MP4 (fragmented MP4) with mux.js, so phones
 *    can save the file to Photos / Gallery instead of an unplayable .ts file.
 * 5. Save the file: straight to a chosen folder (File System Access API),
 *    through the share sheet on phones (Save to Photos), or as a normal
 *    browser download on desktop.
 */

import muxjs from "mux.js";

const PROXY = "/api/stream/hls";

function proxied(url, ref, raw = false) {
  return `${PROXY}?url=${encodeURIComponent(url)}&ref=${encodeURIComponent(ref)}${raw ? "&raw=1" : ""}`;
}

function parseAttrs(text) {
  const out = {};
  for (const m of text.matchAll(/([A-Z0-9-]+)=("[^"]*"|[^,]*)/g)) {
    out[m[1]] = m[2].replace(/^"|"$/g, "");
  }
  return out;
}

async function fetchText(url, ref, signal) {
  const res = await fetch(proxied(url, ref, true), { signal });
  if (!res.ok) throw new Error(`Playlist request failed (${res.status}).`);
  return res.text();
}

async function resolveMediaPlaylist(startUrl, ref, signal, depth = 0) {
  if (depth > 4) throw new Error("Playlist is nested too deeply.");
  const text = await fetchText(startUrl, ref, signal);
  if (!text.includes("#EXTM3U")) throw new Error("Source did not return an HLS playlist.");
  const lines = text.split(/\r?\n/);
  // Master playlist: pick a variant line. Prefer one without a separate audio group.
  const variant = lines.find((line) => line.trim() && !line.startsWith("#"));
  if (lines.some((line) => line.startsWith("#EXT-X-STREAM-INF")) && variant) {
    let chosen = variant;
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i].startsWith("#EXT-X-STREAM-INF")) continue;
      const attrs = parseAttrs(lines[i]);
      const next = lines.slice(i + 1).find((l) => l.trim() && !l.startsWith("#"));
      if (next && !attrs.AUDIO) {
        chosen = next;
        break;
      }
    }
    const nextUrl = new URL(chosen.trim(), startUrl).toString();
    return resolveMediaPlaylist(nextUrl, ref, signal, depth + 1);
  }
  return { text, url: startUrl };
}

async function fetchBytes(url, ref, signal) {
  const res = await fetch(proxied(url, ref), { signal });
  if (!res.ok) throw new Error(`Segment request failed (${res.status}).`);
  return new Uint8Array(await res.arrayBuffer());
}

function ivFromAttrs(ivText, sequence) {
  if (ivText) {
    const clean = ivText.replace(/^0x/i, "").padStart(32, "0");
    const out = new Uint8Array(16);
    for (let i = 0; i < 16; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    return out;
  }
  const out = new Uint8Array(16);
  let seq = sequence;
  for (let i = 15; i >= 0; i--) {
    out[i] = seq & 0xff;
    seq = Math.floor(seq / 256);
  }
  return out;
}

async function decryptAes128(data, keyBytes, iv) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "AES-CBC" }, false, ["decrypt"]);
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-CBC", iv }, key, data);
    return new Uint8Array(plain);
  } catch {
    // Some providers omit the padding in their encrypted segments.
    const padded = new Uint8Array(data.length + 16);
    padded.set(data);
    const plain = await crypto.subtle.decrypt({ name: "AES-CBC", iv }, key, padded);
    return new Uint8Array(plain);
  }
}

function ascii(bytes, start, end) {
  let out = "";
  for (let i = start; i < end && i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
  return out;
}

function detectContainer(bytes) {
  if (!bytes || bytes.length < 8) return "unknown";
  // MPEG-TS packets start with sync byte 0x47 every 188 bytes.
  if (bytes[0] === 0x47 && (bytes.length < 189 || bytes[188] === 0x47)) return "ts";
  const box = ascii(bytes, 4, 8);
  if (["ftyp", "styp", "moov", "moof", "sidx"].includes(box)) return "fmp4";
  return "unknown";
}

function parseMedia(text, mediaUrl) {
  const lines = text.split(/\r?\n/);
  const segments = [];
  let initMapUrl = null;
  let key = null;
  let sequence = 0;
  let pendingDuration = 0;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#EXT-X-MEDIA-SEQUENCE:")) {
      sequence = Number(line.split(":")[1]) || 0;
    } else if (line.startsWith("#EXT-X-MAP:")) {
      const attrs = parseAttrs(line.slice(line.indexOf(":") + 1));
      if (attrs.URI && !initMapUrl) {
        // The init segment is written once, before the first frame segment.
        initMapUrl = new URL(attrs.URI, mediaUrl).toString();
      }
    } else if (line.startsWith("#EXT-X-KEY:")) {
      const attrs = parseAttrs(line.slice(line.indexOf(":") + 1));
      if (attrs.METHOD === "NONE") key = null;
      else if (attrs.METHOD === "AES-128" && attrs.URI) {
        key = { uri: new URL(attrs.URI, mediaUrl).toString(), iv: attrs.IV || null };
      }
    } else if (line.startsWith("#EXTINF:")) {
      pendingDuration = Number(line.slice(8).split(",")[0]) || 0;
    } else if (!line.startsWith("#")) {
      segments.push({
        url: new URL(line, mediaUrl).toString(),
        duration: pendingDuration,
        sequence,
        key: key ? { ...key } : null,
      });
      sequence++;
      pendingDuration = 0;
    }
  }
  return { segments, totalDuration: segments.reduce((sum, seg) => sum + seg.duration, 0), initMapUrl };
}

export function normalizeFileName(name, extension = "mp4") {
  const clean = String(name || "episode").replace(/[\\/:*?"<>|]+/g, "").trim() || "episode";
  const base = clean.replace(/\.(ts|mp4|webm|m4v|mkv)$/i, "");
  return `${base}.${extension}`;
}

export function isHandheld() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/Android|iPhone|iPad|iPod/i.test(ua)) return true;
  return (navigator.maxTouchPoints || 0) > 1 && /Mac/i.test(navigator.platform || "");
}

export function canShareVideo(file) {
  try {
    return (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [file] })
    );
  } catch {
    return false;
  }
}

/**
 * Open a write target. With a directory handle (desktop Chrome/Edge) chunks go
 * straight to disk, so a full episode never has to sit in memory. Otherwise
 * chunks are collected into a Blob for the share sheet or download manager.
 */
async function createSink(directoryHandle, fileName) {
  if (directoryHandle) {
    const handle = await directoryHandle.getFileHandle(fileName, { create: true });
    const writable = await handle.createWritable();
    let closed = false;
    return {
      streaming: true,
      write: async (chunk) => {
        await writable.write(chunk);
      },
      finish: async () => {
        closed = true;
        await writable.close();
        return null;
      },
      abort: async () => {
        if (closed) return;
        try {
          await writable.abort();
        } catch {
          /* already closed */
        }
      },
    };
  }
  const parts = [];
  return {
    streaming: false,
    write: async (chunk) => {
      parts.push(chunk);
    },
    finish: async () => new Blob(parts, { type: "video/mp4" }),
    abort: async () => {
      parts.length = 0;
    },
  };
}

/** Save a produced video Blob: share sheet on phones, download on desktop. */
export async function saveBlobToDevice(blob, fileName, { preferShare = isHandheld() } = {}) {
  const type = blob.type || "video/mp4";
  if (preferShare) {
    let file = null;
    try {
      file = new File([blob], fileName, { type });
    } catch {
      file = null;
    }
    if (file && canShareVideo(file)) {
      try {
        await navigator.share({ files: [file], title: fileName });
        return { method: "share" };
      } catch (error) {
        // If the user closes the share sheet, fall through and save normally.
        if (error && error.name !== "AbortError") {
          /* share failed for another reason: fall through */
        }
      }
    }
  }
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = fileName;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 120000);
  return { method: "download" };
}

/** Ask for a folder once when the browser supports the File System Access API. */
export async function pickDownloadDirectory() {
  try {
    if (typeof window !== "undefined" && typeof window.showDirectoryPicker === "function") {
      return await window.showDirectoryPicker({ mode: "readwrite", id: "miraveil-downloads" });
    }
  } catch {
    return null;
  }
  return null;
}

/** Fetch the best muxed source for an episode. */
export async function getDownloadSource({ anilistId, episode, audio, signal }) {
  const res = await fetch(
    `/api/stream/download-source?id=${encodeURIComponent(anilistId)}&ep=${encodeURIComponent(episode)}&audio=${encodeURIComponent(audio)}`,
    { signal },
  );
  const data = await res.json().catch(() => null);
  if (!data?.ok || !data.hlsUrl) {
    throw new Error(data?.error || "No download source is available for this episode.");
  }
  return data;
}

export async function downloadEpisode({
  anilistId,
  episode,
  audio,
  fileName,
  onProgress,
  signal,
  directoryHandle = null,
  preferShare,
}) {
  const controller = new AbortController();
  const onOuterAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", onOuterAbort, { once: true });
  }
  const localSignal = controller.signal;
  let sink = null;
  try {
    onProgress?.({ status: "resolving", message: "Finding a download source…", percent: 0 });
    const src = await getDownloadSource({ anilistId, episode, audio, signal: localSignal });
    const ref = src.ref || "playapi";
    onProgress?.({ status: "resolving", message: `Preparing ${src.label || "stream"}…`, percent: 0 });

    const media = await resolveMediaPlaylist(src.hlsUrl, ref, localSignal);
    const { segments, totalDuration, initMapUrl } = parseMedia(media.text, media.url);
    if (segments.length === 0) throw new Error("No downloadable video segments were found.");

    const outName = normalizeFileName(fileName, "mp4");
    sink = await createSink(directoryHandle, outName);

    const keyCache = new Map();
    function getKey(uri) {
      if (!keyCache.has(uri)) keyCache.set(uri, fetchBytes(uri, ref, localSignal));
      return keyCache.get(uri);
    }

    const total = segments.length;
    let downloadedBytes = 0;
    let bytesWritten = 0;
    let completed = 0;
    let nextFetch = 0;
    let failure = null;
    const buffer = new Map();
    const waiters = new Set();
    const wake = () => {
      for (const resolve of waiters) resolve();
      waiters.clear();
    };

    const CONCURRENCY = 5;
    async function downloader() {
      while (!failure) {
        const index = nextFetch++;
        if (index >= total) return;
        try {
          const raw = await fetchBytes(segments[index].url, ref, localSignal);
          buffer.set(index, raw);
          downloadedBytes += raw.length;
          completed++;
          onProgress?.({
            status: "downloading",
            done: completed,
            total,
            bytes: downloadedBytes,
            percent: Math.min(96, Math.round((completed / total) * 96)),
            message: `Downloading segment ${completed} / ${total} (${Math.round(downloadedBytes / 1048576)} MB)`,
          });
        } catch (error) {
          if (!failure) {
            failure = error;
            controller.abort();
          }
          wake();
          return;
        }
        wake();
      }
    }
    const workers = Array.from({ length: Math.min(CONCURRENCY, total) }, () => downloader());

    let container = null;
    let initWritten = false;
    const transmuxer = new muxjs.mp4.Transmuxer({ keepOriginalTimestamps: true });
    let emitted = [];
    let bytesSinceFlush = 0;
    transmuxer.on("data", (chunk) => {
      emitted.push(chunk);
    });

    async function writeChunk(chunk) {
      if (!chunk || !chunk.byteLength) return;
      bytesWritten += chunk.byteLength;
      await sink.write(chunk);
    }

    async function flushTransmuxer() {
      for (const chunk of emitted) {
        if (chunk.initSegment && chunk.initSegment.byteLength) {
          if (!initWritten) {
            await writeChunk(new Uint8Array(chunk.initSegment));
            initWritten = true;
          }
        }
        if (chunk.data && chunk.data.byteLength) {
          await writeChunk(new Uint8Array(chunk.data));
        }
      }
      emitted = [];
    }

    // Init segment for fMP4 playlists.
    if (initMapUrl) {
      const initMap = await fetchBytes(initMapUrl, ref, localSignal);
      await writeChunk(initMap);
      initWritten = true;
    }

    try {
      for (let i = 0; i < total; i++) {
        while (!buffer.has(i)) {
          if (failure) throw failure;
          await new Promise((resolve) => {
            waiters.add(resolve);
            setTimeout(() => {
              waiters.delete(resolve);
              resolve();
            }, 250);
          });
        }
        const raw = buffer.get(i);
        buffer.delete(i);
        if (failure) throw failure;
        let data = raw;
        const seg = segments[i];
        if (seg.key) {
          const keyBytes = await getKey(seg.key.uri);
          const iv = ivFromAttrs(seg.key.iv, seg.sequence);
          data = await decryptAes128(data, keyBytes, iv);
        }
        if (i === 0) {
          container = detectContainer(data);
          if (container === "unknown") {
            throw new Error("The source sent a video format this downloader cannot save.");
          }
        }
        if (container === "ts") {
          // Feed segments into one transmuxer. Flushing once per segment is
          // very slow on a full episode, so flush in batches and always flush
          // the final segment. The init segment is still written only once.
          transmuxer.push(data);
          bytesSinceFlush += data.byteLength;
          if ((i + 1) % 25 === 0 || i === total - 1 || bytesSinceFlush >= 32 * 1024 * 1024) {
            bytesSinceFlush = 0;
            transmuxer.flush();
            await flushTransmuxer();
          }
        } else {
          await writeChunk(data);
        }
        onProgress?.({
          status: "converting",
          percent: Math.min(99, 96 + Math.round(((i + 1) / total) * 3)),
          message: `Building MP4… ${i + 1} / ${total} (${Math.round(bytesWritten / 1048576)} MB)`,
        });
      }
      await Promise.all(workers);
      if (failure) throw failure;
    } catch (error) {
      controller.abort();
      wake();
      await sink.abort().catch(() => {});
      throw error;
    }

    const blob = await sink.finish();
    let method = "folder";
    if (blob) {
      onProgress?.({ status: "saving", percent: 99, message: "Saving file to your device…" });
      const saved = await saveBlobToDevice(blob, outName, { preferShare });
      method = saved.method;
    }
    onProgress?.({
      status: "done",
      percent: 100,
      bytes: bytesWritten,
      segments: total,
      seconds: totalDuration,
      message:
        method === "folder"
          ? `Saved ${outName} to your folder (${Math.round(bytesWritten / 1048576)} MB).`
          : method === "share"
            ? `Sent ${outName} to your share sheet. Choose Save Video or Save to Photos (${Math.round(bytesWritten / 1048576)} MB).`
            : `Saved ${outName} (${Math.round(bytesWritten / 1048576)} MB).`,
    });
    return {
      bytes: bytesWritten,
      segments: total,
      fileName: outName,
      method,
      seconds: totalDuration,
    };
  } catch (error) {
    // Stop any download workers still running, so they cannot overwrite the
    // error message with late progress updates.
    controller.abort();
    if (sink && !sink.streaming) await sink.abort().catch(() => {});
    throw error;
  } finally {
    if (signal) signal.removeEventListener("abort", onOuterAbort);
  }
}
