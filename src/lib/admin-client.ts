"use client";

import { ADMIN_VIDEO_MAX_CHUNKS, UPLOAD_CHUNK_BYTES } from "./upload-constants";

type UploadResult = {
  id: string;
  url: string;
  mime: string;
  kind: string;
  bytes: number;
};

const CHUNK = UPLOAD_CHUNK_BYTES;

async function readError(response: Response): Promise<string> {
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  return body.error ?? `Upload failed (${response.status}).`;
}

/** Sends one owner file to the admin upload route, with 4 MB parts for larger files. */
export async function uploadAdminFile(file: File): Promise<UploadResult> {
  if (file.size <= CHUNK) {
    const form = new FormData();
    form.set("file", file);
    const response = await fetch("/api/admin/upload", { method: "POST", body: form });
    if (!response.ok) throw new Error(await readError(response));
    return (await response.json()) as UploadResult;
  }

  const uploadId = `up_${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`;
  const chunkCount = Math.ceil(file.size / CHUNK);
  if (chunkCount > ADMIN_VIDEO_MAX_CHUNKS) throw new Error("This file is over the 30 GB owner-media upload limit.");
  let last: Response | null = null;
  for (let index = 0; index < chunkCount; index += 1) {
    const start = index * CHUNK;
    const part = file.slice(start, Math.min(file.size, start + CHUNK));
    const form = new FormData();
    form.set("chunked", "1");
    form.set("uploadId", uploadId);
    form.set("chunkIndex", String(index));
    form.set("chunkCount", String(chunkCount));
    form.set("totalBytes", String(file.size));
    form.set("name", file.name);
    form.set("mime", file.type);
    form.set("file", part, file.name);
    last = await fetch("/api/admin/upload", { method: "POST", body: form });
    if (!last.ok) throw new Error(await readError(last));
  }
  if (!last) throw new Error("No upload parts were sent.");
  return (await last.json()) as UploadResult;
}

export async function adminJson<T>(url: string, body: unknown, method = "POST"): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: method === "GET" ? undefined : JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "The request failed.");
  return data;
}
