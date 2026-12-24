import { randomBytes } from "node:crypto";
import { all, get, run } from "./db";

/** Watch party rooms: synced playback plus a browser-to-browser voice call. */
export const PARTY_MAX_MEMBERS = 12;
export const PARTY_TTL_MS = 12 * 60 * 60 * 1000;
/** A member that has not polled for this long is treated as gone. */
export const PARTY_STALE_MS = 14_000;

export type PartyRoomRow = {
  id: string;
  host_user_id: string;
  anime_id: number;
  episode: number;
  audio: "sub" | "dub";
  title: string;
  cover: string | null;
  current_time: number;
  is_playing: number;
  is_active: number;
  created_at: string;
  updated_at: string;
  expires_at: string;
};

export type PartyMemberRow = {
  room_id: string;
  user_id: string;
  mic_on: number;
  in_voice: number;
  joined_at: string;
  last_seen_at: string;
  handle: string;
  display_name: string;
  avatar_url: string | null;
};

export type PartyMemberView = {
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  isHost: boolean;
  isSelf: boolean;
  inVoice: boolean;
  micOn: boolean;
};

export type PartyRoomView = {
  id: string;
  animeId: number;
  episode: number;
  audio: "sub" | "dub";
  title: string;
  cover: string | null;
  hostUserId: string;
  host: boolean;
  position: number;
  playing: boolean;
  active: boolean;
  updatedAt: string;
  expiresAt: string;
  memberCount: number;
};

export type PartySignalView = {
  seq: number;
  fromUserId: string;
  toUserId: string;
  kind: "offer" | "answer" | "candidate";
  payload: string;
  createdAt: string;
};

export function newPartyId(): string {
  return randomBytes(16).toString("hex");
}

export function isPartyId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{32}$/i.test(value);
}

export function partyEnded(room: PartyRoomRow): boolean {
  return Number(room.is_active) !== 1 || new Date(room.expires_at).getTime() <= Date.now();
}

export async function getPartyRoom(id: string): Promise<PartyRoomRow | null> {
  if (!isPartyId(id)) return null;
  return (await get<PartyRoomRow>("SELECT * FROM party_rooms WHERE id = ?", id)) ?? null;
}

export async function partyMembers(roomId: string, selfId = ""): Promise<PartyMemberRow[]> {
  const since = new Date(Date.now() - PARTY_STALE_MS).toISOString();
  return all<PartyMemberRow>(
    `SELECT m.room_id, m.user_id, m.mic_on, m.in_voice, m.joined_at, m.last_seen_at,
            u.handle, u.display_name, u.avatar_url
     FROM party_members m JOIN users u ON u.id = m.user_id
     WHERE m.room_id = ? AND m.last_seen_at > ?
     ORDER BY (m.user_id = ?) DESC, m.joined_at ASC`,
    roomId,
    since,
    selfId,
  );
}

export function memberViews(room: PartyRoomRow, rows: PartyMemberRow[], selfId: string): PartyMemberView[] {
  return rows.map((row) => ({
    userId: row.user_id,
    handle: row.handle,
    displayName: row.display_name || row.handle,
    avatarUrl: row.avatar_url ?? null,
    isHost: row.user_id === room.host_user_id,
    isSelf: row.user_id === selfId,
    inVoice: Number(row.in_voice) === 1,
    micOn: Number(row.mic_on) === 1,
  }));
}

export function roomView(room: PartyRoomRow, selfId: string, memberCount: number): PartyRoomView {
  return {
    id: room.id,
    animeId: Number(room.anime_id),
    episode: Number(room.episode),
    audio: room.audio === "dub" ? "dub" : "sub",
    title: room.title,
    cover: room.cover ?? null,
    hostUserId: room.host_user_id,
    host: room.host_user_id === selfId,
    position: Math.max(0, Number(room.current_time) || 0),
    playing: Number(room.is_playing) === 1,
    active: Number(room.is_active) === 1,
    updatedAt: room.updated_at,
    expiresAt: room.expires_at,
    memberCount,
  };
}

async function activeCount(roomId: string): Promise<number> {
  const since = new Date(Date.now() - PARTY_STALE_MS).toISOString();
  const row = await get<{ c: number }>(
    "SELECT COUNT(*) AS c FROM party_members WHERE room_id = ? AND last_seen_at > ?",
    roomId,
    since,
  );
  return Number(row?.c ?? 0);
}

/** Records a heartbeat for a member. Returns "full" when the room is at its limit. */
export async function joinParty(roomId: string, userId: string): Promise<"ok" | "full"> {
  const now = new Date().toISOString();
  const existing = await get<{ user_id: string }>(
    "SELECT user_id FROM party_members WHERE room_id = ? AND user_id = ?",
    roomId,
    userId,
  );
  if (existing) {
    await run(
      "UPDATE party_members SET last_seen_at = ? WHERE room_id = ? AND user_id = ?",
      now,
      roomId,
      userId,
    );
    return "ok";
  }
  if ((await activeCount(roomId)) >= PARTY_MAX_MEMBERS) return "full";
  await run(
    `INSERT INTO party_members (room_id, user_id, mic_on, in_voice, joined_at, last_seen_at)
     VALUES (?, ?, 0, 0, ?, ?) ON CONFLICT (room_id, user_id) DO NOTHING`,
    roomId,
    userId,
    now,
    now,
  );
  return "ok";
}

export async function partyHeartbeat(roomId: string, userId: string): Promise<void> {
  await run(
    "UPDATE party_members SET last_seen_at = ? WHERE room_id = ? AND user_id = ?",
    new Date().toISOString(),
    roomId,
    userId,
  );
}

export async function isPartyMember(roomId: string, userId: string): Promise<boolean> {
  const row = await get<{ user_id: string }>(
    "SELECT user_id FROM party_members WHERE room_id = ? AND user_id = ?",
    roomId,
    userId,
  );
  return Boolean(row);
}

export async function setPartyVoice(
  roomId: string,
  userId: string,
  inVoice: boolean,
  micOn: boolean,
): Promise<boolean> {
  const result = await run(
    `UPDATE party_members SET in_voice = ?, mic_on = ?, last_seen_at = ?
     WHERE room_id = ? AND user_id = ?`,
    inVoice ? 1 : 0,
    micOn ? 1 : 0,
    new Date().toISOString(),
    roomId,
    userId,
  );
  return result.changes > 0;
}

/** Marks a member as gone so the others drop their audio connection. */
export async function leaveParty(roomId: string, userId: string): Promise<void> {
  const gone = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  await run(
    "UPDATE party_members SET in_voice = 0, mic_on = 0, last_seen_at = ? WHERE room_id = ? AND user_id = ?",
    gone,
    roomId,
    userId,
  );
}

export async function partyState(room: PartyRoomRow, selfId: string) {
  const rows = await partyMembers(room.id, selfId);
  return { room: roomView(room, selfId, rows.length), members: memberViews(room, rows, selfId) };
}

/** Signals addressed to one member after the given sequence number. */
export async function partySignalsSince(
  roomId: string,
  userId: string,
  since: number,
): Promise<PartySignalView[]> {
  const rows = await all<{
    seq: number;
    from_user: string;
    to_user: string;
    kind: PartySignalView["kind"];
    payload: string;
    created_at: string;
  }>(
    `SELECT seq, from_user, to_user, kind, payload, created_at
     FROM party_signals WHERE room_id = ? AND to_user = ? AND seq > ?
     ORDER BY seq ASC LIMIT 120`,
    roomId,
    userId,
    Math.max(0, Math.floor(since)),
  );
  return rows.map((row) => ({
    seq: Number(row.seq),
    fromUserId: row.from_user,
    toUserId: row.to_user,
    kind: row.kind,
    payload: row.payload,
    createdAt: row.created_at,
  }));
}

export async function partyCursor(roomId: string): Promise<number> {
  const row = await get<{ seq: number | null }>(
    "SELECT MAX(seq) AS seq FROM party_signals WHERE room_id = ?",
    roomId,
  );
  return Number(row?.seq ?? 0);
}

/** Removes old signalling rows so the table stays small. */
export async function prunePartySignals(roomId: string): Promise<void> {
  const cutoff = new Date(Date.now() - 3 * 60 * 1000).toISOString();
  await run("DELETE FROM party_signals WHERE room_id = ? AND created_at < ?", roomId, cutoff).catch(
    () => undefined,
  );
}
