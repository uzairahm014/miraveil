import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["node:sqlite"],
  outputFileTracingIncludes: {
    "/**": ["./data/afterhour.db", "./data/wallpapers-live.csv", "./db/schema.sql"],
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "s4.anilist.co" },
      { protocol: "https", hostname: "img.anili.st" },
      { protocol: "https", hostname: "motionbgs.com" },
      { protocol: "https", hostname: "livelywallpaper.app" },
      { protocol: "https", hostname: "cdn.livelywallpaper.app" },
      { protocol: "https", hostname: "image.pollinations.ai" },
    ],
  },
};

export default nextConfig;
