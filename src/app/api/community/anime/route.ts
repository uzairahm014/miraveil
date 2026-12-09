import { jsonError } from "@/lib/community";
import { all } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").replace(/[%_]/g, "").trim().slice(0, 60);
    const term = `%${q}%`;
    const rows = q
      ? all<{ id: number; title: string; title_english: string | null; cover: string | null; year: number | null }>(
          `SELECT id, title, title_english, cover, year FROM anime
           WHERE title LIKE ? OR title_english LIKE ? ORDER BY popularity DESC LIMIT 8`,
          term,
          term,
        )
      : all<{ id: number; title: string; title_english: string | null; cover: string | null; year: number | null }>(
          "SELECT id, title, title_english, cover, year FROM anime ORDER BY popularity DESC LIMIT 8",
        );
    return Response.json({
      anime: rows.map((row) => ({ ...row, title: row.title_english || row.title })),
    });
  } catch (error) {
    return jsonError(error);
  }
}
