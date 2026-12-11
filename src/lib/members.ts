import { get } from "./db";

/** The official team account is not a member, so it does not count. */
export const MEMBER_COUNT_SQL = "SELECT COUNT(*) AS c FROM users WHERE handle <> 'miraveil'";

/** Real members only, read from the users table on every call. */
export async function memberCount(): Promise<number> {
  const row = await get<{ c: number }>(MEMBER_COUNT_SQL);
  return Number(row?.c ?? 0);
}
