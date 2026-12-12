import type { MetadataRoute } from "next";
import { all } from "@/lib/db";
import { PUBLIC_PAGES } from "@/lib/public-paths";

export const dynamic = "force-dynamic";

const BASE = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://miraveil.vercel.app").replace(/\/+$/, "");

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
