import type { MetadataRoute } from "next";
import { all } from "@/lib/db";

export const dynamic = "force-dynamic";

const BASE = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://miraveil.vercel.app").replace(/\/+$/, "");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const routes = [
    "",
    "/anime",
    "/manga",
    "/wallpapers",
    "/wallpapers/live",
    "/clips",
    "/music",
    "/editor",
    "/games",
    "/games/nightfall",
    "/community",
    "/ai",
    "/ai/companion",
    "/studio",
    "/studio/manga",
    "/studio/anime",
  ].map((path) => ({
    url: `${BASE}${path}`,
    lastModified: now,
    changeFrequency: (path === "" ? "daily" : "weekly") as "daily" | "weekly",
    priority: path === "" ? 1 : path === "/anime" ? 0.9 : 0.7,
  }));

  try {
    const [anime, manga] = await Promise.all([
      all<{ id: number }>("SELECT id FROM anime WHERE published = 1 AND origin = 'anilist' ORDER BY popularity DESC LIMIT 140"),
      all<{ id: number }>("SELECT id FROM manga WHERE published = 1 AND origin = 'anilist' ORDER BY popularity DESC LIMIT 96"),
    ]);
    for (const item of anime) {
      routes.push({
        url: `${BASE}/anime/${item.id}`,
        lastModified: now,
        changeFrequency: "weekly" as const,
        priority: 0.6,
      });
    }
    for (const item of manga) {
      routes.push({
        url: `${BASE}/manga/${item.id}`,
        lastModified: now,
        changeFrequency: "weekly" as const,
        priority: 0.5,
      });
    }
  } catch {
    /* The static routes are still valid before the catalogue exists. */
  }

  return routes;
}
