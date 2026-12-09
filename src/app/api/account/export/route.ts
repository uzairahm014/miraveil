import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { all, get } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const [
    animeList,
    progress,
    mangaProgress,
    favourites,
    posts,
    comments,
    messages,
    library,
    projects,
    theme,
    aiMessages,
    companion,
    imageJobs,
  ] = await Promise.all([
    all("SELECT * FROM watchlist WHERE user_id = ?", user.id),
    all("SELECT * FROM progress WHERE user_id = ?", user.id),
    all("SELECT * FROM manga_progress WHERE user_id = ?", user.id),
    all("SELECT * FROM favourites WHERE user_id = ?", user.id),
    all("SELECT * FROM posts WHERE user_id = ?", user.id),
    all("SELECT * FROM comments WHERE user_id = ?", user.id),
    all("SELECT * FROM messages WHERE sender_id = ?", user.id),
    all("SELECT * FROM library_items WHERE user_id = ?", user.id),
    all("SELECT id, name, updated_at, created_at FROM editor_projects WHERE user_id = ?", user.id),
    get("SELECT config, updated_at FROM themes WHERE user_id = ?", user.id),
    all("SELECT role, content, created_at FROM ai_messages WHERE user_id = ?", user.id),
    get("SELECT name, config, state, updated_at FROM companions WHERE user_id = ?", user.id),
    all("SELECT prompt, status, url, created_at FROM image_jobs WHERE user_id = ?", user.id),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    account: {
      id: user.id,
      email: user.email,
      handle: user.handle,
      displayName: user.display_name,
      bio: user.bio,
      plan: user.plan,
      points: user.points,
      createdAt: user.created_at,
    },
    animeList,
    progress,
    mangaProgress,
    favourites,
    posts,
    comments,
    messages,
    library,
    projects,
    theme: theme ?? null,
    aiMessages,
    companion: companion ?? null,
    imageJobs,
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="miraveil-${user.handle}-export.json"`,
      "cache-control": "no-store",
    },
  });
}
