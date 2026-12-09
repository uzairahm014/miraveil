import { getSessionUser } from "@/lib/auth";
import { getFeedPosts, jsonError, trendingTags } from "@/lib/community";

export const dynamic = "force-dynamic";

const TABS = ["new", "trending", "following", "edits"] as const;
type Tab = (typeof TABS)[number];

export async function GET(request: Request) {
  try {
    const viewer = await getSessionUser();
    const url = new URL(request.url);
    const tabParam = url.searchParams.get("tab") ?? "trending";
    const tab: Tab = TABS.includes(tabParam as Tab) ? (tabParam as Tab) : "trending";
    const offset = Math.max(0, Math.min(4000, Number(url.searchParams.get("offset") ?? 0) || 0));
    const limit = Math.max(1, Math.min(30, Number(url.searchParams.get("limit") ?? 20) || 20));
    const tag = (url.searchParams.get("tag") ?? "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24).toLowerCase();
    let posts = await getFeedPosts(viewer?.id ?? "", tab, tag ? 100 : limit, tag ? 0 : offset);
    let next: number | null = tag ? null : posts.length === limit ? offset + limit : null;
    if (tag) {
      posts = posts.filter((post) => post.body.toLowerCase().includes(`#${tag}`));
      next = null;
    }
    return Response.json({
      posts,
      next,
      tab,
      tags: offset === 0 ? await trendingTags(10) : undefined,
    });
  } catch (error) {
    return jsonError(error);
  }
}
