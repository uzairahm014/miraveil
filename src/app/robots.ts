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
        "/ai",
        "/studio",
        "/downloads",
        "/notifications",
        "/clips",
        "/music",
        "/games",
        "/u/",
        "/invite",
        "/community/feedback",
        "/pricing",
        "/login",
        "/signup",
      ],
    },
    sitemap: `${BASE}/sitemap.xml`,
    host: BASE,
  };
}
