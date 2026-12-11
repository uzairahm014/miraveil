import type { MetadataRoute } from "next";
import { all } from "@/lib/db";

export const dynamic = "force-dynamic";

const BASE = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://miraveil.vercel.app").replace(/\/+$/, "");

const PUBLIC_PAGES = [
  { path: "", priority: 1, changeFrequency: "daily" as const },
  { path: "/anime", priority: 0.9, changeFrequency: "weekly" as const },
  { path: "/manga", priority: 0.9, changeFrequency: "weekly" as const },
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
    const [anime, manga, episodes] = await Promise.all([
      all<{ id: number }>("SELECT id FROM anime WHERE published = 1 ORDER BY popularity DESC, id"),
      all<{ id: number }>("SELECT id FROM manga WHERE published = 1 ORDER BY popularity DESC, id"),
      all<{ anime_id: number; number: number }>(
        `SELECT e.anime_id, e.number
         FROM series_episodes e JOIN anime a ON a.id = e.anime_id
         WHERE e.published = 1 AND a.published = 1
         ORDER BY e.anime_id, e.number`,
      ),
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
    for (const episode of episodes) {
      routes.push({
        url: `${BASE}/anime/${episode.anime_id}/watch?ep=${episode.number}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.4,
      });
    }
  } catch {
    /* The public pages are still valid before the catalogue exists. */
  }

  return routes;
}
