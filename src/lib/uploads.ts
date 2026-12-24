import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { all, get, run, uid } from "./db";
import { completeMultipart, createMultipart, isStorageConfigured, putMultipartPart, putUpload } from "./storage";
import { completeNodeUpload, isStorageNodeConfigured, putNodePart, putNodeUpload } from "./storage-node";
import { ADMIN_VIDEO_MAX_BYTES, ADMIN_VIDEO_MAX_CHUNKS, UPLOAD_CHUNK_BYTES } from "./upload-constants";

export type UploadKind = "image" | "audio" | "video" | "archive" | "subtitle";

export type UploadVisibility = "private" | "shared";

export type StoredFile = {
  id: string;
  url: string;
  mime: string;
  kind: UploadKind;
  bytes: number;
  storage: "database" | "s3" | "local";
  visibility: UploadVisibility;
};

const LARGE_VIDEO_STORAGE_AVAILABLE =
  isStorageConfigured() ||
  isStorageNodeConfigured() ||
  (process.env.VERCEL !== "1" && (process.env.NODE_ENV !== "production" || Boolean(process.env.UPLOAD_DIR?.trim())));

export const UPLOAD_LIMITS: Record<UploadKind, number> = {
  image: 200 * 1024 * 1024,
  audio: 200 * 1024 * 1024,
  video: LARGE_VIDEO_STORAGE_AVAILABLE ? ADMIN_VIDEO_MAX_BYTES : 200 * 1024 * 1024,
  archive: 200 * 1024 * 1024,
  subtitle: 10 * 1024 * 1024,
};

export const UPLOAD_LIMIT_LABEL: Record<UploadKind, string> = {
  image: "Images up to 200 MB",
  audio: "Audio up to 200 MB",
  video: LARGE_VIDEO_STORAGE_AVAILABLE ? `Videos up to ${Math.round(ADMIN_VIDEO_MAX_BYTES / 1_000_000_000)} GB` : "Videos up to 200 MB without external media storage",
  archive: "CBZ and ZIP files up to 200 MB",
  subtitle: "WebVTT subtitles up to 10 MB",
};

const IMAGE_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const AUDIO_MIME: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
};

const VIDEO_MIME: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "video/x-matroska": "mkv",
};

const SUBTITLE_MIME: Record<string, string> = {
  "text/vtt": "vtt",
};

const ARCHIVE_MIME: Record<string, string> = {
  "application/zip": "zip",
  "application/x-cbz": "cbz",
  "application/vnd.comicbook+zip": "cbz",
};

const EXTENSION_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  webm: "audio/webm",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  mp4: "video/mp4",
  mov: "video/quicktime",
  mkv: "video/x-matroska",
  vtt: "text/vtt",
  zip: "application/zip",
  cbz: "application/zip",
};

export class UploadError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "UploadError";
    this.status = status;
  }
}

function baseMime(value: string): string {
  return value.toLowerCase().split(";")[0].trim();
}

function kindForMime(mime: string): UploadKind | null {
  if (IMAGE_MIME[mime]) return "image";
  if (AUDIO_MIME[mime]) return "audio";
  if (VIDEO_MIME[mime]) return "video";
  if (ARCHIVE_MIME[mime]) return "archive";
  if (SUBTITLE_MIME[mime]) return "subtitle";
  return null;
}

function extensionFor(mime: string, kind: UploadKind): string {
  return (
    IMAGE_MIME[mime] ??
    AUDIO_MIME[mime] ??
    VIDEO_MIME[mime] ??
    ARCHIVE_MIME[mime] ??
    SUBTITLE_MIME[mime] ??
    (kind === "image" ? "jpg" : kind === "audio" ? "webm" : kind === "archive" ? "zip" : "mp4")
  );
}

function sniff(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 12) return false;
  if (ext === "jpg") return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (ext === "png") return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (ext === "webp") return buffer.subarray(0, 4).toString() === "RIFF" && buffer.subarray(8, 12).toString() === "WEBP";
  if (ext === "gif") return buffer.subarray(0, 4).toString() === "GIF8";
  if (ext === "mp4" || ext === "mov" || ext === "m4a") return buffer.subarray(4, 8).toString() === "ftyp";
  // WebM and Matroska both start with the EBML header magic.
  if (ext === "webm" || ext === "mkv") return buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  if (ext === "ogg") return buffer.subarray(0, 4).toString() === "OggS";
  if (ext === "mp3") return buffer.subarray(0, 3).toString() === "ID3" || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0);
  if (ext === "wav") return buffer.subarray(0, 4).toString() === "RIFF";
  if (ext === "vtt") {
    const text = buffer.subarray(0, Math.min(buffer.length, 64 * 1024)).toString("utf8").replace(/^\uFEFF/, "");
    return /^WEBVTT(?:[ \t]|$)/.test(text) && text.includes("-->");
  }
  if (ext === "zip" || ext === "cbz") {
    return buffer[0] === 0x50 && buffer[1] === 0x4b &&
      ((buffer[2] === 0x03 && buffer[3] === 0x04) || (buffer[2] === 0x05 && buffer[3] === 0x06));
  }
  return false;
}

function fileNameExtension(name: string): string {
  return name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") ?? "";
}

type FileMeta = { mime: string; kind: UploadKind; ext: string };

function metadataFor(type: string, fileName: string): FileMeta | null {
  const declared = baseMime(type);
  const ext = fileNameExtension(fileName);
  const inferred = EXTENSION_MIME[ext] ?? "";
  const mime = kindForMime(declared) ? declared : inferred;
  const kind = mime ? kindForMime(mime) : null;
  if (!mime || !kind) return null;
  return { mime, kind, ext: extensionFor(mime, kind) };
}

function wantedLabel(allowed: UploadKind[]): string {
  if (allowed.length === 1) {
    if (allowed[0] === "image") return "an image";
    if (allowed[0] === "archive") return "a CBZ or ZIP archive";
    if (allowed[0] === "subtitle") return "a WebVTT subtitle file";
    return `a ${allowed[0]} file`;
  }
  return "an image, audio file, video or CBZ/ZIP archive";
}

function assertAllowed(meta: FileMeta | null, allowed: UploadKind[]): FileMeta {
  if (!meta || !allowed.includes(meta.kind)) {
    throw new UploadError(
      `Use ${wantedLabel(allowed)}. Images: JPG, PNG, WebP, GIF. Audio: MP3, WAV, OGG, M4A. Video: MP4, WebM, MOV. Subtitles: WebVTT. Manga: CBZ or ZIP.`,
      415,
    );
  }
  return meta;
}

export type PendingFile = { pending: true; uploadId: string; received: number; chunkCount: number };
export type StoredUpload = StoredFile & { stored: true };

const CHUNK_MAX = UPLOAD_CHUNK_BYTES;
const MAX_CHUNKS = ADMIN_VIDEO_MAX_CHUNKS;

// Local development writes upload parts and finished files to this PC's disk.
// Hosted production keeps the Postgres fallback because a Vercel function
// cannot reach this machine. Set UPLOAD_DIR to use a different SSD folder.
const LOCAL_ROOT = (
  process.env.UPLOAD_DIR?.trim() ||
  (isStorageNodeConfigured()
    ? path.join(os.tmpdir(), "miraveil-uploads")
    : process.env.NODE_ENV !== "production"
      ? path.join(process.cwd(), ".data", "uploads")
      : "")
).trim();
const LOCAL_UPLOADS = Boolean(LOCAL_ROOT);

function localChunkPath(uploadId: string, chunkIndex: number): string {
  return path.resolve(LOCAL_ROOT, "chunks", uploadId, `${chunkIndex}.part`);
}

function localFilePath(key: string): string {
  const root = path.resolve(LOCAL_ROOT, "files");
  const target = path.resolve(root, key);
  if (target !== root && !target.startsWith(`${root}${path.sep}`)) {
    throw new UploadError("Invalid local storage key.");
  }
  return target;
}

export function isLocalUploadStorage(): boolean {
  return LOCAL_UPLOADS;
}

export function localUploadFilePath(key: string): string | null {
  return LOCAL_UPLOADS ? localFilePath(key) : null;
}

/** Reads a file written by the local SSD adapter, or returns null. */
export async function readLocalUpload(key: string): Promise<Buffer | null> {
  if (!LOCAL_UPLOADS) return null;
  try {
    return await fs.readFile(localFilePath(key));
  } catch {
    return null;
  }
}

export async function deleteLocalUpload(key: string | null): Promise<void> {
  if (!LOCAL_UPLOADS || !key) return;
  await fs.rm(localFilePath(key), { force: true }).catch(() => undefined);
}

/**
 * Vercel caps a function request body at 4.5 MB. Larger browser files are sent
 * in 4 MB parts and stitched together here. Small files take the direct path.
 */
export async function resolveFormFile(
  form: FormData,
  ownerId: string,
  allowed: UploadKind[] = ["image", "audio", "video"],
): Promise<File | PendingFile | StoredUpload> {
  if (form.get("chunked") !== "1") {
    const direct = form.get("file");
    if (!(direct instanceof File)) throw new UploadError("Choose a file first.");
    return direct;
  }

  const uploadId = String(form.get("uploadId") ?? "");
  if (!/^up_[a-zA-Z0-9]{8,40}$/.test(uploadId)) throw new UploadError("Invalid upload id.");
  const chunkIndex = Number(form.get("chunkIndex"));
  const chunkCount = Number(form.get("chunkCount"));
  const totalBytes = Number(form.get("totalBytes"));
  if (!Number.isInteger(chunkIndex) || !Number.isInteger(chunkCount) || chunkCount < 1 || chunkCount > MAX_CHUNKS || chunkIndex < 0 || chunkIndex >= chunkCount) {
    throw new UploadError("Invalid chunk range.");
  }
  if (!Number.isInteger(totalBytes) || totalBytes <= 0) throw new UploadError("Invalid file size.");

  const chunk = form.get("file");
  if (!(chunk instanceof File) || chunk.size <= 0 || chunk.size > CHUNK_MAX) {
    throw new UploadError("Each upload part must be between 1 byte and 4 MB.", 413);
  }

  const existing = await get<{
    owner_id: string;
    chunk_count: number;
    total_bytes: number;
    mime_type: string;
    file_name: string;
    s3_upload_id: string | null;
    s3_key: string | null;
  }>(
    "SELECT owner_id, chunk_count, total_bytes, mime_type, file_name, s3_upload_id, s3_key FROM upload_chunks WHERE upload_id = ? LIMIT 1",
    uploadId,
  );
  if (existing && existing.owner_id !== ownerId) throw new UploadError("Upload not found.", 404);

  const declaredName = String(form.get("name") ?? "upload").slice(0, 180);
  const declaredMime = String(form.get("mime") ?? "");
  const meta = assertAllowed(metadataFor(existing?.mime_type ?? declaredMime, existing?.file_name ?? declaredName), allowed);
  const expectedTotal = existing ? Number(existing.total_bytes) : totalBytes;
  const expectedChunks = existing ? Number(existing.chunk_count) : chunkCount;
  if (existing && (Number(existing.total_bytes) !== totalBytes || Number(existing.chunk_count) !== chunkCount)) {
    throw new UploadError("Upload parts do not match the first request.");
  }
  const limit = UPLOAD_LIMITS[meta.kind];
  if (expectedTotal > limit) {
    throw new UploadError(`${UPLOAD_LIMIT_LABEL[meta.kind]}. Your file is ${(expectedTotal / (1024 * 1024)).toFixed(1)} MB.`, 413);
  }

  const chunkBytes = Buffer.from(await chunk.arrayBuffer());
  // The PC storage node wins when it is configured; the owner asked for the
  // SSD copy to be the live store while it runs.
  if (isStorageConfigured() && !isStorageNodeConfigured()) {
    if (chunkIndex === 0 && !sniff(chunkBytes, meta.ext)) {
      throw new UploadError("The file contents do not match its type.", 415);
    }
    const key = existing?.s3_key ?? `${ownerId}/${uploadId}.${meta.ext}`;
    const s3UploadId = existing?.s3_upload_id ?? (await createMultipart(key, meta.mime));
    const isLast = chunkIndex === expectedChunks - 1;
    const pairReady = chunkIndex % 2 === 1 || isLast;
    await run(
      `INSERT INTO upload_chunks
         (upload_id, owner_id, chunk_index, chunk_count, mime_type, file_name, total_bytes, created_at, data, s3_upload_id, s3_key, etag)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
       ON CONFLICT (upload_id, chunk_index) DO UPDATE SET data = excluded.data`,
      uploadId, ownerId, chunkIndex, expectedChunks, meta.mime, declaredName, expectedTotal,
      new Date().toISOString(), chunkBytes, s3UploadId, key,
    );
    if (pairReady) {
      const base = chunkIndex - (chunkIndex % 2);
      const pair = await all<{ chunk_index: number; data: Buffer }>(
        "SELECT chunk_index, data FROM upload_chunks WHERE upload_id = ? AND owner_id = ? AND chunk_index IN (?, ?) ORDER BY chunk_index",
        uploadId, ownerId, base, chunkIndex,
      );
      const joined = Buffer.concat(pair.map((row) => Buffer.from(row.data)));
      const etag = await putMultipartPart(key, s3UploadId, Math.floor(chunkIndex / 2) + 1, joined);
      await run(
        "UPDATE upload_chunks SET data = ?, etag = ? WHERE upload_id = ? AND owner_id = ? AND chunk_index IN (?, ?)",
        Buffer.alloc(0), etag, uploadId, ownerId, base, chunkIndex,
      );
    }
    if (!isLast) {
      const state = await get<{ c: number }>(
        "SELECT COUNT(*) AS c FROM upload_chunks WHERE upload_id = ? AND owner_id = ?",
        uploadId, ownerId,
      );
      return { pending: true, uploadId, received: Number(state?.c ?? 0), chunkCount: expectedChunks };
    }
    const parts = await all<{ chunk_index: number; etag: string | null }>(
      "SELECT chunk_index, etag FROM upload_chunks WHERE upload_id = ? AND owner_id = ? AND etag IS NOT NULL AND (chunk_index % 2 = 1 OR chunk_index = ?) ORDER BY chunk_index",
      uploadId, ownerId, expectedChunks - 1,
    );
    const expectedMarkers = Array.from({ length: Math.ceil(expectedChunks / 2) }, (_, index) =>
      index === Math.ceil(expectedChunks / 2) - 1 && expectedChunks % 2 === 1 ? expectedChunks - 1 : index * 2 + 1,
    );
    const contiguous = parts.length === expectedMarkers.length && parts.every((part, index) => Number(part.chunk_index) === expectedMarkers[index]);
    if (!contiguous) throw new UploadError("The upload parts were incomplete. Try again.");
    await completeMultipart(key, s3UploadId, parts.map((part, index) => ({ partNumber: index + 1, etag: part.etag as string })));
    await run("DELETE FROM upload_chunks WHERE upload_id = ? AND owner_id = ?", uploadId, ownerId);
    await run(
      `INSERT INTO uploads (id, owner_id, kind, mime_type, byte_size, visibility, created_at, file_bytes, storage_key)
       VALUES (?, ?, ?, ?, ?, 'private', ?, ?, ?)`,
      uploadId, ownerId, meta.kind, meta.mime, expectedTotal, new Date().toISOString(), Buffer.alloc(0), key,
    );
    return {
      stored: true,
      id: uploadId,
      url: `/api/uploads/${uploadId}?kind=${meta.kind}&ext=${meta.ext}`,
      mime: meta.mime,
      kind: meta.kind,
      bytes: expectedTotal,
      storage: "s3",
      visibility: "private",
    };
  }
  if (isStorageNodeConfigured()) {
    if (chunkIndex === 0 && !sniff(chunkBytes, meta.ext)) {
      throw new UploadError("The file contents do not match its type.", 415);
    }
    const key = existing?.s3_key ?? `${ownerId}/${uploadId}.${meta.ext}`;
    await putNodePart(key, chunkIndex, chunkBytes);
    await run(
      `INSERT INTO upload_chunks
         (upload_id, owner_id, chunk_index, chunk_count, mime_type, file_name, total_bytes, created_at, data, s3_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (upload_id, chunk_index) DO UPDATE SET data = excluded.data`,
      uploadId, ownerId, chunkIndex, expectedChunks, meta.mime, declaredName, expectedTotal,
      new Date().toISOString(), Buffer.alloc(0), key,
    );
    if (chunkIndex < expectedChunks - 1) {
      const state = await get<{ c: number }>(
        "SELECT COUNT(*) AS c FROM upload_chunks WHERE upload_id = ? AND owner_id = ?",
        uploadId, ownerId,
      );
      return { pending: true, uploadId, received: Number(state?.c ?? 0), chunkCount: expectedChunks };
    }
    await completeNodeUpload(key, expectedChunks);
    await run("DELETE FROM upload_chunks WHERE upload_id = ? AND owner_id = ?", uploadId, ownerId);
    await run(
      `INSERT INTO uploads (id, owner_id, kind, mime_type, byte_size, visibility, created_at, file_bytes, storage_key)
       VALUES (?, ?, ?, ?, ?, 'private', ?, ?, ?)`,
      uploadId, ownerId, meta.kind, meta.mime, expectedTotal, new Date().toISOString(), Buffer.alloc(0), key,
    );
    return {
      stored: true,
      id: uploadId,
      url: `/api/uploads/${uploadId}?kind=${meta.kind}&ext=${meta.ext}`,
      mime: meta.mime,
      kind: meta.kind,
      bytes: expectedTotal,
      storage: "local",
      visibility: "private",
    };
  }

  if (LOCAL_UPLOADS) {
    const partPath = localChunkPath(uploadId, chunkIndex);
    await fs.mkdir(path.dirname(partPath), { recursive: true });
    await fs.writeFile(partPath, chunkBytes);
  }

  await run(
    `INSERT INTO upload_chunks
       (upload_id, owner_id, chunk_index, chunk_count, mime_type, file_name, total_bytes, created_at, data)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (upload_id, chunk_index) DO UPDATE SET data = excluded.data
     WHERE upload_chunks.owner_id = excluded.owner_id`,
    uploadId,
    ownerId,
    chunkIndex,
    expectedChunks,
    meta.mime,
    declaredName,
    expectedTotal,
    new Date().toISOString(),
    LOCAL_UPLOADS ? Buffer.alloc(0) : chunkBytes,
  );

  const state = await get<{ c: number }>(
    "SELECT COUNT(*) AS c FROM upload_chunks WHERE upload_id = ? AND owner_id = ?",
    uploadId,
    ownerId,
  );
  const received = Number(state?.c ?? 0);
  if (received < expectedChunks) {
    return { pending: true, uploadId, received, chunkCount: expectedChunks };
  }

  const rows = await all<{ chunk_index: number; data: Buffer }>(
    "SELECT chunk_index, data FROM upload_chunks WHERE upload_id = ? AND owner_id = ? ORDER BY chunk_index",
    uploadId,
    ownerId,
  );
  const contiguous = rows.length === expectedChunks && rows.every((row, index) => Number(row.chunk_index) === index);
  if (contiguous && LOCAL_UPLOADS) {
    const key = `${ownerId}/${uploadId}.${meta.ext}`;
    const target = localFilePath(key);
    const temporary = `${target}.part`;
    await fs.mkdir(path.dirname(target), { recursive: true });
    let byteCount = 0;
    let handle: Awaited<ReturnType<typeof fs.open>> | null = null;
    try {
      handle = await fs.open(temporary, "w");
      for (let index = 0; index < expectedChunks; index += 1) {
        const part = await fs.readFile(localChunkPath(uploadId, index));
        byteCount += part.byteLength;
        await handle.writeFile(part);
      }
      await handle.close();
      handle = null;
      if (byteCount !== expectedTotal) throw new UploadError("The upload parts were incomplete. Try again.");
      await fs.rename(temporary, target);
    } catch (error) {
      if (handle) await handle.close().catch(() => undefined);
      await fs.rm(temporary, { force: true }).catch(() => undefined);
      await run("DELETE FROM upload_chunks WHERE upload_id = ? AND owner_id = ?", uploadId, ownerId);
      await fs.rm(path.resolve(LOCAL_ROOT, "chunks", uploadId), { recursive: true, force: true }).catch(() => undefined);
      throw error;
    }
    await run("DELETE FROM upload_chunks WHERE upload_id = ? AND owner_id = ?", uploadId, ownerId);
    await fs.rm(path.resolve(LOCAL_ROOT, "chunks", uploadId), { recursive: true, force: true }).catch(() => undefined);
    await run(
      `INSERT INTO uploads (id, owner_id, kind, mime_type, byte_size, visibility, created_at, file_bytes, storage_key)
       VALUES (?, ?, ?, ?, ?, 'private', ?, ?, ?)`,
      uploadId, ownerId, meta.kind, meta.mime, expectedTotal, new Date().toISOString(), Buffer.alloc(0), key,
    );
    return {
      stored: true,
      id: uploadId,
      url: `/api/uploads/${uploadId}?kind=${meta.kind}&ext=${meta.ext}`,
      mime: meta.mime,
      kind: meta.kind,
      bytes: expectedTotal,
      storage: "local",
      visibility: "private",
    };
  }
  let assembled = Buffer.alloc(0);
  if (contiguous) {
    try {
      assembled = Buffer.concat(rows.map((row) => Buffer.from(row.data)));
    } catch {
      assembled = Buffer.alloc(0);
    }
  }
  await run("DELETE FROM upload_chunks WHERE upload_id = ? AND owner_id = ?", uploadId, ownerId);
  if (LOCAL_UPLOADS) {
    await fs.rm(path.resolve(LOCAL_ROOT, "chunks", uploadId), { recursive: true, force: true }).catch(() => undefined);
  }
  if (!contiguous || assembled.length !== expectedTotal) {
    throw new UploadError("The upload parts were incomplete. Try again.");
  }

  return new File([new Uint8Array(assembled)], declaredName || `upload.${meta.ext}`, { type: meta.mime });
}

/**
 * Stores one user upload. Every upload gets a private uploads row; an S3 copy
 * is optional and never becomes the returned access path. The caller never
 * receives a storage-configuration error.
 */
export async function storeFile(
  file: File,
  ownerId: string,
  allowed: UploadKind[] = ["image", "audio", "video"],
): Promise<StoredFile> {
  if (!(file instanceof File)) throw new UploadError("Choose a file first.");
  if (file.size <= 0) throw new UploadError("The file is empty.");

  const meta = assertAllowed(metadataFor(file.type, file.name), allowed);
  const kind = meta.kind;
  const mime = meta.mime;
  const limit = UPLOAD_LIMITS[kind];
  if (file.size > limit) {
    throw new UploadError(`${UPLOAD_LIMIT_LABEL[kind]}. Your file is ${(file.size / (1024 * 1024)).toFixed(1)} MB.`, 413);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const safeExt = meta.ext;
  if (!sniff(buffer, safeExt)) {
    throw new UploadError("The file contents do not match its type.", 415);
  }

  const id = uid("up_");
  const key = `${ownerId}/${id}.${safeExt}`;
  // The uploads row is the access-control record. The signed-in route serves
  // either the local SSD copy or the Postgres fallback; neither is a public
  // side door around the visibility rules.
  let storage: "database" | "s3" | "local" = "database";
  let storageKey: string | null = null;
  if (isStorageConfigured() && !isStorageNodeConfigured()) {
    try {
      await putUpload(buffer, key, mime);
      storage = "s3";
    } catch {
      // A bad bucket must not block the feature. Keep the bytes in Postgres.
      storage = "database";
    }
  }
  if (storage === "database" && isStorageNodeConfigured()) {
    try {
      await putNodeUpload(buffer, key, mime);
      storage = "local";
      storageKey = key;
    } catch {
      storage = "database";
      storageKey = null;
    }
  }
  // Never park a node-mode upload in os.tmpdir(). A cold start would delete
  // it while the row still pointed at it. Keep it in Postgres instead.
  if (storage === "database" && LOCAL_UPLOADS && !isStorageNodeConfigured()) {
    try {
      const target = localFilePath(key);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, buffer);
      storage = "local";
      storageKey = key;
    } catch {
      storage = "database";
      storageKey = null;
    }
  }

  await run(
    `INSERT INTO uploads (id, owner_id, kind, mime_type, byte_size, visibility, created_at, file_bytes, storage_key)
     VALUES (?, ?, ?, ?, ?, 'private', ?, ?, ?)`,
    id,
    ownerId,
    kind,
    mime,
    file.size,
    new Date().toISOString(),
    storage === "local" ? Buffer.alloc(0) : buffer,
    storageKey,
  );

  return {
    id,
    url: `/api/uploads/${id}?kind=${kind}&ext=${safeExt}`,
    mime,
    kind,
    bytes: file.size,
    storage,
    visibility: "private",
  };
}

/** Where uploads are stored right now, for the owner panel. */
export type StorageMode = "s3" | "ssd" | "database";

export async function storageStatus(): Promise<{
  mode: StorageMode;
  folder: string | null;
  files: number;
  bytes: number;
  online: boolean | null;
}> {
  const row = await get<{ c: number; b: number }>(
    "SELECT COUNT(*) AS c, COALESCE(SUM(byte_size), 0) AS b FROM uploads WHERE storage_key IS NOT NULL",
  );
  const files = Number(row?.c ?? 0);
  const bytes = Number(row?.b ?? 0);
  if (isStorageNodeConfigured()) {
    let online = false;
    try {
      const base = (process.env.MEDIA_NODE_URL ?? "").trim().replace(/\/+$/, "");
      const response = await fetch(`${base}/health`, { signal: AbortSignal.timeout(1500) });
      online = response.ok;
    } catch {
      online = false;
    }
    return { mode: "ssd", folder: process.env.MEDIA_NODE_ROOT ?? "This PC (storage node)", files, bytes, online };
  }
  if (isStorageConfigured()) {
    return { mode: "s3", folder: process.env.S3_BUCKET ?? null, files, bytes, online: null };
  }
  if (LOCAL_UPLOADS) return { mode: "ssd", folder: LOCAL_ROOT, files, bytes, online: null };
  return { mode: "database", folder: null, files, bytes, online: null };
}

/** Reads the upload id from a stored file URL. External URLs return null. */
export function uploadIdFromUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^\/api\/uploads\/(up_[a-zA-Z0-9]+)(?:\?|$)/.exec(value);
  return match ? match[1] : null;
}

/**
 * Marks the owner's files as shared after they are used in a place other
 * people can see: a post, a message, a public profile or the wallpaper
 * library. Every upload has a row, including the optional S3 copy.
 */
export async function markUploadsShared(
  ownerId: string,
  urls: Array<string | null | undefined>,
): Promise<void> {
  const ids = [...new Set(urls.map(uploadIdFromUrl).filter((id): id is string => Boolean(id)))];
  for (const id of ids) {
    await run("UPDATE uploads SET visibility = 'shared' WHERE id = ? AND owner_id = ?", id, ownerId);
  }
}

export function uploadErrorMessage(error: unknown): { message: string; status: number } {
  if (error instanceof UploadError) return { message: error.message, status: error.status };
  return { message: error instanceof Error ? error.message : "The upload failed.", status: 400 };
}
