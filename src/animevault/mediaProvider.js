const DOWNLOADS_KEY = "animevault:downloads:v1";

const IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);
const AUDIO_MIME = new Set([
  "audio/mpeg",
  "audio/wav",
  "audio/flac",
  "audio/ogg",
  "audio/mp4",
  "audio/webm",
]);
const VIDEO_MIME = new Set(["video/mp4", "video/webm", "video/quicktime", "video/x-matroska"]);

function readDownloads() {
  try {
    const value = JSON.parse(localStorage.getItem(DOWNLOADS_KEY) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeDownloads(items) {
  try {
    localStorage.setItem(DOWNLOADS_KEY, JSON.stringify(items.slice(0, 100)));
  } catch {
    /* private mode */
  }
  if (typeof window !== "undefined")
    window.dispatchEvent(
      new CustomEvent("animevault:downloads-changed", { detail: { downloads: items } }),
    );
}

export function loadDownloads() {
  return readDownloads();
}

export function updateDownload(record) {
  const current = readDownloads();
  const next = [record, ...current.filter((item) => item.id !== record.id)];
  writeDownloads(next);
  return record;
}

export function removeDownload(id) {
  writeDownloads(readDownloads().filter((item) => item.id !== id));
}
export function clearDownloadHistory() {
  writeDownloads([]);
}

export function safeDownloadName(value, extension = "bin") {
  const base =
    String(value || "download")
      .replace(/[^a-z0-9._ -]/gi, " ")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 80) || "download";
  const ext =
    String(extension || "bin")
      .replace(/[^a-z0-9]/gi, "")
      .toLowerCase() || "bin";
  return `${base}.${ext}`;
}

function extensionFromMime(mime) {
  return (
    {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/gif": "gif",
      "image/avif": "avif",
      "audio/mpeg": "mp3",
      "audio/wav": "wav",
      "audio/flac": "flac",
      "audio/ogg": "ogg",
      "video/mp4": "mp4",
      "video/webm": "webm",
      "video/quicktime": "mov",
      "video/x-matroska": "mkv",
    }[mime] || "bin"
  );
}

function isAllowedMime(mime, kind) {
  if (kind === "image") return IMAGE_MIME.has(mime);
  if (kind === "audio") return AUDIO_MIME.has(mime);
  if (kind === "video") return VIDEO_MIME.has(mime);
  return IMAGE_MIME.has(mime) || AUDIO_MIME.has(mime) || VIDEO_MIME.has(mime);
}

function hasMagic(bytes, mime) {
  if (!bytes?.length) return false;
  const starts = (values) => values.every((value, index) => bytes[index] === value);
  if (mime === "image/jpeg") return starts([0xff, 0xd8, 0xff]);
  if (mime === "image/png") return starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (mime === "image/gif") return starts([0x47, 0x49, 0x46, 0x38]);
  if (mime === "image/webp")
    return (
      starts([0x52, 0x49, 0x46, 0x46]) &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  if (mime === "image/avif")
    return bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
  if (mime === "video/mp4" || mime === "video/quicktime")
    return (
      bytes.length > 12 &&
      bytes[4] === 0x66 &&
      bytes[5] === 0x74 &&
      bytes[6] === 0x79 &&
      bytes[7] === 0x70
    );
  if (mime === "video/webm" || mime === "audio/webm") return starts([0x1a, 0x45, 0xdf, 0xa3]);
  if (mime === "audio/mpeg")
    return starts([0x49, 0x44, 0x33]) || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
  return true;
}

function isValidMediaBytes(bytes, mime) {
  return isAllowedMime(mime, "all") && hasMagic(bytes, mime);
}

async function validateBlob(blob, kind) {
  const mime = (blob.type || "").split(";", 1)[0].toLowerCase();
  if (!isAllowedMime(mime, kind)) return false;
  const bytes = new Uint8Array(await blob.slice(0, 128 * 1024).arrayBuffer());
  return isValidMediaBytes(bytes, mime);
}

async function readSample(response, maxBytes = 128 * 1024) {
  if (!response.body?.getReader) {
    const blob = await response.blob();
    return { bytes: new Uint8Array(await blob.slice(0, maxBytes).arrayBuffer()), blob };
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      /* already closed */
    }
  }
  const bytes = new Uint8Array(Math.min(total, maxBytes));
  let offset = 0;
  chunks.forEach((chunk) => {
    bytes.set(chunk.slice(0, bytes.length - offset), offset);
    offset += Math.min(chunk.length, bytes.length - offset);
  });
  return { bytes, blob: null };
}

/** Same-origin URLs are checked in the browser, where the magic-byte test is cheap. */
function isSameOrigin(parsed) {
  try {
    return parsed.origin === new URL(window.location.href).origin;
  } catch {
    return false;
  }
}

/**
 * Cross-origin URLs are checked by POST /api/media/validate.
 *
 * A browser cannot inspect a response it is not allowed to read. Hosts without
 * an Access-Control-Allow-Origin header — wallhaven.cc among them — make the
 * fetch fail outright, so the old client-side check reported NETWORK_ERROR and
 * marked perfectly downloadable 4K wallpapers as unavailable. The server has no
 * such restriction, so it asks the origin and reports what it saw.
 *
 * Returns null when the route itself is unreachable so the caller can fall back
 * to the old behaviour; a route that answers is trusted either way.
 */
async function validateCrossOrigin(parsed, kind, signal) {
  try {
    const response = await fetch("/api/media/validate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: parsed.href, kind }),
      signal,
    });
    // Only a JSON body is a verdict from the route. Anything else — a proxy
    // error page, a captive portal, a redirect to a login screen — means the
    // route did not really answer and the caller should fall back instead of
    // believing it.
    const type = (response.headers.get("content-type") || "").toLowerCase();
    if (!response.ok || !type.includes("json")) return null;
    let result;
    try {
      result = await response.json();
    } catch {
      return null;
    }
    if (!result || typeof result !== "object" || typeof result.ok !== "boolean") return null;
    if (result.ok) {
      const mime = String(result.mime || "").toLowerCase();
      return {
        downloadable: true,
        url: result.url || parsed.href,
        status: result.status ?? 200,
        mime,
        extension: extensionFromMime(mime),
        size: Number(result.bytes) || null,
        contentType: mime,
        validatedBy: "server",
      };
    }
    return {
      downloadable: false,
      reason: String(result.reason || "NOT_AVAILABLE"),
      status: result.status ?? 0,
      ...(result.mime ? { mime: String(result.mime).toLowerCase() } : {}),
      message: result.message || "",
      validatedBy: "server",
    };
  } catch {
    return null;
  }
}

export async function validateDownloadUrl(url, { kind = "image", signal } = {}) {
  if (!url) return { downloadable: false, reason: "NOT_AVAILABLE" };
  let parsed;
  try {
    parsed = new URL(url, window.location.href);
  } catch {
    return { downloadable: false, reason: "NOT_AVAILABLE" };
  }
  if (!["http:", "https:"].includes(parsed.protocol))
    return { downloadable: false, reason: "NOT_AVAILABLE" };

  if (!isSameOrigin(parsed)) {
    const viaServer = await validateCrossOrigin(parsed, kind, signal);
    if (viaServer) return viaServer;
  }

  let response;
  try {
    response = await fetch(parsed.href, { signal, cache: "no-store" });
  } catch (error) {
    return {
      downloadable: false,
      reason: error?.name === "AbortError" ? "CANCELLED" : "NETWORK_ERROR",
      error,
    };
  }
  if (!response.ok)
    return {
      downloadable: false,
      reason:
        response.status === 401
          ? "AUTH_REQUIRED"
          : response.status === 403
            ? "PROVIDER_DISABLED_DOWNLOAD"
            : response.status === 404
              ? "NOT_AVAILABLE"
              : response.status === 429
                ? "RATE_LIMITED"
                : "HTTP_ERROR",
      status: response.status,
    };
  const mime = (response.headers.get("content-type") || "").split(";", 1)[0].toLowerCase();
  if (!isAllowedMime(mime, kind))
    return { downloadable: false, reason: "INVALID_MEDIA", status: response.status, mime };
  const sample = await readSample(response);
  if (!hasMagic(sample.bytes, mime))
    return { downloadable: false, reason: "INVALID_MEDIA", status: response.status, mime };
  return {
    downloadable: true,
    url: parsed.href,
    status: response.status,
    mime,
    extension: extensionFromMime(mime),
    size: Number(response.headers.get("content-length")) || null,
    contentType: mime,
    validatedBy: "browser",
  };
}

export const mediaProviders = {
  spotify: {
    id: "spotify",
    canPlay: true,
    canDownload: false,
    reason: "PROVIDER_DISABLED_DOWNLOAD",
  },
  streamOnly: { id: "stream-only", canPlay: true, canDownload: false, reason: "STREAM_ONLY" },
  animeVaultStorage: { id: "animevault", canPlay: true, canDownload: true },
  permittedFile: { id: "permitted-file", canPlay: true, canDownload: true },
};

export function getMediaDownloadOptions(media) {
  if (!media?.url)
    return { provider: media?.provider || "unknown", downloadable: false, reason: "NOT_AVAILABLE" };
  if (media.provider === "spotify")
    return { provider: "spotify", downloadable: false, reason: "PROVIDER_DISABLED_DOWNLOAD" };
  if (media.streamOnly)
    return {
      provider: media.provider || "stream-only",
      downloadable: false,
      reason: "STREAM_ONLY",
    };
  return {
    provider: media.provider || "permitted-file",
    downloadable: Boolean(media.downloadable),
    reason: media.downloadable ? "" : "UNKNOWN",
  };
}

const activeDownloads = new Map();

export function cancelDownload(id) {
  const controller = activeDownloads.get(id);
  if (!controller) return false;
  controller.abort();
  return true;
}

export async function retryDownload(record, options = {}) {
  if (!record?.url) throw new Error("This download has no retryable source URL.");
  return downloadValidatedFile({
    url: record.url,
    title: record.title,
    kind: record.kind || "image",
    provider: record.provider,
    mediaId: record.mediaId,
    onProgress: options.onProgress,
  });
}

export async function downloadValidatedFile({
  url,
  title,
  kind = "image",
  provider = "permitted-file",
  mediaId,
  onProgress,
}) {
  const validation = await validateDownloadUrl(url, { kind });
  if (!validation.downloadable) throw new Error(`Download unavailable: ${validation.reason}.`);
  const id = `download-${mediaId || Date.now()}`;
  const controller = new AbortController();
  activeDownloads.set(id, controller);
  let record = {
    id,
    mediaId: mediaId || "",
    title: title || "Download",
    provider,
    kind,
    url: validation.url,
    filename: safeDownloadName(title, validation.extension),
    mime: validation.mime,
    size: validation.size,
    downloaded: 0,
    progress: 0,
    speed: 0,
    status: "active",
    createdAt: Date.now(),
    error: "",
  };
  updateDownload(record);
  try {
    const response = await fetch(validation.url, { cache: "no-store", signal: controller.signal });
    if (!response.ok) throw new Error(`Download failed (${response.status}).`);
    const total = Number(response.headers.get("content-length")) || validation.size || 0;
    const reader = response.body?.getReader();
    const chunks = [];
    let downloaded = 0;
    const startedAt = performance.now();
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        downloaded += value.byteLength;
        const elapsed = Math.max(1, performance.now() - startedAt) / 1000;
        const progress = total ? Math.round((downloaded / total) * 100) : null;
        record = {
          ...record,
          downloaded,
          size: total || null,
          progress,
          speed: Math.round(downloaded / elapsed),
          status: "active",
        };
        updateDownload(record);
        onProgress?.(record);
      }
    } else {
      const blob = await response.blob();
      chunks.push(new Uint8Array(await blob.arrayBuffer()));
      downloaded = blob.size;
    }
    const blob = new Blob(chunks, { type: validation.mime });
    if (!(await validateBlob(blob, kind)))
      throw new Error("Download failed: source did not provide a valid media file.");
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = record.filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(href), 60000);
    record = {
      ...record,
      downloaded,
      size: downloaded,
      progress: 100,
      status: "completed",
      completedAt: Date.now(),
    };
    updateDownload(record);
    onProgress?.(record);
    return record;
  } catch (error) {
    const cancelled = error?.name === "AbortError";
    record = {
      ...record,
      status: cancelled ? "cancelled" : "failed",
      error: cancelled ? "Download cancelled." : error?.message || "Download failed.",
    };
    updateDownload(record);
    onProgress?.(record);
    throw error;
  } finally {
    activeDownloads.delete(id);
  }
}
