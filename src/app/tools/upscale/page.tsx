import type { Metadata } from "next";
import Upscaler from "./Upscaler";

export const metadata: Metadata = {
  title: "4K Upscaler",
  description:
    "Upscale anime art, wallpapers and any image to 4K on your device. Sharpen detail and export PNG, JPG or WebP.",
  alternates: { canonical: "/tools/upscale" },
};

export default function UpscalePage() {
  return <Upscaler />;
}
