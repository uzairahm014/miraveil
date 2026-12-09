import { NextResponse } from "next/server";
import { createSession, hashPassword, publicUser } from "@/lib/auth";
import { get, run, uid } from "@/lib/db";
import { clientKey, rateLimit } from "@/lib/rate";
import { advanceLaunchPhase } from "@/lib/growth";

export const dynamic = "force-dynamic";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const HANDLE = /^[a-z0-9_]{3,20}$/;

export async function POST(request: Request) {
  const limit = rateLimit(clientKey(request, "register"), 8, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many sign-up attempts. Try again later." }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const email = String(body.email ?? "").trim().toLowerCase();
  const handle = String(body.handle ?? "").trim().toLowerCase().replace(/^@/, "");
  const displayName = String(body.displayName ?? "").trim();
  const password = String(body.password ?? "");

  if (!EMAIL.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (!HANDLE.test(handle)) {
    return NextResponse.json({ error: "Handle must be 3–20 characters: letters, numbers or underscore." }, { status: 400 });
  }
  if (!displayName || displayName.length > 40) {
    return NextResponse.json({ error: "Display name must be 1–40 characters." }, { status: 400 });
  }
  if (password.length < 8) return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
  if (password.length > 200) return NextResponse.json({ error: "Password is too long." }, { status: 400 });

  if (get("SELECT id FROM users WHERE email = ?", email)) {
    return NextResponse.json({ error: "An account with that email already exists." }, { status: 409 });
  }
  if (get("SELECT id FROM users WHERE handle = ?", handle)) {
    return NextResponse.json({ error: "That handle is taken." }, { status: 409 });
  }

  const id = uid("u_");
  run(
    `INSERT INTO users (id, email, handle, display_name, password_hash, bio, plan, points, created_at)
     VALUES (?, ?, ?, ?, ?, '', 'free', 0, ?)`,
    id,
    email,
    handle,
    displayName,
    hashPassword(password),
    new Date().toISOString(),
  );
  await createSession(id);
  advanceLaunchPhase();

  const user = get(
    "SELECT id, email, handle, display_name, avatar_url, banner_url, bio, plan, points, created_at FROM users WHERE id = ?",
    id,
  );
  return NextResponse.json({ user: user ? publicUser(user as never) : null }, { status: 201 });
}
