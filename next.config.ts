import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    authInterrupts: true,
  },
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
  outputFileTracingIncludes: {
    "/**": ["./db/schema.pg.sql"],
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
