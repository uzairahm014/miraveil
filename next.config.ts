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
    // public/clips, public/music, public/wallpapers and public/brand stay in the
    // trace because the ZIP and share-image routes read those files at runtime.
    "/**": [
      "public/models/**",
      "public/game/**",
      "desktop/**",
      "ios/**",
      "game/**",
      "docs/**",
      "qa-auth/**",
      "qa-companion/**",
      "qa-editor/**",
      "qa-uploads/**",
      "src/animevault/**",
      "node_modules/@electric-sql/pglite/**",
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
  async redirects() {
    return [
      // The nav and several cards link to /downloads; the page lives at /download.
      { source: "/downloads", destination: "/download", permanent: true },
      // Nightfall retired into Miraveil Worlds as Kisetsu Ward. These run before
      // the login guard so old links always land on a real Worlds page.
      { source: "/games", destination: "/worlds", permanent: false },
      { source: "/games/nightfall", destination: "/worlds/kisetsu-ward", permanent: false },
    ];
  },
};

export default nextConfig;
