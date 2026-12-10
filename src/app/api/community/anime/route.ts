import { jsonError } from "@/lib/community";
import { all } from "@/lib/db";

export const dynamic = "force-dynamic";

type AnimeOption = { id: number; title: string; title_english: string | null; cover: string | null; year: number | null };

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").replace(/[%_]/g, "").trim().slice(0, 60);
    const term = `%${q}%`;
    const rows = q
      ? await all<AnimeOption>(
          `SELECT id, title, title_english, cover, year FROM anime
           WHERE published = 1 AND (title ILIKE ? OR title_english ILIKE ?) ORDER BY popularity DESC LIMIT 8`,
          term,
          term,
        )
      : await all<AnimeOption>(
          "SELECT id, title, title_english, cover, year FROM anime WHERE published = 1 ORDER BY popularity DESC LIMIT 8",
        );
    return Response.json({
      anime: rows.map((row) => ({ ...row, title: row.title_english || row.title })),
    });
  } catch (error) {
    return jsonError(error);
  }
}
