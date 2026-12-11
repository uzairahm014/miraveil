import type { MetadataRoute } from "next";

const BASE = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://miraveil.vercel.app").replace(/\/+$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/admin",
        "/settings",
        "/library",
        "/messages",
        "/profile",
        "/editor",
        "/community",
        "/ai",
        "/studio",
        "/downloads",
        "/notifications",
        "/wallpapers",
        "/clips",
        "/music",
        "/games",
        "/u/",
        "/pricing",
        "/login",
        "/signup",
      ],
    },
    sitemap: `${BASE}/sitemap.xml`,
    host: BASE,
  };
}
