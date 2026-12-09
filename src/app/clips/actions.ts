"use server";

import { getSessionUser } from "@/lib/auth";
import { run } from "@/lib/db";

type ClipInput = { id: string; title: string; src: string; category: string };

function clean(input: ClipInput): ClipInput | null {
  if (!input || typeof input !== "object") return null;
  const id = typeof input.id === "string" ? input.id.slice(0, 160) : "";
  const title = typeof input.title === "string" ? input.title.slice(0, 200) : "";
  const src = typeof input.src === "string" ? input.src : "";
  const category = typeof input.category === "string" ? input.category.slice(0, 60) : "Clip";
  if (!id || !title) return null;
  if (!src.startsWith("/clips/") && !src.startsWith("https://")) return null;
  return { id, title, src, category };
}

export async function saveClipToLibrary(input: ClipInput): Promise<{ ok: boolean; error?: string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Sign in to save to your library." };
  const clip = clean(input);
  if (!clip) return { ok: false, error: "That clip could not be saved." };
  run(
    `INSERT INTO library_items (user_id, kind, ref, title, meta, created_at)
     VALUES (?, 'clip', ?, ?, ?, ?)
     ON CONFLICT(user_id, kind, ref) DO UPDATE SET title = excluded.title, meta = excluded.meta`,
    user.id,
    clip.id,
    clip.title,
    JSON.stringify({ src: clip.src, category: clip.category }),
    new Date().toISOString(),
  );
  return { ok: true };
}

export async function removeClipFromLibrary(id: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Sign in to change your library." };
  if (typeof id !== "string" || !id) return { ok: false, error: "Invalid clip." };
  run("DELETE FROM library_items WHERE user_id = ? AND kind = 'clip' AND ref = ?", user.id, id);
  return { ok: true };
}
