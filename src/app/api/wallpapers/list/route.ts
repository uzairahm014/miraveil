import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { listWallpapers, type WallpaperKindFilter } from "@/lib/wallpapers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const user = await getSessionUser();
  const kindParam = url.searchParams.get("kind");
  const kind: WallpaperKindFilter = kindParam === "live" || kindParam === "static" ? kindParam : "all";

  const result = await listWallpapers({
    q: url.searchParams.get("q") ?? "",
    kind,
    category: url.searchParams.get("category") ?? "",
    anime: url.searchParams.get("anime") ?? "",
    orientation: url.searchParams.get("orientation") ?? "",
    style: url.searchParams.get("style") ?? "",
    sort: url.searchParams.get("sort") ?? "featured",
    page: Number(url.searchParams.get("page") ?? 1) || 1,
    pageSize: Number(url.searchParams.get("pageSize") ?? 30) || 30,
    userId: user?.id ?? null,
  });

  return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
}
