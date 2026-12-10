import { all, get, run, transaction, uid } from "./db";
import { isBlocked } from "./community";
import { jsonError } from "./community";

export type CallKind = "voice" | "video";
export type CallStatus = "ringing" | "active" | "ended" | "declined" | "missed" | "failed";
export type CallSignalType = "offer" | "answer" | "candidate" | "hangup" | "decline";

export type CallParty = {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
};

export type CallView = {
  id: string;
  threadId: string;
  kind: CallKind;
  status: CallStatus;
  createdAt: string;
  answeredAt: string | null;
  endedAt: string | null;
  endReason: string | null;
  duration: number | null;
  caller: CallParty;
  callee: CallParty;
};

export type CallRow = {
  id: string;
  thread_id: string;
  caller_id: string;
  callee_id: string;
  kind: CallKind;
  status: CallStatus;
  created_at: string;
  answered_at: string | null;
  ended_at: string | null;
  ended_by: string | null;
  end_reason: string | null;
  last_seen_at: string | null;
  caller_handle: string;
  caller_display_name: string;
  caller_avatar_url: string | null;
  callee_handle: string;
  callee_display_name: string;
  callee_avatar_url: string | null;
};

export type CallSignal = {
  seq: number;
  callId: string;
  fromUserId: string;
  toUserId: string;
  type: CallSignalType;
  payload: string;
  createdAt: string;
};

export class CallError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export const CALL_LINE_PREFIX = "📞 ";
export const RING_TIMEOUT_MS = 60_000;
export const ACTIVE_TIMEOUT_MS = 90_000;

const CALL_SELECT = `
  SELECT c.*,
         caller.handle AS caller_handle, caller.display_name AS caller_display_name, caller.avatar_url AS caller_avatar_url,
         callee.handle AS callee_handle, callee.display_name AS callee_display_name, callee.avatar_url AS callee_avatar_url
  FROM call_sessions c
  JOIN users caller ON caller.id = c.caller_id
  JOIN users callee ON callee.id = c.callee_id
`;

function party(id: string, handle: string, displayName: string, avatarUrl: string | null): CallParty {
  return { id, handle, displayName, avatarUrl };
}

export function callView(row: CallRow): CallView {
  const duration =
    row.answered_at && row.ended_at
      ? Math.max(1, Math.round((new Date(row.ended_at).getTime() - new Date(row.answered_at).getTime()) / 1000))
      : null;
  return {
    id: row.id,
    threadId: row.thread_id,
    kind: row.kind,
    status: row.status,
    createdAt: row.created_at,
    answeredAt: row.answered_at,
    endedAt: row.ended_at,
    endReason: row.end_reason,
    duration,
    caller: party(row.caller_id, row.caller_handle, row.caller_display_name, row.caller_avatar_url),
    callee: party(row.callee_id, row.callee_handle, row.callee_display_name, row.callee_avatar_url),
  };
}

export function formatCallDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

export function isTerminal(status: CallStatus): boolean {
  return status === "ended" || status === "declined" || status === "missed" || status === "failed";
}

export function callLineBody(call: CallRow): string {
  const label = call.kind === "video" ? "Video" : "Voice";
  if (call.status === "missed") return `${CALL_LINE_PREFIX}Missed ${label.toLowerCase()} call`;
  if (call.status === "declined") return `${CALL_LINE_PREFIX}${label} call declined`;
  if (call.status === "failed") return `${CALL_LINE_PREFIX}${label} call failed`;
  if (call.answered_at && call.ended_at) {
    const seconds = Math.max(
      1,
      Math.round((new Date(call.ended_at).getTime() - new Date(call.answered_at).getTime()) / 1000),
    );
    return `${CALL_LINE_PREFIX}${label} call · ${formatCallDuration(seconds)}`;
  }
  if (call.end_reason === "cancelled" || call.end_reason === "hangup") {
    return `${CALL_LINE_PREFIX}${label} call cancelled`;
  }
  return `${CALL_LINE_PREFIX}${label} call ended`;
}

async function insertCallLine(call: CallRow): Promise<string> {
  const body = callLineBody(call);
  const messageId = `msg_${call.id}`;
  const now = new Date().toISOString();
  const result = await run(
    `INSERT INTO messages (id, thread_id, sender_id, body, media_url, created_at)
     VALUES (?, ?, ?, ?, NULL, ?)
     ON CONFLICT (id) DO NOTHING`,
    messageId,
    call.thread_id,
    call.caller_id,
    body,
    now,
  );
  if (result.changes > 0) {
    await run("UPDATE threads SET updated_at = ? WHERE id = ?", now, call.thread_id);
  }
  return body;
}

export async function getCallRowForUser(callId: string, userId: string): Promise<CallRow | null> {
  return (
    (await get<CallRow>(`${CALL_SELECT} WHERE c.id = ? AND (c.caller_id = ? OR c.callee_id = ?)`, callId, userId, userId)) ??
    null
  );
}

async function getAnyCallRow(callId: string): Promise<CallRow | undefined> {
  return get<CallRow>(`${CALL_SELECT} WHERE c.id = ?`, callId);
}

async function finishCallInternal(
  call: CallRow,
  reason: string,
  endedBy: string | null,
): Promise<{ call: CallRow; line: string }> {
  if (isTerminal(call.status)) {
    return { call, line: await insertCallLine(call) };
  }
  const now = new Date().toISOString();
  let status: CallStatus = "ended";
  if (reason === "declined") status = "declined";
  else if (reason === "missed") status = "missed";
  else if (reason === "failed" || reason === "network" || reason === "permission") status = "failed";
  await run(
    `UPDATE call_sessions
     SET status = ?, ended_at = ?, ended_by = ?, end_reason = ?
     WHERE id = ? AND status IN ('ringing', 'active')`,
    status,
    now,
    endedBy,
    reason,
    call.id,
  );
  const updated = (await getAnyCallRow(call.id)) ?? call;
  const line = await insertCallLine(updated);
  return { call: updated, line };
}

/** Closes calls that have rung for too long, so no session stays open forever. */
export async function expireStaleCalls(userId: string): Promise<void> {
  const stale = await all<CallRow>(
    `${CALL_SELECT}
     WHERE (c.caller_id = ? OR c.callee_id = ?) AND c.status = 'ringing' AND c.created_at < ?`,
    userId,
    userId,
    new Date(Date.now() - RING_TIMEOUT_MS).toISOString(),
  );
  for (const call of stale) {
    await finishCallInternal(call, "missed", null);
  }
  const abandoned = await all<CallRow>(
    `${CALL_SELECT}
     WHERE (c.caller_id = ? OR c.callee_id = ?) AND c.status = 'active'
       AND COALESCE(c.last_seen_at, c.answered_at, c.created_at) < ?`,
    userId,
    userId,
    new Date(Date.now() - ACTIVE_TIMEOUT_MS).toISOString(),
  );
  for (const call of abandoned) {
    await finishCallInternal(call, "hangup", null);
  }
}

export async function createCall(
  userId: string,
  threadId: string,
  kind: CallKind,
): Promise<CallView> {
  if (kind !== "voice" && kind !== "video") throw new CallError("Choose voice or video.", 400);
  const members = await all<{
    id: string;
    handle: string;
    display_name: string;
    avatar_url: string | null;
  }>(
    `SELECT u.id, u.handle, u.display_name, u.avatar_url
     FROM thread_members m JOIN users u ON u.id = m.user_id
     WHERE m.thread_id = ?`,
    threadId,
  );
  if (!members.some((member) => member.id === userId)) {
    throw new CallError("Conversation not found", 404);
  }
  if (members.length !== 2) {
    throw new CallError("Calls need a one-to-one conversation.", 400);
  }
  const other = members.find((member) => member.id !== userId);
  if (!other) throw new CallError("Conversation not found", 404);
  if (await isBlocked(userId, other.id)) throw new CallError("This conversation is blocked.", 403);

  await expireStaleCalls(userId);
  await expireStaleCalls(other.id);
  const id = uid("call_");
  const now = new Date().toISOString();
  await transaction(async (client) => {
    const lockKey = `call:${[userId, other.id].sort().join(":")}`;
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [lockKey]);
    const existing = await client.query(
      `SELECT id FROM call_sessions
       WHERE status IN ('ringing', 'active')
         AND (caller_id IN ($1, $2) OR callee_id IN ($1, $2))
       LIMIT 1`,
      [userId, other.id],
    );
    if (existing.rows[0]) throw new CallError("A call is already in progress.", 409);
    await client.query(
      `INSERT INTO call_sessions (id, thread_id, caller_id, callee_id, kind, status, created_at, last_seen_at)
       VALUES ($1, $2, $3, $4, $5, 'ringing', $6, $6)`,
      [id, threadId, userId, other.id, kind, now],
    );
  });
  const row = await getAnyCallRow(id);
  if (!row) throw new CallError("Could not start the call.", 500);
  return callView(row);
}

export async function acceptCall(callId: string, userId: string): Promise<CallView> {
  const call = await getCallRowForUser(callId, userId);
  if (!call) throw new CallError("Call not found", 404);
  if (call.callee_id !== userId) throw new CallError("Call not found", 404);
  if (call.status === "active") return callView(call);
  if (call.status !== "ringing") throw new CallError("This call has already ended.", 409);
  const now = new Date().toISOString();
  await run(
    `UPDATE call_sessions
     SET status = 'active', answered_at = COALESCE(answered_at, ?), last_seen_at = ?
     WHERE id = ? AND callee_id = ? AND status = 'ringing'`,
    now,
    now,
    callId,
    userId,
  );
  const updated = (await getAnyCallRow(callId)) ?? call;
  if (updated.status !== "active") throw new CallError("This call has already ended.", 409);
  return callView(updated);
}

export async function endCall(callId: string, userId: string, reason: string): Promise<CallView> {
  const allowed = new Set(["hangup", "declined", "missed", "failed", "network", "permission", "cancelled"]);
  if (!allowed.has(reason)) throw new CallError("Unknown end reason.", 400);
  const call = await getCallRowForUser(callId, userId);
  if (!call) throw new CallError("Call not found", 404);
  if (reason === "declined" && call.callee_id !== userId) {
    throw new CallError("Only the person who was called can decline.", 403);
  }
  const result = await finishCallInternal(call, reason, userId);
  return callView(result.call);
}

export async function postSignal(
  callId: string,
  userId: string,
  type: CallSignalType,
  payload: string,
): Promise<{ call: CallView; signal: CallSignal }> {
  const call = await getCallRowForUser(callId, userId);
  if (!call) throw new CallError("Call not found", 404);
  if (isTerminal(call.status)) throw new CallError("This call has already ended.", 409);
  if (type === "offer" && call.caller_id !== userId) throw new CallError("Only the caller can send an offer.", 403);
  if (type === "answer" && call.callee_id !== userId) throw new CallError("Only the callee can send an answer.", 403);
  if (type === "decline" && call.callee_id !== userId) throw new CallError("Call not found", 404);
  if (type === "decline" && call.status !== "ringing") throw new CallError("This call already started.", 409);
  if (!payload) throw new CallError("Missing signal payload.", 400);

  const otherUserId = call.caller_id === userId ? call.callee_id : call.caller_id;
  const createdAt = new Date().toISOString();
  const inserted = await get<{ seq: number }>(
    `INSERT INTO call_signals (call_id, from_user, to_user, type, payload, created_at)
     VALUES (?, ?, ?, ?, ?, ?) RETURNING seq`,
    callId,
    userId,
    otherUserId,
    type,
    payload,
    createdAt,
  );
  await run(
    "UPDATE call_sessions SET last_seen_at = ? WHERE id = ? AND status IN ('ringing', 'active')",
    createdAt,
    callId,
  );
  if (type === "answer" && call.status === "ringing") {
    await run(
      `UPDATE call_sessions SET status = 'active', answered_at = COALESCE(answered_at, ?)
       WHERE id = ? AND status IN ('ringing', 'active')`,
      createdAt,
      callId,
    );
  }
  if (type === "decline") {
    await finishCallInternal(call, "declined", userId);
  }
  if (type === "hangup") {
    await finishCallInternal(call, "hangup", userId);
  }
  const updated = (await getAnyCallRow(callId)) ?? call;
  return {
    call: callView(updated),
    signal: {
      seq: Number(inserted?.seq ?? 0),
      callId,
      fromUserId: userId,
      toUserId: otherUserId,
      type,
      payload,
      createdAt,
    },
  };
}

export async function listSignals(callId: string, userId: string, since: number): Promise<{ call: CallView; signals: CallSignal[]; cursor: number }> {
  let call = await getCallRowForUser(callId, userId);
  if (!call) throw new CallError("Call not found", 404);
  if (call.status === "ringing" && Date.now() - new Date(call.created_at).getTime() > RING_TIMEOUT_MS) {
    const finished = await finishCallInternal(call, "missed", null);
    call = finished.call;
  }
  if (call.status === "active" || call.status === "ringing") {
    const seenAt = new Date().toISOString();
    await run(
      "UPDATE call_sessions SET last_seen_at = ? WHERE id = ? AND status IN ('ringing', 'active')",
      seenAt,
      callId,
    );
    call = (await getAnyCallRow(callId)) ?? call;
  }
  const rows = await all<{
    seq: number;
    call_id: string;
    from_user: string;
    to_user: string;
    type: CallSignalType;
    payload: string | null;
    created_at: string;
  }>(
    `SELECT seq, call_id, from_user, to_user, type, payload, created_at
     FROM call_signals WHERE call_id = ? AND seq > ? ORDER BY seq ASC LIMIT 300`,
    callId,
    Math.max(0, Math.floor(since)),
  );
  const signals = rows.map((row) => ({
    seq: Number(row.seq),
    callId: row.call_id,
    fromUserId: row.from_user,
    toUserId: row.to_user,
    type: row.type,
    payload: row.payload ?? "",
    createdAt: row.created_at,
  }));
  return {
    call: callView(call),
    signals,
    cursor: signals.length ? signals[signals.length - 1].seq : Math.max(0, Math.floor(since)),
  };
}

export async function incomingCalls(userId: string): Promise<CallView[]> {
  await expireStaleCalls(userId);
  const rows = await all<CallRow>(
    `${CALL_SELECT} WHERE c.callee_id = ? AND c.status = 'ringing' ORDER BY c.created_at DESC LIMIT 5`,
    userId,
  );
  return rows.map(callView);
}

export function callJsonError(error: unknown) {
  if (error instanceof CallError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  return jsonError(error);
}
