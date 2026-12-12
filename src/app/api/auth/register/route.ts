import { NextResponse } from "next/server";
import { createSession, hashPassword, publicUser, type User } from "@/lib/auth";
import { get, transaction, uid } from "@/lib/db";
import { clientKey, rateLimit } from "@/lib/rate";
import { advanceLaunchPhase } from "@/lib/growth";
import { creditReferral } from "@/lib/growth-analytics";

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
  const referral = String(body.ref ?? "").trim().replace(/[^a-zA-Z0-9]/g, "").slice(0, 12);

  if (!EMAIL.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (!HANDLE.test(handle)) {
    return NextResponse.json({ error: "Handle must be 3–20 characters: letters, numbers or underscore." }, { status: 400 });
  }
  if (!displayName || displayName.length > 40) {
    return NextResponse.json({ error: "Display name must be 1–40 characters." }, { status: 400 });
  }
  if (password.length < 8) return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
  if (password.length > 200) return NextResponse.json({ error: "Password is too long." }, { status: 400 });

  if (await get("SELECT id FROM users WHERE email = ?", email)) {
    return NextResponse.json({ error: "An account with that email already exists." }, { status: 409 });
  }
  if (await get("SELECT id FROM users WHERE handle = ?", handle)) {
    return NextResponse.json({ error: "That handle is taken." }, { status: 409 });
  }

  const id = uid("u_");
  const startedAt = new Date().toISOString();
  await transaction(async (client) => {
    await client.query(
      `INSERT INTO users (id, email, handle, display_name, password_hash, bio, plan, points, created_at)
       VALUES ($1, $2, $3, $4, $5, '', 'free', 50, $6)`,
      [id, email, handle, displayName, hashPassword(password), startedAt],
    );
    await client.query(
      "INSERT INTO points_ledger (id, user_id, kind, points, note, ref, created_at) VALUES ($1, $2, 'starter', 50, $3, $4, $5)",
      [uid("pt_"), id, "Starter balance for the room shop", id, startedAt],
    );
  });
  if (referral) await creditReferral(id, referral).catch(() => false);
  await createSession(id, "member");
  await advanceLaunchPhase();

  const user = await get<User>("SELECT * FROM users WHERE id = ?", id);
  return NextResponse.json({ user: user ? publicUser(user) : null }, { status: 201 });
}
