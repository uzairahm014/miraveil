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
  // Large client-only assets (VRM models, game art, clips, music, wallpapers)
  // and desktop/iOS/test folders are served as static files. Keep them out of
  // the server function traces so Vercel bundles the routes into few functions
  // and stays inside the Hobby 12-function limit.
  outputFileTracingExcludes: {
    "/**": [
      "public/models/**",
      "public/game/**",
      "public/clips/**",
      "public/music/**",
      "public/wallpapers/**",
      "public/brand/**",
      "desktop/**",
      "ios/**",
      "game/**",
      "docs/**",
      "qa-auth/**",
      "qa-companion/**",
      "qa-editor/**",
      "qa-uploads/**",
      "src/animevault/**",
      "data/cache/**",
      "*.zip",
    ],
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
