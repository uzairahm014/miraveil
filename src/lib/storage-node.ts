/**
 * Client for the owner's storage node (scripts/storage-node.mjs). The node runs
 * on the PC and writes to an SSD folder. Requests are authorised with
 * MEDIA_NODE_TOKEN and never leave the server side of the app.
 */
function baseUrl(): string {
  return (process.env.MEDIA_NODE_URL ?? "").trim().replace(/\/+$/, "");
}

function token(): string {
  return (process.env.MEDIA_NODE_TOKEN ?? "").trim();
}

export function isStorageNodeConfigured(): boolean {
  return Boolean(baseUrl() && token());
}

function authorised(extra: Record<string, string> = {}): Record<string, string> {
  return { authorization: `Bearer ${token()}`, ...extra };
}

async function expectOk(response: Response, action: string): Promise<void> {
  if (response.ok) return;
  const detail = await response.text().catch(() => "");
  throw new Error(`The storage node could not ${action} (${response.status}). ${detail}`.trim());
}

export async function putNodeUpload(buffer: Buffer, key: string, contentType: string): Promise<void> {
  const response = await fetch(`${baseUrl()}/files?key=${encodeURIComponent(key)}`, {
    method: "PUT",
    headers: authorised({ "content-type": contentType }),
    body: new Uint8Array(buffer),
  });
  await expectOk(response, "store the file");
}

export async function putNodePart(key: string, index: number, body: Buffer): Promise<void> {
  const response = await fetch(`${baseUrl()}/parts?key=${encodeURIComponent(key)}&index=${index}`, {
    method: "POST",
    headers: authorised({ "content-type": "application/octet-stream" }),
    body: new Uint8Array(body),
  });
  await expectOk(response, "store the part");
}

export async function completeNodeUpload(key: string, count: number): Promise<void> {
  const response = await fetch(`${baseUrl()}/complete?key=${encodeURIComponent(key)}&count=${count}`, {
    method: "POST",
    headers: authorised(),
  });
  await expectOk(response, "join the parts");
}

export async function getNodeUpload(key: string, range?: string | null): Promise<Response> {
  return fetch(`${baseUrl()}/files?key=${encodeURIComponent(key)}`, {
    headers: authorised(range ? { range } : {}),
    cache: "no-store",
  });
}

export async function deleteNodeUpload(key: string | null): Promise<void> {
  if (!key || !isStorageNodeConfigured()) return;
  await fetch(`${baseUrl()}/files?key=${encodeURIComponent(key)}`, {
    method: "DELETE",
    headers: authorised(),
  }).catch(() => undefined);
}
