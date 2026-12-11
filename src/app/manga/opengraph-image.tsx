import { shareContentType, shareImage, shareSize } from "@/lib/share-image";

export const alt = "Miraveil manga catalogue";
export const size = shareSize;
export const contentType = shareContentType;

export default function Image() {
  return shareImage({
    title: "Manga, panel by panel.",
    kicker: "MIRAVEIL · MANGA",
    art: "wallpapers/static/pink-headphones.jpg",
  });
}
