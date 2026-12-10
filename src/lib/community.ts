import crypto from "node:crypto";
import { all, get, run, transaction, uid } from "./db";
import { hashPassword, Unauthorized, type User } from "./auth";
import { putUpload } from "./storage";

export { uid };


/* -------------------------------------------------------------------------- */
/* types safe to import with `import type` in client components               */
/* -------------------------------------------------------------------------- */

export type SocialAuthor = {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  plan: string;
};

export type FeedPost = {
  id: string;
  title: string | null;
  body: string;
  kind: string;
  mediaUrl: string | null;
  thumbUrl: string | null;
  createdAt: string;
  likes: number;
  comments: number;
  liked: boolean;
  saved: boolean;
  isOwn: boolean;
  author: SocialAuthor;
};

export type FeedComment = {
  id: string;
  body: string;
  parentId: string | null;
  createdAt: string;
  isOwn: boolean;
  author: SocialAuthor;
};

export type AchievementRow = { key: string; createdAt: string };
export type LedgerRow = { id: string; kind: string; points: number; note: string | null; createdAt: string };

export type ProfileData = {
  user: SocialAuthor & {
    bannerUrl: string | null;
    bio: string;
    points: number;
    createdAt: string;
  };
  isOwn: boolean;
  isFollowing: boolean;
  isBlocked: boolean;
  isPrivate: boolean;
  canViewPosts: boolean;
  counts: { posts: number; followers: number; following: number };
  posts: FeedPost[];
  achievements: AchievementRow[];
  ledger: LedgerRow[];
  favouriteAnime: { id: number; title: string; cover: string | null; year: number | null } | null;
  followers: SocialAuthor[];
  following: SocialAuthor[];
  messagesBlocked: boolean;
};

export type ThreadMember = SocialAuthor & {
  lastReadAt: string | null;
  online: boolean;
};

export type ChatMessage = {
  id: string;
  body: string;
  mediaUrl: string | null;
  createdAt: string;
  isOwn: boolean;
  deleted: boolean;
  sender: SocialAuthor;
};

export type ThreadSummary = {
  id: string;
  kind: string;
  title: string | null;
  updatedAt: string;
  unread: number;
  lastBody: string | null;
  lastAt: string | null;
  members: ThreadMember[];
  displayName: string;
};

/* -------------------------------------------------------------------------- */
/* schema add-ons owned by this module                                        */
/* -------------------------------------------------------------------------- */

declare global {
  // eslint-disable-next-line no-var
  var __mvSocialReady: boolean | undefined;
  // eslint-disable-next-line no-var
  var __mvTyping: Map<string, Map<string, number>> | undefined;
  // eslint-disable-next-line no-var
  var __mvRate: Map<string, number[]> | undefined;
}

/**
 * The social tables and the comments.parent_id column now live in
 * db/schema.pg.sql and are created by the data layer. This stays as an async
 * guard so callers keep one clear entry point.
 */
export async function ensureSocialSchema(): Promise<void> {
  globalThis.__mvSocialReady = true;
}

/* -------------------------------------------------------------------------- */
/* small utilities                                                            */
/* -------------------------------------------------------------------------- */

export const TEAM_HANDLE = "miraveil";

export function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, max);
}

export function isHandle(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const handle = value.toLowerCase().trim();
  return /^[a-z0-9_]{3,20}$/.test(handle) ? handle : null;
}

export function isValidMediaUrl(value: unknown): value is string {
  return typeof value === "string" && /^\/uploads\/[a-zA-Z0-9/_-]+\.(jpg|jpeg|png|webp|gif|mp4|webm|mov|ogg|m4a|mp3|wav)$/i.test(value);
}

export function isValidHttpUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 600) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function safeExternalUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (value.startsWith("/uploads/") && isValidMediaUrl(value)) return value;
  if (isValidHttpUrl(value)) return value;
  return null;
}

export function rateLimit(key: string, max: number, windowMs: number): boolean {
  if (!globalThis.__mvRate) globalThis.__mvRate = new Map();
  const store = globalThis.__mvRate;
  const now = Date.now();
  const recent = (store.get(key) ?? []).filter((stamp) => now - stamp < windowMs);
  if (recent.length >= max) {
    store.set(key, recent);
    return false;
  }
  recent.push(now);
  store.set(key, recent);
  if (store.size > 4000) {
    for (const [entry, stamps] of store) {
      if (!stamps.length || now - stamps[stamps.length - 1] > windowMs) store.delete(entry);
    }
  }
  return true;
}

export function jsonError(error: unknown) {
  if (error instanceof Unauthorized) {
    return Response.json({ error: "Sign in to continue" }, { status: 401 });
  }
  const message = error instanceof Error ? error.message : "Something went wrong";
  return Response.json({ error: message }, { status: 400 });
}

export async function touchPresence(userId: string) {
  await run("UPDATE users SET last_seen = ? WHERE id = ?", new Date().toISOString(), userId);
}

export function isOnline(lastSeen: string | null | undefined): boolean {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < 2 * 60 * 1000;
}

export function extractMentions(body: string): string[] {
  const found = body.match(/@([a-zA-Z0-9_]{2,20})/g) ?? [];
  return [...new Set(found.map((item) => item.slice(1).toLowerCase()))].slice(0, 8);
}

export function extractTags(body: string): string[] {
  const found = body.match(/#([a-zA-Z0-9_-]{2,24})/g) ?? [];
  return [...new Set(found.map((item) => item.slice(1).toLowerCase()))].slice(0, 12);
}

/* -------------------------------------------------------------------------- */
/* team account                                                               */
/* -------------------------------------------------------------------------- */

export async function ensureTeamAccount(): Promise<string> {
  const existing = await get<{ id: string }>("SELECT id FROM users WHERE handle = ?", TEAM_HANDLE);
  let teamId = existing?.id;
  if (!teamId) {
    teamId = uid("u_");
    await run(
      `INSERT INTO users (id, email, handle, display_name, password_hash, avatar_url, banner_url, bio, plan, points, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
       ON CONFLICT (handle) DO NOTHING`,
      teamId,
      "team@miraveil.local",
      TEAM_HANDLE,
      "Miraveil Team",
      hashPassword(crypto.randomBytes(24).toString("hex")),
      "/brand/mark.svg",
      null,
      "Official Miraveil account. Product notes, release news and honest status updates.",
      "free",
      new Date().toISOString(),
    );
    const created = await get<{ id: string }>("SELECT id FROM users WHERE handle = ?", TEAM_HANDLE);
    if (!created) throw new Error("The official account could not be created.");
    teamId = created.id;
  }
  const postCount = Number(
    (await get<{ count: number }>("SELECT COUNT(*) AS count FROM posts WHERE user_id = ?", teamId))?.count ?? 0,
  );
  if (postCount === 0) {
    const now = new Date().toISOString();
    await run(
      `INSERT INTO posts (id, user_id, kind, title, body, created_at) VALUES (?, ?, 'text', ?, ?, ?)
       ON CONFLICT (id) DO NOTHING`,
      `${teamId}_welcome`,
      teamId,
      "Welcome to Miraveil",
      "This is the public feed. Post an edit, share a wallpaper, or start a conversation.\n\nEverything here is written by a real account. Likes, comments and follows are counted from real actions only — there are no seeded numbers and no bot engagement. #welcome #miraveil",
      now,
    );
    await run(
      `INSERT INTO posts (id, user_id, kind, title, body, created_at) VALUES (?, ?, 'text', ?, ?, ?)
       ON CONFLICT (id) DO NOTHING`,
      `${teamId}_rewards`,
      teamId,
      "Creator rewards, explained",
      "Every real action earns points on a public ledger: a post you publish (+10, capped at 50 a day), the first like another person gives it (+1), a new follower (+2), and a daily check-in (+5).\n\nSelf-likes earn nothing. Unliking reverses the point. The ledger on your profile shows every entry. #rewards",
      now,
    );
  }
  return teamId;
}

/* -------------------------------------------------------------------------- */
/* points, achievements, notifications                                        */
/* -------------------------------------------------------------------------- */

// All earned points in one UTC day share this cap. The starter balance is not
// part of it. This stops refresh loops and repeated actions from farming points.
export const DAILY_EARN_CAP = 60;

export const ACHIEVEMENT_KEYS = [
  "first_post",
  "prolific",
  "first_follower",
  "well_liked",
  "night_owl",
  "curator",
] as const;

export type AchievementKey = (typeof ACHIEVEMENT_KEYS)[number];

export async function awardPoints(
  userId: string,
  kind: string,
  points: number,
  note: string,
  ref: string | null = null,
): Promise<boolean> {
  if (points <= 0) return false;
  return transaction(async (client) => {
    // One lock per user makes the ref check, daily-cap read and balance write
    // atomic. Parallel requests can no longer each pass the cap check.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`points:${userId}`]);
    if (ref) {
      const existing = await client.query(
        "SELECT id FROM points_ledger WHERE user_id = $1 AND kind = $2 AND ref = $3 LIMIT 1",
        [userId, kind, ref],
      );
      if (existing.rows[0]) return false;
    }
    const today = new Date().toISOString().slice(0, 10);
    const earnedResult = await client.query<{ total: number }>(
      `SELECT COALESCE(SUM(points), 0) AS total FROM points_ledger
       WHERE user_id = $1 AND points > 0 AND kind <> 'starter' AND substr(created_at, 1, 10) = $2`,
      [userId, today],
    );
    const earned = Number(earnedResult.rows[0]?.total ?? 0);
    const award = Math.min(points, Math.max(0, DAILY_EARN_CAP - earned));
    if (award <= 0) return false;
    const id = uid("pt_");
    const createdAt = new Date().toISOString();
    await client.query(
      "INSERT INTO points_ledger (id, user_id, kind, points, note, ref, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)",
      [id, userId, kind, award, note, ref, createdAt],
    );
    await client.query("UPDATE users SET points = GREATEST(0, points + $1) WHERE id = $2", [award, userId]);
    return true;
  });
}

export async function checkAchievements(userId: string): Promise<AchievementKey[]> {
  await ensureSocialSchema();
  const posts = Number(
    (await get<{ count: number }>("SELECT COUNT(*) AS count FROM posts WHERE user_id = ?", userId))?.count ?? 0,
  );
  const followers = Number(
    (await get<{ count: number }>("SELECT COUNT(*) AS count FROM follows WHERE following_id = ?", userId))?.count ?? 0,
  );
  const receivedLikes = Number(
    (
      await get<{ count: number }>(
        "SELECT COUNT(*) AS count FROM post_likes l JOIN posts p ON p.id = l.post_id WHERE p.user_id = ? AND l.user_id != p.user_id",
        userId,
      )
    )?.count ?? 0,
  );
  const saved = Number(
    (await get<{ count: number }>("SELECT COUNT(*) AS count FROM post_saves WHERE user_id = ?", userId))?.count ?? 0,
  );
  const night = Number(
    (
      await get<{ count: number }>(
        "SELECT COUNT(*) AS count FROM posts WHERE user_id = ? AND EXTRACT(HOUR FROM created_at::timestamptz) BETWEEN 0 AND 5",
        userId,
      )
    )?.count ?? 0,
  );

  const earned: AchievementKey[] = [];
  if (posts >= 1) earned.push("first_post");
  if (posts >= 10) earned.push("prolific");
  if (followers >= 1) earned.push("first_follower");
  if (receivedLikes >= 10) earned.push("well_liked");
  if (night >= 1) earned.push("night_owl");
  if (saved >= 5) earned.push("curator");

  const unlocked: AchievementKey[] = [];
  for (const key of earned) {
    const result = await run(
      `INSERT INTO achievements (user_id, key, created_at) VALUES (?, ?, ?)
       ON CONFLICT (user_id, key) DO NOTHING`,
      userId,
      key,
      new Date().toISOString(),
    );
    if (result.changes > 0) unlocked.push(key);
  }
  return unlocked;
}

export async function notify(userId: string, kind: string, body: string, href: string) {
  await run(
    "INSERT INTO notifications (id, user_id, kind, body, href, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    uid("n_"),
    userId,
    kind,
    body,
    href,
    new Date().toISOString(),
  );
}

export async function notifyMentions(
  body: string,
  actor: { id: string; display_name: string },
  href: string,
): Promise<void> {
  for (const handle of extractMentions(body)) {
    const target = await get<{ id: string }>("SELECT id FROM users WHERE handle = ?", handle);
    if (!target || target.id === actor.id) continue;
    if (await isBlocked(actor.id, target.id)) continue;
    await notify(target.id, "mention", `${actor.display_name} mentioned you`, href);
  }
}

/* -------------------------------------------------------------------------- */
/* blocks and follows                                                         */
/* -------------------------------------------------------------------------- */

export async function isBlocked(a: string, b: string): Promise<boolean> {
  if (!a || !b) return false;
  return Boolean(
    await get<{ one: number }>(
      "SELECT 1 AS one FROM blocks WHERE (user_id = ? AND blocked_id = ?) OR (user_id = ? AND blocked_id = ?)",
      a,
      b,
      b,
      a,
    ),
  );
}

export async function isFollowing(followerId: string, followingId: string): Promise<boolean> {
  if (!followerId || !followingId) return false;
  return Boolean(
    await get<{ one: number }>(
      "SELECT 1 AS one FROM follows WHERE follower_id = ? AND following_id = ?",
      followerId,
      followingId,
    ),
  );
}

export async function followerCounts(userId: string): Promise<{ followers: number; following: number }> {
  const [followers, following] = await Promise.all([
    get<{ count: number }>("SELECT COUNT(*) AS count FROM follows WHERE following_id = ?", userId),
    get<{ count: number }>("SELECT COUNT(*) AS count FROM follows WHERE follower_id = ?", userId),
  ]);
  return { followers: Number(followers?.count ?? 0), following: Number(following?.count ?? 0) };
}

/* -------------------------------------------------------------------------- */
/* feed                                                                       */
/* -------------------------------------------------------------------------- */

type PostRow = {
  id: string;
  title: string | null;
  body: string;
  kind: string;
  media_url: string | null;
  thumb_url: string | null;
  created_at: string;
  user_id: string;
  handle: string;
  display_name: string;
  avatar_url: string | null;
  plan: string;
  likes: number;
  comments: number;
  liked: number | boolean;
  saved: number | boolean;
};

function mapPost(row: PostRow, viewerId: string): FeedPost {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    kind: row.kind,
    mediaUrl: row.media_url,
    thumbUrl: row.thumb_url,
    createdAt: row.created_at,
    likes: Number(row.likes),
    comments: Number(row.comments),
    liked: Number(row.liked) === 1,
    saved: Number(row.saved) === 1,
    isOwn: row.user_id === viewerId,
    author: {
      id: row.user_id,
      handle: row.handle,
      displayName: row.display_name,
      avatarUrl: row.avatar_url,
      plan: row.plan,
    },
  };
}

const POST_SELECT = `
  SELECT p.id, p.title, p.body, p.kind, p.media_url, p.thumb_url, p.created_at, p.user_id,
         u.handle, u.display_name, u.avatar_url, u.plan,
         (SELECT COUNT(*) FROM post_likes l WHERE l.post_id = p.id) AS likes,
         (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comments,
         EXISTS(SELECT 1 FROM post_likes l2 WHERE l2.post_id = p.id AND l2.user_id = ?) AS liked,
         EXISTS(SELECT 1 FROM post_saves s WHERE s.post_id = p.id AND s.user_id = ?) AS saved
  FROM posts p
  JOIN users u ON u.id = p.user_id
  LEFT JOIN profile_settings ps ON ps.user_id = p.user_id
`;

const VISIBILITY = `
  (COALESCE(ps.private, 0) = 0 OR p.user_id = ? OR EXISTS(
      SELECT 1 FROM follows f WHERE f.follower_id = ? AND f.following_id = p.user_id))
  AND NOT EXISTS(
    SELECT 1 FROM blocks b
    WHERE (b.user_id = ? AND b.blocked_id = p.user_id) OR (b.user_id = p.user_id AND b.blocked_id = ?))
`;

export async function getFeedPosts(
  viewerId: string,
  tab: "new" | "trending" | "following" | "edits",
  limit = 20,
  offset = 0,
): Promise<FeedPost[]> {
  await ensureSocialSchema();
  await ensureTeamAccount();
  const params: unknown[] = [viewerId, viewerId, viewerId, viewerId, viewerId, viewerId];
  let filter = "";
  if (tab === "following") {
    filter =
      " AND (p.user_id IN (SELECT following_id FROM follows WHERE follower_id = ?) OR p.user_id = ? OR u.handle = 'miraveil')";
    params.push(viewerId, viewerId);
  } else if (tab === "edits") {
    filter = " AND (p.kind = 'edit' OR p.kind = 'video')";
  }
  const order =
    tab === "trending"
      ? ` ORDER BY (
            (SELECT COUNT(*) FROM post_likes tl WHERE tl.post_id = p.id) * 2 +
            (SELECT COUNT(*) FROM comments tc WHERE tc.post_id = p.id) * 3
          ) DESC, p.created_at DESC`
      : " ORDER BY p.created_at DESC";
  const rows = await all<PostRow>(
    `${POST_SELECT} WHERE ${VISIBILITY} ${filter} ${order} LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  );
  return rows.map((row) => mapPost(row, viewerId));
}

export async function getPostById(id: string, viewerId: string): Promise<FeedPost | null> {
  await ensureSocialSchema();
  const row = await get<PostRow>(
    `${POST_SELECT} WHERE p.id = ? AND ${VISIBILITY}`,
    viewerId,
    viewerId,
    id,
    viewerId,
    viewerId,
    viewerId,
    viewerId,
  );
  return row ? mapPost(row, viewerId) : null;
}

export async function postComments(postId: string, viewerId: string): Promise<FeedComment[]> {
  await ensureSocialSchema();
  const rows = await all<{
    id: string;
    body: string;
    parent_id: string | null;
    created_at: string;
    user_id: string;
    handle: string;
    display_name: string;
    avatar_url: string | null;
    plan: string;
  }>(
    `SELECT c.id, c.body, c.parent_id, c.created_at, u.id AS user_id, u.handle, u.display_name, u.avatar_url, u.plan
     FROM comments c JOIN users u ON u.id = c.user_id
     WHERE c.post_id = ? ORDER BY c.created_at ASC LIMIT 300`,
    postId,
  );
  return rows.map((row) => ({
    id: row.id,
    body: row.body,
    parentId: row.parent_id,
    createdAt: row.created_at,
    isOwn: row.user_id === viewerId,
    author: {
      id: row.user_id,
      handle: row.handle,
      displayName: row.display_name,
      avatarUrl: row.avatar_url,
      plan: row.plan,
    },
  }));
}

/* -------------------------------------------------------------------------- */
/* profiles                                                                   */
/* -------------------------------------------------------------------------- */

export async function findUserByHandle(handle: string): Promise<User | null> {
  return (await get<User>("SELECT * FROM users WHERE handle = ?", handle.toLowerCase())) ?? null;
}

export async function getProfile(handle: string, viewerId: string): Promise<ProfileData | null> {
  await ensureSocialSchema();
  if (handle === TEAM_HANDLE) await ensureTeamAccount();
  const user = await findUserByHandle(handle);
  if (!user) return null;

  const [settings, isFollowingUser, blocked] = await Promise.all([
    get<{ private: number; favourite_anime_id: number | null }>(
      "SELECT private, favourite_anime_id FROM profile_settings WHERE user_id = ?",
      user.id,
    ),
    isFollowing(viewerId, user.id),
    isBlocked(viewerId, user.id),
  ]);

  const isOwn = viewerId === user.id;
  const isPrivate = Number(settings?.private ?? 0) === 1;
  const canViewPosts = (!isPrivate || isOwn || isFollowingUser) && !blocked;

  const postsPromise = canViewPosts
    ? all<PostRow>(
        `${POST_SELECT} WHERE p.user_id = ? ORDER BY p.created_at DESC LIMIT 30`,
        viewerId,
        viewerId,
        user.id,
      )
    : Promise.resolve([] as PostRow[]);

  const [postRows, achievementRows, ledgerRows, favourite, followerRows, followingRows, counts, postCount] =
    await Promise.all([
      postsPromise,
      all<{ key: string; created_at: string }>(
        "SELECT key, created_at FROM achievements WHERE user_id = ? ORDER BY created_at DESC",
        user.id,
      ),
      all<{ id: string; kind: string; points: number; note: string | null; created_at: string }>(
        "SELECT id, kind, points, note, created_at FROM points_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 12",
        user.id,
      ),
      settings?.favourite_anime_id
        ? get<{ id: number; title: string; cover: string | null; year: number | null }>(
            "SELECT id, title, cover, year FROM anime WHERE id = ?",
            settings.favourite_anime_id,
          )
        : Promise.resolve(undefined),
      all<{ id: string; handle: string; display_name: string; avatar_url: string | null; plan: string }>(
        `SELECT u.id, u.handle, u.display_name, u.avatar_url, u.plan FROM follows f JOIN users u ON u.id = f.follower_id
         WHERE f.following_id = ? ORDER BY f.created_at DESC LIMIT 24`,
        user.id,
      ),
      all<{ id: string; handle: string; display_name: string; avatar_url: string | null; plan: string }>(
        `SELECT u.id, u.handle, u.display_name, u.avatar_url, u.plan FROM follows f JOIN users u ON u.id = f.following_id
         WHERE f.follower_id = ? ORDER BY f.created_at DESC LIMIT 24`,
        user.id,
      ),
      followerCounts(user.id),
      get<{ count: number }>("SELECT COUNT(*) AS count FROM posts WHERE user_id = ?", user.id),
    ]);

  const posts = postRows.map((row) => mapPost(row, viewerId));
  const achievements = achievementRows.map((row) => ({ key: row.key, createdAt: row.created_at }));
  const ledger = ledgerRows.map((row) => ({
    id: row.id,
    kind: row.kind,
    points: Number(row.points),
    note: row.note,
    createdAt: row.created_at,
  }));
  const followerList = followerRows.map((row) => ({
    id: row.id,
    handle: row.handle,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    plan: row.plan,
  }));
  const followingList = followingRows.map((row) => ({
    id: row.id,
    handle: row.handle,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    plan: row.plan,
  }));

  return {
    user: {
      id: user.id,
      handle: user.handle,
      displayName: user.display_name,
      avatarUrl: user.avatar_url,
      plan: user.plan,
      bannerUrl: user.banner_url,
      bio: user.bio,
      points: user.points,
      createdAt: user.created_at,
    },
    isOwn,
    isFollowing: isFollowingUser,
    isBlocked: blocked,
    isPrivate,
    canViewPosts,
    counts: { posts: Number(postCount?.count ?? 0), ...counts },
    posts,
    achievements,
    ledger,
    favouriteAnime: favourite
      ? { id: favourite.id, title: favourite.title, cover: favourite.cover, year: favourite.year }
      : null,
    followers: followerList,
    following: followingList,
    messagesBlocked: blocked,
  };
}

/* -------------------------------------------------------------------------- */
/* notifications and rewards                                                  */
/* -------------------------------------------------------------------------- */

export async function notificationsFor(userId: string, limit = 30) {
  const rows = await all<{
    id: string;
    kind: string;
    body: string;
    href: string | null;
    read_at: string | null;
    created_at: string;
  }>(
    "SELECT id, kind, body, href, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
    userId,
    limit,
  );
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    body: row.body,
    href: row.href,
    readAt: row.read_at,
    createdAt: row.created_at,
  }));
}

export async function unreadNotificationCount(userId: string): Promise<number> {
  return Number(
    (
      await get<{ count: number }>(
        "SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL",
        userId,
      )
    )?.count ?? 0,
  );
}

export async function rewardsFor(userId: string) {
  const today = new Date().toISOString().slice(0, 10);
  const [claimedRow, totalRow, ledgerRows, achievementRows] = await Promise.all([
    get<{ one: number }>(
      "SELECT 1 AS one FROM points_ledger WHERE user_id = ? AND kind = 'checkin' AND ref = ?",
      userId,
      today,
    ),
    get<{ points: number }>("SELECT points FROM users WHERE id = ?", userId),
    all<{ id: string; kind: string; points: number; note: string | null; created_at: string }>(
      "SELECT id, kind, points, note, created_at FROM points_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 10",
      userId,
    ),
    all<{ key: string; created_at: string }>(
      "SELECT key, created_at FROM achievements WHERE user_id = ? ORDER BY created_at DESC",
      userId,
    ),
  ]);
  return {
    points: Number(totalRow?.points ?? 0),
    claimedToday: Boolean(claimedRow),
    ledger: ledgerRows.map((row) => ({
      id: row.id,
      kind: row.kind,
      points: Number(row.points),
      note: row.note,
      createdAt: row.created_at,
    })),
    achievements: achievementRows.map((row) => ({ key: row.key, createdAt: row.created_at })),
  };
}

export async function suggestedCreators(viewerId: string) {
  await ensureSocialSchema();
  await ensureTeamAccount();
  const rows = await all<{
    id: string;
    handle: string;
    display_name: string;
    avatar_url: string | null;
    plan: string;
    followers: number;
    posts: number;
    following: number | boolean;
  }>(
    `SELECT u.id, u.handle, u.display_name, u.avatar_url, u.plan,
       (SELECT COUNT(*) FROM follows f WHERE f.following_id = u.id) AS followers,
       (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS posts,
       EXISTS(SELECT 1 FROM follows f2 WHERE f2.follower_id = ? AND f2.following_id = u.id) AS following
     FROM users u
     WHERE u.id != ? AND NOT EXISTS(
       SELECT 1 FROM blocks b WHERE (b.user_id = ? AND b.blocked_id = u.id) OR (b.user_id = u.id AND b.blocked_id = ?))
     ORDER BY followers DESC, posts DESC, u.created_at ASC LIMIT 5`,
    viewerId,
    viewerId,
    viewerId,
    viewerId,
  );
  return rows.map((row) => ({
    id: row.id,
    handle: row.handle,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    plan: row.plan,
    followers: Number(row.followers),
    posts: Number(row.posts),
    following: Number(row.following) === 1,
  }));
}

export async function trendingTags(limit = 10) {
  const rows = await all<{ body: string }>("SELECT body FROM posts ORDER BY created_at DESC LIMIT 400");
  const counts = new Map<string, number>();
  for (const row of rows) {
    for (const tag of extractTags(row.body)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([tag, count]) => ({ tag, count }));
}

/* -------------------------------------------------------------------------- */
/* messages                                                                   */
/* -------------------------------------------------------------------------- */

export async function canMessage(a: string, b: string): Promise<boolean> {
  return !(await isBlocked(a, b));
}

async function memberRows(threadId: string): Promise<ThreadMember[]> {
  const rows = await all<{
    id: string;
    handle: string;
    display_name: string;
    avatar_url: string | null;
    plan: string;
    last_read_at: string | null;
    last_seen: string | null;
  }>(
    `SELECT u.id, u.handle, u.display_name, u.avatar_url, u.plan, m.last_read_at, u.last_seen
     FROM thread_members m JOIN users u ON u.id = m.user_id WHERE m.thread_id = ?`,
    threadId,
  );
  return rows.map((row) => ({
    id: row.id,
    handle: row.handle,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    plan: row.plan,
    lastReadAt: row.last_read_at,
    online: isOnline(row.last_seen),
  }));
}

function displayNameFor(
  thread: { id: string; kind: string; title: string | null },
  members: ThreadMember[],
  viewerId: string,
) {
  if (thread.kind === "group") return thread.title || "Group chat";
  const other = members.find((member) => member.id !== viewerId);
  return other?.displayName ?? "Conversation";
}

export async function listThreads(viewerId: string): Promise<ThreadSummary[]> {
  const rows = await all<{ id: string; kind: string; title: string | null; updated_at: string }>(
    "SELECT t.id, t.kind, t.title, t.updated_at FROM threads t JOIN thread_members m ON m.thread_id = t.id WHERE m.user_id = ?",
    viewerId,
  );
  const result: ThreadSummary[] = [];
  for (const thread of rows) {
    const members = await memberRows(thread.id);
    if (thread.kind === "dm") {
      const otherMember = members.find((member) => member.id !== viewerId);
      if (otherMember && (await isBlocked(viewerId, otherMember.id))) continue;
    }
    const [last, membership] = await Promise.all([
      get<{ body: string; created_at: string }>(
        "SELECT body, created_at FROM messages WHERE thread_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1",
        thread.id,
      ),
      get<{ last_read_at: string | null }>(
        "SELECT last_read_at FROM thread_members WHERE thread_id = ? AND user_id = ?",
        thread.id,
        viewerId,
      ),
    ]);
    const unread = Number(
      (
        await get<{ count: number }>(
          `SELECT COUNT(*) AS count FROM messages
           WHERE thread_id = ? AND sender_id != ? AND deleted_at IS NULL
             AND created_at > COALESCE(?, '')`,
          thread.id,
          viewerId,
          membership?.last_read_at ?? "",
        )
      )?.count ?? 0,
    );
    result.push({
      id: thread.id,
      kind: thread.kind,
      title: thread.title,
      updatedAt: thread.updated_at,
      unread,
      lastBody: last?.body ?? null,
      lastAt: last?.created_at ?? null,
      members,
      displayName: displayNameFor(thread, members, viewerId),
    });
  }
  return result.sort((a, b) => (b.lastAt ?? b.updatedAt).localeCompare(a.lastAt ?? a.updatedAt));
}

export async function getThread(viewerId: string, threadId: string) {
  const membership = await get<{ one: number }>(
    "SELECT 1 AS one FROM thread_members WHERE thread_id = ? AND user_id = ?",
    threadId,
    viewerId,
  );
  if (!membership) return null;
  const thread = await get<{ id: string; kind: string; title: string | null; updated_at: string }>(
    "SELECT id, kind, title, updated_at FROM threads WHERE id = ?",
    threadId,
  );
  if (!thread) return null;
  const [members, rows] = await Promise.all([
    memberRows(threadId),
    all<{
      id: string;
      body: string;
      media_url: string | null;
      created_at: string;
      deleted_at: string | null;
      user_id: string;
      handle: string;
      display_name: string;
      avatar_url: string | null;
      plan: string;
    }>(
      `SELECT m.id, m.body, m.media_url, m.created_at, m.deleted_at, u.id AS user_id, u.handle, u.display_name, u.avatar_url, u.plan
       FROM messages m JOIN users u ON u.id = m.sender_id
       WHERE m.thread_id = ? ORDER BY m.created_at ASC LIMIT 400`,
      threadId,
    ),
  ]);
  const messages: ChatMessage[] = rows.map((row) => ({
    id: row.id,
    body: row.deleted_at ? "" : row.body,
    mediaUrl: row.deleted_at ? null : row.media_url,
    createdAt: row.created_at,
    isOwn: row.user_id === viewerId,
    deleted: Boolean(row.deleted_at),
    sender: {
      id: row.user_id,
      handle: row.handle,
      displayName: row.display_name,
      avatarUrl: row.avatar_url,
      plan: row.plan,
    },
  }));
  return {
    id: thread.id,
    kind: thread.kind,
    title: thread.title,
    members,
    messages,
    displayName: displayNameFor(thread, members, viewerId),
  };
}

export function setTyping(threadId: string, userId: string, typing: boolean) {
  if (!globalThis.__mvTyping) globalThis.__mvTyping = new Map();
  const store = globalThis.__mvTyping;
  if (!typing) {
    store.get(threadId)?.delete(userId);
    return;
  }
  const thread = store.get(threadId) ?? new Map<string, number>();
  thread.set(userId, Date.now());
  store.set(threadId, thread);
}

export function typingIn(threadId: string, exceptUserId: string): string[] {
  const thread = globalThis.__mvTyping?.get(threadId);
  if (!thread) return [];
  const now = Date.now();
  const active: string[] = [];
  for (const [userId, stamp] of thread) {
    if (now - stamp > 6000) {
      thread.delete(userId);
      continue;
    }
    if (userId !== exceptUserId) active.push(userId);
  }
  return active;
}

/* -------------------------------------------------------------------------- */
/* uploads                                                                    */
/* -------------------------------------------------------------------------- */

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};
const VIDEO_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};
const AUDIO_TYPES: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
};

function sniff(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 12) return false;
  if (ext === "jpg") return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (ext === "png") return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (ext === "webp") return buffer.subarray(0, 4).toString() === "RIFF" && buffer.subarray(8, 12).toString() === "WEBP";
  if (ext === "gif") return buffer.subarray(0, 4).toString() === "GIF8";
  if (ext === "mp4" || ext === "mov" || ext === "m4a") return buffer.subarray(4, 8).toString() === "ftyp";
  if (ext === "webm") return buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  if (ext === "ogg") return buffer.subarray(0, 4).toString() === "OggS";
  if (ext === "mp3") return buffer.subarray(0, 3).toString() === "ID3" || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0);
  if (ext === "wav") return buffer.subarray(0, 4).toString() === "RIFF";
  return false;
}

export async function saveUpload(
  file: File,
  scope: "post" | "avatar" | "banner" | "message",
): Promise<{ url: string; mime: string }> {
  const mime = file.type.toLowerCase().split(";")[0].trim();
  const ext = IMAGE_TYPES[mime] ?? VIDEO_TYPES[mime] ?? AUDIO_TYPES[mime];
  if (!ext) throw new Error("Unsupported file type. Use JPG, PNG, WebP, GIF, MP4, WebM, MOV, WebM audio, OGG, M4A, MP3 or WAV.");
  const imageOnly = scope === "avatar" || scope === "banner";
  if (imageOnly && !IMAGE_TYPES[mime]) throw new Error("Use a JPG, PNG, WebP or GIF image.");
  if (AUDIO_TYPES[mime] && scope !== "message") throw new Error("Audio uploads are only available as voice notes.");
  const limit = imageOnly
    ? 8 * 1024 * 1024
    : IMAGE_TYPES[mime]
      ? 12 * 1024 * 1024
      : AUDIO_TYPES[mime]
        ? 25 * 1024 * 1024
        : 120 * 1024 * 1024;
  if (file.size > limit) throw new Error(`File is too large. The limit is ${Math.round(limit / (1024 * 1024))} MB.`);
  const buffer = Buffer.from(await file.arrayBuffer());
  if (!sniff(buffer, ext)) throw new Error("The file does not match its declared type.");
  const folder = scope === "post" ? "posts" : scope === "message" ? "messages" : "avatars";
  const name = `${uid("m_")}.${ext}`;
  const url = await putUpload(buffer, `${folder}/${name}`, mime);
  return { url, mime };
}
