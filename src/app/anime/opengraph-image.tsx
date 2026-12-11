import { shareContentType, shareImage, shareSize } from "@/lib/share-image";

export const alt = "Miraveil anime catalogue";
export const size = shareSize;
export const contentType = shareContentType;

export default function Image() {
  return shareImage({
    title: "Anime, after dark.",
    kicker: "MIRAVEIL · ANIME",
    art: "wallpapers/static/neon-street.jpg",
  });
}
