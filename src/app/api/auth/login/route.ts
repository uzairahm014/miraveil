import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createSession, publicUser, verifyPassword, type User } from "@/lib/auth";
import { ensureTeamAccount } from "@/lib/community";
import { get, run } from "@/lib/db";
import { notifyUser } from "@/lib/notifications";
import { clientKey, rateLimit } from "@/lib/rate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const limit = rateLimit(clientKey(request, "login"), 12, 15 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many attempts. Wait a few minutes." }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const email = String(body?.email ?? "").trim().toLowerCase();
  const password = String(body?.password ?? "");
  if (!email || !password) return NextResponse.json({ error: "Email and password are required." }, { status: 400 });

  const ownerPassword = (process.env.OWNER_PASSWORD ?? "").trim();
  if (ownerPassword.length >= 24 && email === "team@miraveil.local") {
    const provided = Buffer.from(password);
    const expected = Buffer.from(ownerPassword);
    if (provided.length === expected.length && crypto.timingSafeEqual(provided, expected)) {
      const teamId = await ensureTeamAccount();
      const owner = await get<User>("SELECT * FROM users WHERE id = ?", teamId);
      if (!owner) return NextResponse.json({ error: "The owner account is not ready." }, { status: 503 });
      await createSession(owner.id, owner.role);
      return NextResponse.json({ user: publicUser(owner) });
    }
  }

  const user = await get<User>("SELECT * FROM users WHERE email = ?", email);
  if (!user || !verifyPassword(password, user.password_hash ?? "")) {
    return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
  }

  const ua = (request.headers.get("user-agent") ?? "unknown").slice(0, 180);
  try {
    await run(
      "CREATE TABLE IF NOT EXISTS login_devices (user_id TEXT NOT NULL, ua TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (user_id, ua))",
    );
    const known = await get("SELECT 1 FROM login_devices WHERE user_id = ? AND ua = ?", user.id, ua);
    if (!known) {
      await run("INSERT INTO login_devices (user_id, ua, created_at) VALUES (?, ?, ?)", user.id, ua, new Date().toISOString());
      await notifyUser({
        userId: user.id,
        kind: "message",
        title: "New sign-in",
        body: "A new device signed in to your account.",
        href: "/notifications",
      }).catch(() => undefined);
    }
  } catch {
    /* Device tracking must never block a sign-in. */
  }
  await createSession(user.id, user.role);
  return NextResponse.json({ user: publicUser(user) });
}
