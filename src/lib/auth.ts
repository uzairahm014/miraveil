import crypto from "node:crypto";
import { cookies } from "next/headers";
import { get, run } from "./db";

export type User = {
  id: string;
  email: string;
  handle: string;
  display_name: string;
  password_hash: string;
  avatar_url: string | null;
  banner_url: string | null;
  bio: string;
  plan: string;
  points: number;
  role: string;
  created_at: string;
};

const COOKIE = "ah_session";
const MAX_AGE = 60 * 60 * 24 * 30;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const test = crypto.scryptSync(password, salt, 64);
  const known = Buffer.from(hash, "hex");
  return test.length === known.length && crypto.timingSafeEqual(test, known);
}

export async function createSession(userId: string, role = "member"): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  const expires = new Date(now.getTime() + MAX_AGE * 1000);
  await run(
    "INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
    token,
    userId,
    now.toISOString(),
    expires.toISOString(),
  );
  const jar = await cookies();
  const cookieOptions = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  };
  jar.set(COOKIE, token, cookieOptions);
  const secret = process.env.AFTERHOUR_SECRET ?? "";
  if (secret) {
    const signature = crypto.createHmac("sha256", secret).update(`role:${role}`).digest("hex");
    jar.set("ah_role", `${role}.${signature}`, cookieOptions);
  }
  return token;
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await run("DELETE FROM sessions WHERE token = ?", token);
  jar.delete(COOKIE);
  jar.delete("ah_role");
}

export async function getSessionUser(): Promise<User | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const row = await get<User & { expires_at: string }>(
    `SELECT u.*, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`,
    token,
  );
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await run("DELETE FROM sessions WHERE token = ?", token);
    return null;
  }
  return row;
}

export async function requireUser(): Promise<User> {
  const user = await getSessionUser();
  if (!user) throw new Unauthorized();
  return user;
}

export async function requireOwner(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "owner") throw new Forbidden();
  return user;
}

export class Unauthorized extends Error {
  constructor() {
    super("Sign in to continue");
  }
}

export class Forbidden extends Error {
  constructor() {
    super("Only the owner can do that.");
  }
}

export function publicUser(user: User) {
  return {
    id: user.id,
    handle: user.handle,
    displayName: user.display_name,
    avatarUrl: user.avatar_url,
    bannerUrl: user.banner_url,
    bio: user.bio,
    plan: user.plan,
    points: user.points,
    role: user.role,
    createdAt: user.created_at,
  };
}
