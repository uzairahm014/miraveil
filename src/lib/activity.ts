import { get, run, uid } from "./db";

export type ActivityKind = "play" | "page_read";

export type ActivityTotals = {
  users: number;
  plays: number;
  pagesRead: number;
  updatedAt: string;
};

/** Records one real action. It never changes a visible product counter. */
export async function recordActivity(kind: ActivityKind, ref: string | null, userId: string | null) {
  await run(
    "INSERT INTO activity_events (id, user_id, kind, ref, created_at) VALUES (?, ?, ?, ?, ?)",
    uid("ae_"),
    userId,
    kind,
    ref ? ref.slice(0, 160) : null,
    new Date().toISOString(),
  );
}

/** Live totals for the owner panel. No cap and no stored total. */
export async function activityTotals(): Promise<ActivityTotals> {
  const row = await get<{ users: number; plays: number; pages_read: number }>(
    `SELECT
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM activity_events WHERE kind = 'play') AS plays,
       (SELECT COUNT(*) FROM activity_events WHERE kind = 'page_read') AS pages_read`,
  );
  return {
    users: Number(row?.users ?? 0),
    plays: Number(row?.plays ?? 0),
    pagesRead: Number(row?.pages_read ?? 0),
    updatedAt: new Date().toISOString(),
  };
}
