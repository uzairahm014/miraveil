import { shareContentType, shareImage, shareSize } from "@/lib/share-image";

export const alt = "Miraveil — your world after dark";
export const size = shareSize;
export const contentType = shareContentType;

export default function Image() {
  return shareImage({
    title: "Your world after dark.",
    kicker: "MIRAVEIL",
    art: "brand/hero-night-city.jpg",
  });
}
