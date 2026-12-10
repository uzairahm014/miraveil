import { requireUser } from "@/lib/auth";
import {
  awardPoints,
  checkAchievements,
  cleanText,
  ensureTeamAccount,
  extractTags,
  getPostById,
  isBlocked,
  isValidMediaUrl,
  jsonError,
  notifyMentions,
  rateLimit,
  uid,
} from "@/lib/community";
import { get, run } from "@/lib/db";
import { markUploadsShared } from "@/lib/uploads";

export const dynamic = "force-dynamic";

const KINDS = new Set(["text", "image", "video", "edit"]);

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    await ensureTeamAccount();
    if (!rateLimit(`post:${user.id}`, 5, 10 * 60 * 1000)) {
      return Response.json({ error: "Slow down. You can publish 5 posts every 10 minutes." }, { status: 429 });
    }
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return Response.json({ error: "Invalid request" }, { status: 400 });

    const text = cleanText(body.body, 2000);
    const title = cleanText(body.title, 120) || null;
    const mediaUrl = body.mediaUrl ?? null;
    const kind = KINDS.has(String(body.kind)) ? String(body.kind) : text ? "text" : "image";
    const rawTags: unknown[] = Array.isArray(body.tags) ? body.tags.slice(0, 6) : [];
    const tags = rawTags
      .map((tag) => cleanText(tag, 24).replace(/^#/, "").replace(/[^a-zA-Z0-9_-]/g, ""))
      .filter(Boolean);

    if (!text && !mediaUrl) return Response.json({ error: "Write something or attach media." }, { status: 400 });
    if (mediaUrl !== null && !isValidMediaUrl(mediaUrl)) {
      return Response.json({ error: "Upload the media through Miraveil first." }, { status: 400 });
    }
    if (kind === "video" || kind === "edit") {
      const videoMedia = /[?&]kind=video(?:&|$)/i.test(String(mediaUrl ?? "")) || /\.(mp4|webm|mov)(?:\?|$)/i.test(String(mediaUrl ?? ""));
      if (!mediaUrl || !videoMedia) {
        return Response.json({ error: "An edit needs an MP4, WebM or MOV video." }, { status: 400 });
      }
    }
    if (kind === "image" && !mediaUrl) {
      return Response.json({ error: "Attach an image for an image post." }, { status: 400 });
    }

    let finalBody = text;
    if (tags.length) {
      finalBody = `${finalBody}${finalBody ? "\n\n" : ""}${tags.map((tag) => `#${tag}`).join(" ")}`.slice(0, 2000);
    }
    if (!finalBody && !mediaUrl) return Response.json({ error: "Write something or attach media." }, { status: 400 });

    const id = uid("p_");
    const now = new Date().toISOString();
    await run(
      `INSERT INTO posts (id, user_id, kind, title, body, media_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      user.id,
      kind,
      title,
      finalBody,
      mediaUrl,
      now,
    );
    // Only share the file after the post exists. A failed insert must not
    // leave a private upload readable by other accounts.
    await markUploadsShared(user.id, [mediaUrl]);

    if (user.handle !== "miraveil") {
      const today = now.slice(0, 10);
      const earned =
        (await get<{ total: number }>(
          `SELECT COALESCE(SUM(points), 0) AS total FROM points_ledger
           WHERE user_id = ? AND kind = 'post_created' AND substr(created_at, 1, 10) = ?`,
          user.id,
          today,
        ))?.total ?? 0;
      const award = Math.max(0, Math.min(10, 50 - Number(earned)));
      if (award > 0) await awardPoints(user.id, "post_created", award, "Published a post", id);
    }

    await notifyMentions(finalBody, { id: user.id, display_name: user.display_name }, `/community?post=${id}`);
    await checkAchievements(user.id);

    const post = await getPostById(id, user.id);
    return Response.json({ post, tags: extractTags(finalBody) }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
