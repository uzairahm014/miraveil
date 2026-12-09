import { NextResponse } from "next/server";
import { destroySession, getSessionUser, verifyPassword, type User } from "@/lib/auth";
import { get, run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function DELETE(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const password = String(body?.password ?? "");
  const full = await get<User>("SELECT * FROM users WHERE id = ?", user.id);
  if (!full || !verifyPassword(password, full.password_hash ?? "")) {
    return NextResponse.json({ error: "Password is incorrect." }, { status: 401 });
  }

  await run("DELETE FROM wallpapers WHERE uploaded_by = ?", user.id);
  await run("DELETE FROM users WHERE id = ?", user.id);
  await destroySession();
  return NextResponse.json({ ok: true, deleted: true });
}
