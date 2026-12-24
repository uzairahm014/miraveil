import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { all, get, run, uid } from "./db";
import type { User } from "./auth";

/* ------------------------------------------------------------------ */
/* storage                                                             */
/* ------------------------------------------------------------------ */

const DATA_DIR = path.join(process.cwd(), "data");
const KEY_FILE = path.join(DATA_DIR, "ai-secret.key");

declare global {
  // eslint-disable-next-line no-var
  var __miraveilAiKey: Buffer | undefined;
  // eslint-disable-next-line no-var
  var __miraveilRates: Map<string, number[]> | undefined;
  // eslint-disable-next-line no-var
  var __miraveilAssetsReady: Promise<void> | undefined;
}

/**
 * AI tables now live in db/schema.pg.sql, which the data layer applies once per
 * server instance. This stays as an async hook so callers keep one shape and
 * future AI-only migrations have a single place to run.
 */
export async function initAi() {
  // Schema is created by src/lib/db.ts (ensureReady).
}

function serverKey(): Buffer {
  if (globalThis.__miraveilAiKey) return globalThis.__miraveilAiKey;
  const envSecret = process.env.AFTERHOUR_SECRET?.trim();
  if (envSecret && envSecret.length >= 12) {
    const key = crypto.createHash("sha256").update(envSecret).digest();
    globalThis.__miraveilAiKey = key;
    return key;
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(KEY_FILE)) {
    const hex = fs.readFileSync(KEY_FILE, "utf8").trim();
    if (/^[0-9a-f]{64}$/i.test(hex)) {
      const key = Buffer.from(hex, "hex");
      globalThis.__miraveilAiKey = key;
      return key;
    }
  }
  const key = crypto.randomBytes(32);
  fs.writeFileSync(KEY_FILE, key.toString("hex"), { mode: 0o600 });
  globalThis.__miraveilAiKey = key;
  return key;
}

export function encryptSecret(plain: string) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", serverKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return { iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), ciphertext: encrypted.toString("base64") };
}

export function decryptSecret(row: { iv: string; tag: string; ciphertext: string } | undefined): string | null {
  if (!row) return null;
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", serverKey(), Buffer.from(row.iv, "base64"));
    decipher.setAuthTag(Buffer.from(row.tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(row.ciphertext, "base64")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* connections                                                         */
/* ------------------------------------------------------------------ */

export const CONNECTION_KINDS = ["ollama", "lmstudio", "llamacpp", "cloud", "custom"] as const;
export type ConnectionKind = (typeof CONNECTION_KINDS)[number];

type ConnectionRow = {
  id: string;
  user_id: string;
  label: string;
  kind: string;
  base_url: string;
  model: string;
  api_key_hash: string | null;
  created_at: string;
};

export type PublicConnection = {
  id: string;
  label: string;
  kind: string;
  baseUrl: string;
  model: string;
  hasKey: boolean;
  createdAt: string;
};

export type ResolvedConnection = PublicConnection & { apiKey: string | null };

export function normalizeBaseUrl(input: string): string {
  const raw = String(input ?? "").trim();
  if (!raw) throw new AiError("Enter an endpoint URL.", 400);
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new AiError("The endpoint is not a valid URL. Include http:// or https://.", 400);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new AiError("Only http and https endpoints are supported.", 400);
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "169.254.169.254" ||
    host.startsWith("169.254.") ||
    host === "0.0.0.0" ||
    host.endsWith(".metadata.google.internal")
  ) {
    throw new AiError("That address is blocked.", 400);
  }
  // Public deployments can disable private/local endpoints. Local installs keep
  // Ollama and LM Studio working out of the box.
  const isPrivate =
    host === "localhost" ||
    host === "::1" ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^f[cd][0-9a-f]{2}:/.test(host);
  const allowLocalAi =
    process.env.AFTERHOUR_ALLOW_LOCAL_AI === "1" ||
    (!process.env.VERCEL && process.env.AFTERHOUR_ALLOW_LOCAL_AI !== "0");
  if (isPrivate && !allowLocalAi) {
    throw new AiError(
      "Private model endpoints are disabled on this deployment. Set AFTERHOUR_ALLOW_LOCAL_AI=1 to use Ollama or LM Studio here, or connect a public HTTPS endpoint.",
      400,
    );
  }
  if (raw.length > 300) throw new AiError("The endpoint URL is too long.", 400);
  return url.toString().replace(/\/+$/, "");
}

function rowToPublic(row: ConnectionRow, hasKey: boolean): PublicConnection {
  return {
    id: row.id,
    label: row.label,
    kind: row.kind,
    baseUrl: row.base_url,
    model: row.model,
    hasKey,
    createdAt: row.created_at,
  };
}

export async function listConnections(userId: string): Promise<PublicConnection[]> {
  await initAi();
  const rows = await all<ConnectionRow>(
    "SELECT * FROM ai_connections WHERE user_id = ? ORDER BY created_at ASC",
    userId,
  );
  const result: PublicConnection[] = [];
  for (const row of rows) {
    const secret = await get("SELECT connection_id FROM ai_secrets WHERE connection_id = ?", row.id);
    result.push(rowToPublic(row, Boolean(secret)));
  }
  return result;
}

export async function getConnection(userId: string, id: string): Promise<ResolvedConnection | null> {
  await initAi();
  const row = await get<ConnectionRow>("SELECT * FROM ai_connections WHERE id = ? AND user_id = ?", id, userId);
  if (!row) return null;
  const secret = await get<{ iv: string; tag: string; ciphertext: string }>(
    "SELECT iv, tag, ciphertext FROM ai_secrets WHERE connection_id = ?",
    id,
  );
  return { ...rowToPublic(row, Boolean(secret)), apiKey: decryptSecret(secret) };
}

export type CreateConnectionInput = {
  label?: string;
  kind?: string;
  baseUrl?: string;
  model?: string;
  apiKey?: string;
};

export async function createConnection(userId: string, input: CreateConnectionInput): Promise<PublicConnection> {
  await initAi();
  const label = String(input.label ?? "").trim().slice(0, 48) || "My model";
  const kind = CONNECTION_KINDS.includes(input.kind as ConnectionKind) ? String(input.kind) : "custom";
  const baseUrl = normalizeBaseUrl(String(input.baseUrl ?? ""));
  const model = String(input.model ?? "").trim().slice(0, 160);
  if (!model) throw new AiError("Enter a model id, for example llama3.2:3b.", 400);
  const apiKey = String(input.apiKey ?? "").trim().slice(0, 500);
  const id = uid("con_");
  const now = new Date().toISOString();
  await run(
    `INSERT INTO ai_connections (id, user_id, label, kind, base_url, model, api_key_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    userId,
    label,
    kind,
    baseUrl,
    model,
    apiKey ? crypto.createHash("sha256").update(apiKey).digest("hex").slice(0, 16) : null,
    now,
  );
  if (apiKey) {
    const secret = encryptSecret(apiKey);
    await run(
      `INSERT INTO ai_secrets (connection_id, iv, tag, ciphertext, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (connection_id) DO UPDATE SET
         iv = excluded.iv, tag = excluded.tag, ciphertext = excluded.ciphertext, created_at = excluded.created_at`,
      id,
      secret.iv,
      secret.tag,
      secret.ciphertext,
      now,
    );
  }
  const pref = await get<{ connection_id: string | null }>(
    "SELECT connection_id FROM ai_preferences WHERE user_id = ?",
    userId,
  );
  if (!pref?.connection_id) await setActiveConnection(userId, id);
  return rowToPublic(
    { id, user_id: userId, label, kind, base_url: baseUrl, model, api_key_hash: null, created_at: now },
    Boolean(apiKey),
  );
}

export async function updateConnection(
  userId: string,
  id: string,
  patch: { label?: string; model?: string; baseUrl?: string; apiKey?: string; kind?: string },
): Promise<PublicConnection> {
  await initAi();
  const row = await get<ConnectionRow>("SELECT * FROM ai_connections WHERE id = ? AND user_id = ?", id, userId);
  if (!row) throw new AiError("Connection not found.", 404);
  const label = patch.label !== undefined ? String(patch.label).trim().slice(0, 48) || row.label : row.label;
  const model = patch.model !== undefined ? String(patch.model).trim().slice(0, 160) : row.model;
  if (!model) throw new AiError("Enter a model id.", 400);
  const baseUrl = patch.baseUrl !== undefined ? normalizeBaseUrl(patch.baseUrl) : row.base_url;
  const kind =
    patch.kind !== undefined && CONNECTION_KINDS.includes(patch.kind as ConnectionKind) ? patch.kind : row.kind;
  const apiKey = patch.apiKey !== undefined ? String(patch.apiKey).trim().slice(0, 500) : undefined;

  await run(
    "UPDATE ai_connections SET label = ?, model = ?, base_url = ?, kind = ? WHERE id = ? AND user_id = ?",
    label,
    model,
    baseUrl,
    kind,
    id,
    userId,
  );

  if (apiKey !== undefined && apiKey !== "") {
    const secret = encryptSecret(apiKey);
    await run(
      `INSERT INTO ai_secrets (connection_id, iv, tag, ciphertext, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (connection_id) DO UPDATE SET
         iv = excluded.iv, tag = excluded.tag, ciphertext = excluded.ciphertext, created_at = excluded.created_at`,
      id,
      secret.iv,
      secret.tag,
      secret.ciphertext,
      new Date().toISOString(),
    );
    await run(
      "UPDATE ai_connections SET api_key_hash = ? WHERE id = ?",
      crypto.createHash("sha256").update(apiKey).digest("hex").slice(0, 16),
      id,
    );
  }

  const hasKey = Boolean(await get("SELECT connection_id FROM ai_secrets WHERE connection_id = ?", id));
  return rowToPublic({ ...row, label, model, base_url: baseUrl, kind }, hasKey);
}

export async function deleteConnection(userId: string, id: string): Promise<boolean> {
  await initAi();
  const row = await get<{ id: string }>("SELECT id FROM ai_connections WHERE id = ? AND user_id = ?", id, userId);
  if (!row) return false;
  await run("DELETE FROM ai_secrets WHERE connection_id = ?", id);
  await run("DELETE FROM ai_connections WHERE id = ? AND user_id = ?", id, userId);
  const pref = await get<{ connection_id: string | null }>(
    "SELECT connection_id FROM ai_preferences WHERE user_id = ?",
    userId,
  );
  if (pref?.connection_id === id) {
    const next = await get<{ id: string }>(
      "SELECT id FROM ai_connections WHERE user_id = ? ORDER BY created_at ASC LIMIT 1",
      userId,
    );
    await setActiveConnection(userId, next?.id ?? null);
  }
  return true;
}

export async function setActiveConnection(userId: string, connectionId: string | null) {
  await initAi();
  if (connectionId) {
    const owned = await get("SELECT id FROM ai_connections WHERE id = ? AND user_id = ?", connectionId, userId);
    if (!owned) throw new AiError("That connection does not belong to this account.", 403);
  }
  await run(
    `INSERT INTO ai_preferences (user_id, connection_id, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET connection_id = excluded.connection_id, updated_at = excluded.updated_at`,
    userId,
    connectionId,
    new Date().toISOString(),
  );
}

export async function getActiveConnectionId(userId: string): Promise<string | null> {
  await initAi();
  const pref = await get<{ connection_id: string | null }>(
    "SELECT connection_id FROM ai_preferences WHERE user_id = ?",
    userId,
  );
  return pref?.connection_id ?? null;
}

export async function resolveActiveConnection(userId: string): Promise<ResolvedConnection | null> {
  const activeId = await getActiveConnectionId(userId);
  if (activeId) {
    const active = await getConnection(userId, activeId);
    if (active) return active;
  }
  const connections = await listConnections(userId);
  return connections.length ? getConnection(userId, connections[0].id) : null;
}

/* ------------------------------------------------------------------ */
/* provider calls                                                      */
/* ------------------------------------------------------------------ */

export class AiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Raised when the free image service asks the caller to wait before the next image. */
export class ImageLimitError extends AiError {
  retryAfter: number;
  constructor(message: string, retryAfter: number) {
    super(message, 429);
    this.retryAfter = Math.max(1, Math.ceil(retryAfter));
  }
}

export type HealthResult = {
  ok: boolean;
  status: number;
  latencyMs: number;
  models: string[];
  message: string;
  endpoint: string;
};

export async function testConnection(connection: ResolvedConnection): Promise<HealthResult> {
  const endpoint = `${connection.baseUrl}/models`;
  const started = performance.now();
  try {
    const headers: Record<string, string> = { accept: "application/json" };
    if (connection.apiKey) headers.authorization = `Bearer ${connection.apiKey}`;
    const res = await fetch(endpoint, { headers, signal: AbortSignal.timeout(10_000), cache: "no-store" });
    const latencyMs = Math.round(performance.now() - started);
    const text = await res.text();
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        latencyMs,
        models: [],
        message: friendlyProviderError(res.status, text),
        endpoint,
      };
    }
    let models: string[] = [];
    try {
      const json = JSON.parse(text) as { data?: { id?: string }[]; models?: { name?: string }[] };
      models = [
        ...(json.data ?? []).map((m) => String(m.id ?? "")).filter(Boolean),
        ...(json.models ?? []).map((m) => String(m.name ?? "")).filter(Boolean),
      ].slice(0, 80);
    } catch {
      return {
        ok: false,
        status: res.status,
        latencyMs,
        models: [],
        message: "The endpoint answered, but not with JSON. Check the base URL, for example http://127.0.0.1:11434/v1.",
        endpoint,
      };
    }
    return {
      ok: true,
      status: res.status,
      latencyMs,
      models,
      message: models.length
        ? `${models.length} model${models.length === 1 ? "" : "s"} listed.`
        : "Endpoint reached. It lists no models, but chat may still work.",
      endpoint,
    };
  } catch (error) {
    const latencyMs = Math.round(performance.now() - started);
    const message =
      error instanceof Error
        ? error.name === "TimeoutError"
          ? "The endpoint did not answer within 10 seconds."
          : error.message
        : "The endpoint could not be reached.";
    return { ok: false, status: 0, latencyMs, models: [], message, endpoint };
  }
}

function friendlyProviderError(status: number, body: string): string {
  const detail = body.replace(/\s+/g, " ").slice(0, 260);
  if (/FREE_LIMIT|Free limit reached/i.test(body)) {
    const wait = body.match(/Retry after (\d+)\s*s/i)?.[1];
    return `The free Miraveil model allows one reply every 45 seconds.${wait ? ` Try again in ${wait} seconds` : " Try again shortly"}, or connect your own model in AI Studio for instant answers.`;
  }
  if (status === 401 || status === 403) return "The endpoint refused the API key (401/403).";
  if (status === 404) return "Not found. Check the base URL and that the model exists.";
  if (status === 429) return "The provider is rate limiting requests (429).";
  if (status >= 500) return `The provider failed with ${status}. ${detail}`;
  return `The provider answered ${status}. ${detail}`;
}

type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

function providerHeaders(connection: ResolvedConnection): Record<string, string> {
  const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json" };
  if (connection.apiKey) headers.authorization = `Bearer ${connection.apiKey}`;
  return headers;
}

export async function completeChat(
  connection: ResolvedConnection,
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number; timeoutMs?: number } = {},
): Promise<string> {
  const res = await fetch(`${connection.baseUrl}/chat/completions`, {
    method: "POST",
    headers: providerHeaders(connection),
    body: JSON.stringify({
      model: connection.model,
      messages,
      stream: false,
      temperature: options.temperature ?? 0.7,
      ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
    }),
    signal: AbortSignal.timeout(options.timeoutMs ?? 120_000),
    cache: "no-store",
  }).catch((error: unknown) => {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new AiError("The model took too long to answer (120 seconds).", 504);
    }
    throw new AiError(`Could not reach the model: ${error instanceof Error ? error.message : "unknown error"}`, 502);
  });
  const text = await res.text();
  if (!res.ok) throw new AiError(friendlyProviderError(res.status, text), res.status);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new AiError("The model returned a non-JSON response.", 502);
  }
  const content = extractContent(json);
  if (!content) throw new AiError("The model returned an empty answer.", 502);
  return content;
}

function extractContent(json: unknown): string {
  const data = json as {
    choices?: { message?: { content?: string | { type?: string; text?: string }[] }; text?: string; delta?: { content?: string } }[];
    content?: string;
    response?: string;
  };
  const choice = data.choices?.[0];
  const messageContent = choice?.message?.content;
  if (typeof messageContent === "string") return messageContent;
  if (Array.isArray(messageContent)) {
    return messageContent.map((part) => (typeof part?.text === "string" ? part.text : "")).join("");
  }
  if (typeof choice?.text === "string") return choice.text;
  if (typeof choice?.delta?.content === "string") return choice.delta.content;
  if (typeof data.content === "string") return data.content;
  if (typeof data.response === "string") return data.response;
  return "";
}

/* ------------------------------------------------------------------ */
/* rate limits                                                         */
/* ------------------------------------------------------------------ */

export function rateLimit(bucket: string, limit: number, windowMs: number) {
  const map = (globalThis.__miraveilRates ??= new Map<string, number[]>());
  const now = Date.now();
  const hits = (map.get(bucket) ?? []).filter((time) => now - time < windowMs);
  if (hits.length >= limit) {
    const retryAfter = Math.max(1, Math.ceil((windowMs - (now - hits[0])) / 1000));
    return { ok: false, retryAfter };
  }
  hits.push(now);
  map.set(bucket, hits);
  return { ok: true, retryAfter: 0 };
}

/* ------------------------------------------------------------------ */
/* roles                                                               */
/* ------------------------------------------------------------------ */

export type RoleId = "assistant" | "research" | "coding" | "web" | "creative" | "video" | "files" | "game";

export const ROLE_SYSTEMS: Record<RoleId, { label: string; system: string }> = {
  assistant: {
    label: "Personal assistant",
    system:
      "You are the Miraveil personal assistant inside an anime, manga and video platform. Be concise, practical and honest. If you do not know something, say so. You cannot open the user's apps, browser or files; never claim that you did.",
  },
  research: {
    label: "Research agent",
    system:
      "You are a research analyst. Work only from the text the user supplies and your own knowledge. You cannot browse the live web from this chat; never invent sources, links or recent events. Separate facts from inference and finish with open questions.",
  },
  coding: {
    label: "Coding agent",
    system:
      "You are a senior TypeScript and Node engineer. Give complete, runnable code. Explain changed files. Never pretend to have run code or tests. Call out breaking changes and version assumptions.",
  },
  web: {
    label: "Web dev agent",
    system:
      "You are a product-minded web developer. Produce accessible, responsive, performance-aware HTML, CSS and React. Prefer the existing design system. Do not invent a backend that was not asked for.",
  },
  creative: {
    label: "Creative agent",
    system:
      "You are a creative director for anime edits, titles and visual stories. Give specific art direction, shot ideas, pacing and copy. Respect copyright: never propose copying a living artist's exact style or redistributing copyrighted footage.",
  },
  video: {
    label: "Video editing agent",
    system:
      "You are an editor who uses the Miraveil timeline. Give frame-accurate, practical instructions for cuts, keyframes, speed ramps, sound and export settings. Do not claim you rendered anything. The browser editor can export WebM with MediaRecorder where supported.",
  },
  files: {
    label: "File management agent",
    system:
      "You are a careful file organiser. Propose folder structures and naming rules. You cannot read or write the user's disk from this chat. Any command you suggest must be shown for the user to run. Warn before destructive actions.",
  },
  game: {
    label: "Game dev agent",
    system:
      "You are a game designer and Three.js engineer for Miraveil Worlds and its open-world district Kisetsu Ward (the former Nightfall game). Give practical code and design advice. Do not claim to control Blender or Unreal from this chat.",
  },
};

export function isRoleId(value: unknown): value is RoleId {
  return typeof value === "string" && value in ROLE_SYSTEMS;
}

/* ------------------------------------------------------------------ */
/* chat persistence                                                    */
/* ------------------------------------------------------------------ */

export async function saveMessage(userId: string, thread: string, role: "user" | "assistant", content: string) {
  await initAi();
  await run(
    "INSERT INTO ai_messages (id, user_id, thread, role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    uid("msg_"),
    userId,
    thread.slice(0, 40),
    role,
    content.slice(0, 32_000),
    new Date().toISOString(),
  );
}

export async function getMessages(userId: string, thread: string, limit = 80) {
  await initAi();
  const rows = await all<{ id: string; role: string; content: string; created_at: string }>(
    `SELECT id, role, content, created_at FROM ai_messages
     WHERE user_id = ? AND thread = ? ORDER BY created_at DESC LIMIT ?`,
    userId,
    thread.slice(0, 40),
    limit,
  );
  return rows.reverse();
}

export async function clearMessages(userId: string, thread: string) {
  await initAi();
  await run("DELETE FROM ai_messages WHERE user_id = ? AND thread = ?", userId, thread.slice(0, 40));
}

/* ------------------------------------------------------------------ */
/* tasks                                                               */
/* ------------------------------------------------------------------ */

export type TaskStep = {
  title: string;
  detail: string;
  kind: "analysis" | "code" | "copy" | "command";
  requiresComputer: boolean;
  status: "pending" | "running" | "done" | "skipped" | "failed";
  result?: string;
};

export type TaskDto = {
  id: string;
  role: RoleId;
  goal: string;
  status: string;
  steps: TaskStep[];
  logs: { at: string; text: string }[];
  createdAt: string;
  updatedAt: string;
};

type TaskRow = {
  id: string;
  user_id: string;
  role: string;
  goal: string;
  plan: string;
  status: string;
  logs: string;
  created_at: string;
  updated_at: string;
};

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function toTask(row: TaskRow): TaskDto {
  const plan = parseJson<{ steps?: TaskStep[] }>(row.plan, {});
  return {
    id: row.id,
    role: isRoleId(row.role) ? row.role : "assistant",
    goal: row.goal,
    status: row.status,
    steps: Array.isArray(plan.steps) ? plan.steps : [],
    logs: parseJson<{ at: string; text: string }[]>(row.logs, []),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getTask(userId: string, id: string): Promise<TaskDto | null> {
  await initAi();
  const row = await get<TaskRow>("SELECT * FROM ai_tasks WHERE id = ? AND user_id = ?", id, userId);
  return row ? toTask(row) : null;
}

export async function listTasks(userId: string, limit = 20): Promise<TaskDto[]> {
  await initAi();
  const rows = await all<TaskRow>(
    "SELECT * FROM ai_tasks WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
    userId,
    limit,
  );
  return rows.map(toTask);
}

export async function createTaskRow(userId: string, role: RoleId, goal: string, steps: TaskStep[]): Promise<TaskDto> {
  await initAi();
  const id = uid("task_");
  const now = new Date().toISOString();
  const logs = [{ at: now, text: "Plan created. No step runs until you press Run." }];
  await run(
    `INSERT INTO ai_tasks (id, user_id, role, goal, plan, status, logs, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    userId,
    role,
    goal,
    JSON.stringify({ steps }),
    "ready",
    JSON.stringify(logs),
    now,
    now,
  );
  const created = await getTask(userId, id);
  if (!created) throw new AiError("The task could not be saved.", 500);
  return created;
}

export async function saveTask(task: TaskDto) {
  await initAi();
  await run(
    "UPDATE ai_tasks SET status = ?, plan = ?, logs = ?, updated_at = ? WHERE id = ?",
    task.status,
    JSON.stringify({ steps: task.steps }),
    JSON.stringify(task.logs),
    task.updatedAt,
    task.id,
  );
}

export function logTask(task: TaskDto, text: string) {
  task.logs.push({ at: new Date().toISOString(), text: text.slice(0, 4000) });
  if (task.logs.length > 200) task.logs = task.logs.slice(-200);
  task.updatedAt = new Date().toISOString();
}

export function parsePlan(text: string): TaskStep[] {
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start === -1 || end <= start) throw new AiError("The model did not return a JSON plan. Try again with a clearer goal.", 502);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new AiError("The model plan was not valid JSON. Try again.", 502);
  }
  if (!Array.isArray(parsed)) throw new AiError("The plan was not a list of steps.", 502);
  const kinds = ["analysis", "code", "copy", "command"];
  const steps: TaskStep[] = parsed.slice(0, 6).map((raw) => {
    const item = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const kind = typeof item.kind === "string" && kinds.includes(item.kind) ? (item.kind as TaskStep["kind"]) : "analysis";
    return {
      title: String(item.title ?? "Untitled step").slice(0, 160),
      detail: String(item.detail ?? "").slice(0, 1200),
      kind,
      requiresComputer: Boolean(item.requiresComputer) || kind === "command",
      status: "pending",
    };
  });
  if (!steps.length) throw new AiError("The plan was empty.", 502);
  return steps;
}

/* ------------------------------------------------------------------ */
/* images                                                              */
/* ------------------------------------------------------------------ */

export const SAFETY_MESSAGE = "Safe mode is always on. Uncensored generation is not offered.";

const BLOCKED_PATTERNS: { pattern: RegExp; reason: string }[] = [
  { pattern: /\b(csam|child\s*porn|child\s*sexual|underage\s*nude|loli|shota)\b/i, reason: "Sexual content involving minors is never generated." },
  { pattern: /\b(nude|naked|topless|nsfw|porn|pornographic|hentai|explicit\s*sex|sexual\s*content)\b/i, reason: "Explicit or nude imagery is blocked." },
  { pattern: /\b(deepfake|face\s*swap\s*nude)\b/i, reason: "Real-person deepfakes are blocked." },
  { pattern: /\b(gore|dismember|decapitat|beheading)\b/i, reason: "Graphic violence is blocked." },
];

export function checkPromptSafety(prompt: string): { ok: true } | { ok: false; reason: string } {
  for (const rule of BLOCKED_PATTERNS) {
    if (rule.pattern.test(prompt)) return { ok: false, reason: rule.reason };
  }
  return { ok: true };
}

export async function countImagesToday(userId: string): Promise<number> {
  await initAi();
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const row = await get<{ count: number }>(
    "SELECT COUNT(*) AS count FROM image_jobs WHERE user_id = ? AND status = 'complete' AND created_at >= ?",
    userId,
    start.toISOString(),
  );
  return Number(row?.count ?? 0);
}

// Everything is free during the beta. The cap protects the shared image service.
export const IMAGE_LIMIT_PER_DAY = 120;

export function imageLimitFor(_user: Pick<User, "plan">, _quota: number) {
  return IMAGE_LIMIT_PER_DAY;
}

export function chooseDimensions(aspect: string, premium: boolean) {
  const max = premium ? 1536 : 1024;
  const ratios: Record<string, [number, number]> = {
    square: [1, 1],
    portrait: [3, 4],
    landscape: [4, 3],
    wide: [16, 9],
  };
  const [rw, rh] = ratios[aspect] ?? ratios.square;
  let width: number;
  let height: number;
  if (rw >= rh) {
    width = max;
    height = Math.round((max * rh) / rw);
  } else {
    height = max;
    width = Math.round((max * rw) / rh);
  }
  // Keep dimensions friendly to free inference queues.
  width = Math.round(width / 64) * 64;
  height = Math.round(height / 64) * 64;
  return { width, height };
}

export type ImageResult = { url: string; prompt: string; width: number; height: number; createdAt: string };

async function readImageResponse(res: Response): Promise<{ buffer: Buffer; contentType: string }> {
  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.startsWith("image/")) {
    throw new AiError("The image service answered with something that is not an image.", 502);
  }
  const arrayBuffer = await res.arrayBuffer();
  if (arrayBuffer.byteLength < 1024) throw new AiError("The image service returned an empty image.", 502);
  if (arrayBuffer.byteLength > 12_000_000) throw new AiError("The image was too large to store.", 502);
  return { buffer: Buffer.from(arrayBuffer), contentType };
}

function retrySecondsFromResponse(res: Response, message = ""): number {
  const header = Number(res.headers.get("retry-after"));
  if (Number.isFinite(header) && header > 0) return Math.ceil(header);
  const match = message.match(/retry after\s+(\d+)/i);
  if (match) return Number(match[1]);
  return 47;
}

/**
 * Generate one image for free.
 *
 * Without a key, the Pollinations classic route serves one `sana` image every
 * 45 seconds per network. When that slot is busy it answers 402 with a
 * Retry-After value; this function throws ImageLimitError so the caller can
 * wait and retry instead of failing the request.
 *
 * If POLLINATIONS_API_KEY is set, the keyed endpoint is tried first.
 */
export async function generateImage(
  prompt: string,
  width: number,
  height: number,
  seedValue?: number,
): Promise<{ buffer: Buffer; contentType: string }> {
  const seed =
    typeof seedValue === "number" && Number.isFinite(seedValue)
      ? Math.abs(Math.floor(seedValue)) % 1_000_000_000
      : Math.floor(Math.random() * 1_000_000_000);
  const apiKey = process.env.POLLINATIONS_API_KEY?.trim();
  if (apiKey) {
    const params = new URLSearchParams({
      width: String(width),
      height: String(height),
      nologo: "true",
      seed: String(seed),
      model: "flux",
    });
    try {
      const res = await fetch(`https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?${params}`, {
        signal: AbortSignal.timeout(90_000),
        cache: "no-store",
        headers: { accept: "image/*", authorization: `Bearer ${apiKey}` },
      });
      if (res.ok) return await readImageResponse(res);
      if (res.status === 402 || res.status === 429) {
        const body = await res.text().catch(() => "");
        const retry = retrySecondsFromResponse(res, body);
        throw new ImageLimitError(`The image service is cooling down. Retry after ${retry}s.`, retry);
      }
      // Other errors fall through to the free route below.
    } catch (error) {
      if (error instanceof ImageLimitError) throw error;
    }
  }

  const params = new URLSearchParams({
    width: String(width),
    height: String(height),
    nologo: "true",
    seed: String(seed),
  });
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?${params}`;
  let res: Response;
  try {
    res = await fetch(url, {
      signal: AbortSignal.timeout(90_000),
      cache: "no-store",
      headers: { accept: "image/*" },
    });
  } catch (error) {
    throw new AiError(
      `The image service did not answer: ${error instanceof Error ? error.message : "network error"}. Try again.`,
      502,
    );
  }
  if (res.status === 402 || res.status === 429) {
    const body = await res.text().catch(() => "");
    const retry = retrySecondsFromResponse(res, body);
    throw new ImageLimitError(`The free image service allows one image every 45 seconds. Retry after ${retry}s.`, retry);
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new AiError(`Image service error ${res.status}. ${body.slice(0, 160)}`.trim(), 502);
  }
  return readImageResponse(res);
}

export function imageDimensions(buffer: Buffer): { width: number; height: number } {
  if (buffer.length > 24 && buffer.toString("ascii", 1, 4) === "PNG") {
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    if (width && height) return { width, height };
  }
  let index = 2;
  while (index < buffer.length - 9) {
    if (buffer[index] !== 0xff) {
      index++;
      continue;
    }
    const marker = buffer[index + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const height = buffer.readUInt16BE(index + 5);
      const width = buffer.readUInt16BE(index + 7);
      if (width && height) return { width, height };
    }
    const length = buffer.readUInt16BE(index + 2);
    if (length < 2) break;
    index += 2 + length;
  }
  return { width: 0, height: 0 };
}

/**
 * Generated images live in Postgres, not on the web server disk. Vercel's
 * filesystem is read-only, so the old public/generated write failed there.
 * The returned URL streams the image back from the same-origin API.
 */
export async function ensureGeneratedAssets() {
  if (!globalThis.__miraveilAssetsReady) {
    globalThis.__miraveilAssetsReady = (async () => {
      await run(
        "CREATE TABLE IF NOT EXISTS generated_assets (id TEXT PRIMARY KEY, content_type TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL)",
      );
    })().catch((error) => {
      globalThis.__miraveilAssetsReady = undefined;
      throw error;
    });
  }
  await globalThis.__miraveilAssetsReady;
}

export async function saveGenerated(buffer: Buffer, contentType: string): Promise<string> {
  await ensureGeneratedAssets();
  const id = uid("img_");
  const type = contentType && contentType.startsWith("image/") ? contentType.split(";")[0] : "image/jpeg";
  await run(
    "INSERT INTO generated_assets (id, content_type, data, created_at) VALUES (?, ?, ?, ?)",
    id,
    type,
    buffer.toString("base64"),
    new Date().toISOString(),
  );
  return `/api/images/generate?asset=${encodeURIComponent(id)}`;
}

export async function getGeneratedAsset(id: string) {
  await ensureGeneratedAssets();
  return get<{ id: string; content_type: string; data: string }>(
    "SELECT id, content_type, data FROM generated_assets WHERE id = ?",
    id,
  );
}

export async function recordImageJob(
  userId: string,
  prompt: string,
  status: "complete" | "failed",
  url: string | null,
  error: string | null,
) {
  await initAi();
  const id = uid("job_");
  await run(
    "INSERT INTO image_jobs (id, user_id, prompt, status, url, error, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    id,
    userId,
    prompt.slice(0, 1000),
    status,
    url,
    error?.slice(0, 500) ?? null,
    new Date().toISOString(),
  );
  return id;
}

export async function listImageJobs(userId: string, limit = 24) {
  await initAi();
  return all<{ id: string; prompt: string; status: string; url: string | null; error: string | null; created_at: string }>(
    "SELECT id, prompt, status, url, error, created_at FROM image_jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
    userId,
    limit,
  );
}

/* ------------------------------------------------------------------ */
/* misc                                                                */
/* ------------------------------------------------------------------ */

export function requireOwnUser(user: User | null): User {
  if (!user) throw new AiError("Sign in to use AI Studio.", 401);
  return user;
}

export function jsonError(error: unknown) {
  if (error instanceof AiError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  const message = error instanceof Error ? error.message : "Unexpected error";
  return Response.json({ error: message }, { status: 500 });
}

export function assertSafeThread(value: unknown): "studio" | "companion" {
  return value === "companion" ? "companion" : "studio";
}
