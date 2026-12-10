import { all, get, run, uid } from "./db";
import { allowedPushEndpoint, pushConfigured, sendWebPush, type PushPayload, type PushRecord } from "./push";

export type NotificationKind = "message" | "call" | "chapter" | "episode";
export type NotificationPreferenceKey = "messages" | "calls" | "chapters" | "episodes";

export type NotificationPreferences = {
  master: boolean;
  messages: boolean;
  calls: boolean;
  chapters: boolean;
  episodes: boolean;
};

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  master: false,
  messages: true,
  calls: true,
  chapters: true,
  episodes: true,
};

export function preferenceKeyFor(kind: NotificationKind): NotificationPreferenceKey {
  if (kind === "message") return "messages";
  if (kind === "call") return "calls";
  if (kind === "chapter") return "chapters";
  return "episodes";
}

export async function getNotificationPreferences(userId: string): Promise<NotificationPreferences> {
  const row = await get<{
    master: number;
    messages: number;
    calls: number;
    chapters: number;
    episodes: number;
  }>(
    "SELECT master, messages, calls, chapters, episodes FROM notification_preferences WHERE user_id = ?",
    userId,
  );
  if (!row) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  return {
    master: Number(row.master) === 1,
    messages: Number(row.messages) === 1,
    calls: Number(row.calls) === 1,
    chapters: Number(row.chapters) === 1,
    episodes: Number(row.episodes) === 1,
  };
}

export async function saveNotificationPreferences(
  userId: string,
  patch: Partial<NotificationPreferences>,
): Promise<NotificationPreferences> {
  const current = await getNotificationPreferences(userId);
  const next: NotificationPreferences = {
    master: patch.master ?? current.master,
    messages: patch.messages ?? current.messages,
    calls: patch.calls ?? current.calls,
    chapters: patch.chapters ?? current.chapters,
    episodes: patch.episodes ?? current.episodes,
  };
  await run(
    `INSERT INTO notification_preferences (user_id, master, messages, calls, chapters, episodes, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       master = excluded.master, messages = excluded.messages, calls = excluded.calls,
       chapters = excluded.chapters, episodes = excluded.episodes, updated_at = excluded.updated_at`,
    userId,
    next.master ? 1 : 0,
    next.messages ? 1 : 0,
    next.calls ? 1 : 0,
    next.chapters ? 1 : 0,
    next.episodes ? 1 : 0,
    new Date().toISOString(),
  );
  return next;
}

export async function savePushSubscription(
  userId: string,
  subscription: { endpoint: string; p256dh: string; auth: string },
  userAgent: string | null,
): Promise<{ ok: boolean }> {
  if (!allowedPushEndpoint(subscription.endpoint) || subscription.endpoint.length > 2000) {
    return { ok: false };
  }
  let p256dh: Buffer;
  let auth: Buffer;
  try {
    p256dh = Buffer.from(subscription.p256dh, "base64url");
    auth = Buffer.from(subscription.auth, "base64url");
  } catch {
    return { ok: false };
  }
  if (p256dh.length !== 65 || auth.length !== 16) return { ok: false };
  const now = new Date().toISOString();
  await run(
    `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, user_agent, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET
       user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
       user_agent = excluded.user_agent, updated_at = excluded.updated_at`,
    uid("ps_"),
    userId,
    subscription.endpoint,
    subscription.p256dh,
    subscription.auth,
    userAgent?.slice(0, 300) ?? null,
    now,
    now,
  );
  return { ok: true };
}

export async function removePushSubscription(userId: string, endpoint: string): Promise<void> {
  if (!endpoint) return;
  await run("DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?", userId, endpoint);
}

type SubscriptionRow = PushRecord;

async function subscriptionsFor(userId: string): Promise<SubscriptionRow[]> {
  return all<SubscriptionRow>(
    "SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ? ORDER BY updated_at DESC",
    userId,
  );
}

async function sendPush(userId: string, kind: NotificationKind, payload: PushPayload): Promise<{ sent: number; removed: number }> {
  const prefs = await getNotificationPreferences(userId);
  const key = preferenceKeyFor(kind);
  if (!prefs.master || !prefs[key] || !pushConfigured()) return { sent: 0, removed: 0 };
  const subscriptions = await subscriptionsFor(userId);
  let sent = 0;
  let removed = 0;
  for (const subscription of subscriptions) {
    const result = await sendWebPush(subscription, payload);
    if (result.ok) sent += 1;
    if (result.gone) {
      await run("DELETE FROM push_subscriptions WHERE endpoint = ?", subscription.endpoint);
      removed += 1;
    }
  }
  return { sent, removed };
}

export async function notifyUser({
  userId,
  kind,
  title,
  body,
  href,
  requireInteraction = false,
}: {
  userId: string;
  kind: NotificationKind;
  title: string;
  body: string;
  href: string;
  requireInteraction?: boolean;
}): Promise<{ id: string; pushSent: number; pushRemoved: number }> {
  const id = uid("n_");
  const createdAt = new Date().toISOString();
  await run(
    `INSERT INTO notifications (id, user_id, kind, title, body, href, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    id,
    userId,
    kind,
    title.slice(0, 120),
    body.slice(0, 500),
    href.slice(0, 300),
    createdAt,
  );
  const pushed = await sendPush(userId, kind, {
    title: title.slice(0, 120),
    body: body.slice(0, 240),
    icon: "/icon.svg",
    badge: "/icon.svg",
    url: href,
    tag: `${kind}-${id}`,
    kind,
    requireInteraction,
  });
  return { id, pushSent: pushed.sent, pushRemoved: pushed.removed };
}

export async function notifyNewChapter(input: {
  mangaId: number;
  mangaTitle: string;
  label: string;
  excludeUserId?: string;
}): Promise<{ duplicate: boolean; notified: number; pushSent: number }> {
  return announceContent({
    kind: "chapter",
    contentId: input.mangaId,
    title: input.mangaTitle,
    label: input.label,
    href: `/manga/${input.mangaId}`,
    excludeUserId: input.excludeUserId,
  });
}

export async function notifyNewEpisode(input: {
  animeId: number;
  animeTitle: string;
  label: string;
  excludeUserId?: string;
}): Promise<{ duplicate: boolean; notified: number; pushSent: number }> {
  return announceContent({
    kind: "episode",
    contentId: input.animeId,
    title: input.animeTitle,
    label: input.label,
    href: `/anime/${input.animeId}`,
    excludeUserId: input.excludeUserId,
  });
}

async function announceContent({
  kind,
  contentId,
  title,
  label,
  href,
  excludeUserId,
}: {
  kind: "chapter" | "episode";
  contentId: number;
  title: string;
  label: string;
  href: string;
  excludeUserId?: string;
}): Promise<{ duplicate: boolean; notified: number; pushSent: number }> {
  const id = uid("cu_");
  const createdAt = new Date().toISOString();
  const inserted = await run(
    `INSERT INTO content_updates (id, kind, content_id, label, title, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (kind, content_id, label) DO NOTHING`,
    id,
    kind,
    contentId,
    label,
    title,
    createdAt,
  );
  if (inserted.changes === 0) return { duplicate: true, notified: 0, pushSent: 0 };

  const followers =
    kind === "chapter"
      ? await all<{ user_id: string }>(
          "SELECT DISTINCT user_id FROM favourites WHERE kind = 'manga' AND ref = ?",
          String(contentId),
        )
      : await all<{ user_id: string }>(
          "SELECT DISTINCT user_id FROM watchlist WHERE anime_id = ? AND status <> 'dropped'",
          contentId,
        );
  const recipients = excludeUserId ? followers.filter((follower) => follower.user_id !== excludeUserId) : followers;

  let pushSent = 0;
  for (const follower of recipients) {
    const result = await notifyUser({
      userId: follower.user_id,
      kind,
      title: kind === "chapter" ? "New chapter" : "New episode",
      body: `${title} · ${label}`,
      href,
      requireInteraction: false,
    });
    pushSent += result.pushSent;
  }
  return { duplicate: false, notified: recipients.length, pushSent };
}
