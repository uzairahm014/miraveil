import type { MetadataRoute } from "next";
import { all } from "@/lib/db";

export const dynamic = "force-dynamic";

const BASE = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://miraveil.vercel.app").replace(/\/+$/, "");

const PUBLIC_PAGES = [
  { path: "", priority: 1, changeFrequency: "daily" as const },
  { path: "/anime", priority: 0.9, changeFrequency: "weekly" as const },
  { path: "/manga", priority: 0.9, changeFrequency: "weekly" as const },
  { path: "/wallpapers", priority: 0.8, changeFrequency: "weekly" as const },
  { path: "/community", priority: 0.7, changeFrequency: "daily" as const },
  { path: "/about", priority: 0.5, changeFrequency: "monthly" as const },
  { path: "/terms", priority: 0.3, changeFrequency: "monthly" as const },
  { path: "/privacy", priority: 0.3, changeFrequency: "monthly" as const },
  { path: "/download", priority: 0.7, changeFrequency: "weekly" as const },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const routes: MetadataRoute.Sitemap = PUBLIC_PAGES.map((page) => ({
    url: `${BASE}${page.path}`,
    lastModified: now,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));

  try {
    const [anime, manga] = await Promise.all([
      all<{ id: number }>("SELECT id FROM anime WHERE published = 1 ORDER BY popularity DESC, id"),
      all<{ id: number }>("SELECT id FROM manga WHERE published = 1 ORDER BY popularity DESC, id"),
    ]);

    for (const item of anime) {
      routes.push({
        url: `${BASE}/anime/${item.id}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.6,
      });
    }
    for (const item of manga) {
      routes.push({
        url: `${BASE}/manga/${item.id}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.5,
      });
    }
    // Watch pages are private. Only title pages go in the sitemap.
  } catch {
    /* The public pages are still valid before the catalogue exists. */
  }

  return routes;
}
