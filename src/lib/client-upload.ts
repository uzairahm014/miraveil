import { UPLOAD_CHUNK_BYTES } from "./upload-constants";

const DIRECT_LIMIT = UPLOAD_CHUNK_BYTES;
const CHUNK_SIZE = UPLOAD_CHUNK_BYTES;

/**
 * Posts a file to an upload route. Files above 4 MB are split into 4 MB parts
 * because Vercel caps a function request body at 4.5 MB. The server stitches the
 * parts into one stored file and the final response is the normal route result.
 * A 200 MB file is exactly 50 parts, which is the server's chunk limit.
 */
export async function uploadFile(
  endpoint: string,
  file: File,
  fields: Record<string, string> = {},
): Promise<Response> {
  const direct = new FormData();
  for (const [key, value] of Object.entries(fields)) direct.append(key, value);
  direct.append("file", file);
  if (file.size <= DIRECT_LIMIT) {
    return fetch(endpoint, { method: "POST", body: direct });
  }

  const chunkCount = Math.ceil(file.size / CHUNK_SIZE);
  const uploadId = `up_${crypto.randomUUID().replaceAll("-", "")}`;
  let last: Response | null = null;
  for (let index = 0; index < chunkCount; index++) {
    const body = new FormData();
    for (const [key, value] of Object.entries(fields)) body.append(key, value);
    body.append("chunked", "1");
    body.append("uploadId", uploadId);
    body.append("chunkIndex", String(index));
    body.append("chunkCount", String(chunkCount));
    body.append("totalBytes", String(file.size));
    body.append("mime", file.type || "application/octet-stream");
    body.append("name", file.name);
    body.append("file", file.slice(index * CHUNK_SIZE, Math.min((index + 1) * CHUNK_SIZE, file.size)), file.name);
    last = await fetch(endpoint, { method: "POST", body });
    if (!last.ok) return last;
  }
  if (!last) throw new Error("The upload did not start.");
  return last;
}

export async function uploadJson<T>(
  endpoint: string,
  file: File,
  fields: Record<string, string> = {},
): Promise<T> {
  const response = await uploadFile(endpoint, file, fields);
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(data.error ?? "The upload failed.");
  return data as T;
}
