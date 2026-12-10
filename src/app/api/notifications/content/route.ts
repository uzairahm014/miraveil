import crypto from "node:crypto";
import { get } from "@/lib/db";
import { notifyNewChapter, notifyNewEpisode } from "@/lib/notifications";

export const dynamic = "force-dynamic";

function secretMatches(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const secret = process.env.CONTENT_EVENT_SECRET ?? "";
  if (!secret) return Response.json({ error: "Content notifications are not configured." }, { status: 503 });
  const provided = request.headers.get("x-content-secret") ?? "";
  if (!secretMatches(provided, secret)) return Response.json({ error: "Not allowed." }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return Response.json({ error: "Invalid event." }, { status: 400 });
  const contentId = Number(body.contentId);
  const label = typeof body.label === "string" ? body.label.trim().slice(0, 80) : "";
  if (!Number.isInteger(contentId) || contentId <= 0 || !label) {
    return Response.json({ error: "contentId and label are required." }, { status: 400 });
  }

  if (body.kind === "chapter") {
    const manga = await get<{ title: string; title_english: string | null }>(
      "SELECT title, title_english FROM manga WHERE id = ?",
      contentId,
    );
    if (!manga) return Response.json({ error: "Manga not found." }, { status: 404 });
    const result = await notifyNewChapter({
      mangaId: contentId,
      mangaTitle: manga.title_english || manga.title,
      label,
    });
    return Response.json(result);
  }

  if (body.kind === "episode") {
    const anime = await get<{ title: string; title_english: string | null }>(
      "SELECT title, title_english FROM anime WHERE id = ?",
      contentId,
    );
    if (!anime) return Response.json({ error: "Anime not found." }, { status: 404 });
    const result = await notifyNewEpisode({
      animeId: contentId,
      animeTitle: anime.title_english || anime.title,
      label,
    });
    return Response.json(result);
  }

  return Response.json({ error: "kind must be chapter or episode." }, { status: 400 });
}
