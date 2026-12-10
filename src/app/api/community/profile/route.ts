import { requireUser } from "@/lib/auth";
import { cleanText, ensureSocialSchema, jsonError, safeExternalUrl } from "@/lib/community";
import { get, run } from "@/lib/db";
import { markUploadsShared } from "@/lib/uploads";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    await ensureSocialSchema();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return Response.json({ error: "Invalid request" }, { status: 400 });

    const displayName = cleanText(body.displayName ?? user.display_name, 40) || user.display_name;
    const bio = cleanText(body.bio ?? user.bio, 300);
    const avatar = body.avatarUrl === null ? null : safeExternalUrl(body.avatarUrl);
    const banner = body.bannerUrl === null ? null : safeExternalUrl(body.bannerUrl);
    if (body.avatarUrl && !avatar) return Response.json({ error: "Avatar must be an uploaded file or an http(s) URL." }, { status: 400 });
    if (body.bannerUrl && !banner) return Response.json({ error: "Banner must be an uploaded file or an http(s) URL." }, { status: 400 });

    let privateValue = 0;
    if (typeof body.private === "boolean") privateValue = body.private ? 1 : 0;

    let favouriteId: number | null = null;
    if (body.favouriteAnimeId !== null && body.favouriteAnimeId !== undefined && body.favouriteAnimeId !== "") {
      const parsed = Number(body.favouriteAnimeId);
      if (!Number.isInteger(parsed)) return Response.json({ error: "Invalid anime." }, { status: 400 });
      const anime = await get<{ id: number }>("SELECT id FROM anime WHERE id = ? AND published = 1", parsed);
      if (!anime) return Response.json({ error: "That anime is not in the catalogue." }, { status: 400 });
      favouriteId = parsed;
    }

    if (displayName.length < 2) return Response.json({ error: "Display name needs at least 2 characters." }, { status: 400 });

    await run(
      "UPDATE users SET display_name = ?, bio = ?, avatar_url = ?, banner_url = ? WHERE id = ?",
      displayName,
      bio,
      avatar,
      banner,
      user.id,
    );
    await run(
      `INSERT INTO profile_settings (user_id, private, favourite_anime_id, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET private = excluded.private,
         favourite_anime_id = excluded.favourite_anime_id, updated_at = excluded.updated_at`,
      user.id,
      privateValue,
      favouriteId,
      new Date().toISOString(),
    );
    // A private profile does not publish its avatar or banner to other users.
    if (privateValue === 0) await markUploadsShared(user.id, [avatar, banner]);

    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
