import { get } from "@/lib/db";
import { shareContentType, shareImage, shareSize } from "@/lib/share-image";

export const alt = "Miraveil anime";
export const size = shareSize;
export const contentType = shareContentType;

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await get<{ title: string; title_english: string | null }>(
    "SELECT title, title_english FROM anime WHERE id = ?",
    Number(id),
  );
  return shareImage({
    title: String(row?.title_english || row?.title || "Anime on Miraveil"),
    kicker: "MIRAVEIL · ANIME",
    art: "wallpapers/static/silver-rooftop.jpg",
  });
}
