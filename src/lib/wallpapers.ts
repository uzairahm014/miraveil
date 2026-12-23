import { all, get, type Row } from "./db";

export const PAGE_SIZE = 30;

export type WallpaperKind = "live" | "static";
export type WallpaperKindFilter = WallpaperKind | "all";

export type WallpaperCardData = {
  id: string;
  title: string;
  kind: WallpaperKind;
  category: string;
  anime: string;
  character: string;
  style: string;
  orientation: string;
  tags: string;
  thumb: string | null;
  video: string | null;
  source: string | null;
  external: string | null;
  origin: string;
  assetType: string;
  likes: number;
  liked: boolean;
  local: boolean;
  downloadable: boolean;
  createdAt: string;
};

export type ListOptions = {
  q?: string;
  kind?: WallpaperKindFilter;
  category?: string;
  anime?: string;
  orientation?: string;
  style?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
  userId?: string | null;
};

export type WallpaperList = {
  items: WallpaperCardData[];
  total: number;
  page: number;
  pageSize: number;
};

const ORDERS: Record<string, string> = {
  featured: "w.featured DESC, w.likes DESC, w.created_at DESC, w.id ASC",
  popular: "w.likes DESC, w.created_at DESC, w.id ASC",
  newest: "w.created_at DESC, w.id ASC",
  title: "lower(w.title) ASC, w.id ASC",
};

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function isLocalOrigin(origin: string): boolean {
  return origin === "miraveil-original" || origin === "upload";
}

export function localAsset(row: Row): string | null {
  if (!isLocalOrigin(str(row.origin))) return null;
  const video = str(row.video_url);
  if (video.startsWith("/")) return video;
  const thumb = str(row.thumb_url);
  if (thumb.startsWith("/")) return thumb;
  return null;
}

export function canExportToLively(row: Row): boolean {
  return isLocalOrigin(str(row.origin)) && str(row.kind) === "live" && str(row.video_url).startsWith("/");
}

export function mapCard(row: Row): WallpaperCardData {
  const origin = str(row.origin);
  const rawVideo = str(row.video_url);
  const rawThumb = str(row.thumb_url);
  // Imported catalogue rows sometimes contain the placeholder word "video"
  // instead of a URL. Rendering that makes the browser request /wallpapers/video.
  const validMedia = (value: string) => /^(https?:\/\/|\/)/i.test(value) ? value : null;
  const video = validMedia(rawVideo);
  const thumb = validMedia(rawThumb);
  const isLocal = isLocalOrigin(origin);
  return {
    id: str(row.id),
    title: str(row.title) || "Untitled wallpaper",
    kind: str(row.kind) === "static" ? "static" : "live",
    category: str(row.category),
    anime: str(row.anime),
    character: str(row.character),
    style: str(row.style),
    orientation: str(row.orientation),
    tags: str(row.tags),
    thumb,
    video,
    source: str(row.source_url) || null,
    external: str(row.external_url) || null,
    origin,
    assetType: str(row.asset_type),
    likes: Number(row.likes ?? 0),
    liked: Number(row.liked ?? 0) === 1,
    local: isLocal,
    downloadable: isLocal && Boolean(video?.startsWith("/") || thumb?.startsWith("/")),
    createdAt: str(row.created_at),
  };
}

function likeable(userId: string | null | undefined) {
  if (!userId) return { select: "0 AS liked", params: [] as unknown[] };
  return {
    select:
      "CASE WHEN EXISTS (SELECT 1 FROM wallpaper_likes l WHERE l.wallpaper_id = w.id AND l.user_id = ?) THEN 1 ELSE 0 END AS liked",
    params: [userId] as unknown[],
  };
}

export async function listWallpapers(options: ListOptions = {}): Promise<WallpaperList> {
  const where: string[] = ["w.mature = 0"];
  const params: unknown[] = [];

  const kind = options.kind ?? "all";
  if (kind === "live" || kind === "static") {
    where.push("w.kind = ?");
    params.push(kind);
  }

  const q = (options.q ?? "").trim().replace(/[%_]/g, "");
  if (q) {
    where.push("(w.title LIKE ? OR w.anime LIKE ? OR w.character LIKE ? OR w.category LIKE ? OR w.tags LIKE ?)");
    for (let i = 0; i < 5; i++) params.push(`%${q}%`);
  }
  if (options.category) {
    where.push("w.category = ?");
    params.push(options.category);
  }
  if (options.anime) {
    where.push("w.anime = ?");
    params.push(options.anime);
  }
  if (options.orientation) {
    where.push("w.orientation = ?");
    params.push(options.orientation);
  }
  if (options.style) {
    where.push("w.style = ?");
    params.push(options.style);
  }

  const page = Math.max(1, Math.floor(options.page ?? 1));
  const pageSize = Math.min(60, Math.max(6, Math.floor(options.pageSize ?? PAGE_SIZE)));
  const offset = (page - 1) * pageSize;
  const order = ORDERS[options.sort ?? "featured"] ?? ORDERS.featured;
  const liked = likeable(options.userId);
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const rows = await all<Row>(
    `SELECT w.*, ${liked.select} FROM wallpapers w ${clause} ORDER BY ${order} LIMIT ? OFFSET ?`,
    ...liked.params,
    ...params,
    pageSize,
    offset,
  );

  const total = Number((await get<{ c: number }>(`SELECT COUNT(*) AS c FROM wallpapers w ${clause}`, ...params))?.c ?? 0);

  return { items: rows.map(mapCard), total, page, pageSize };
}

export async function getWallpaper(id: string, userId?: string | null): Promise<WallpaperCardData | null> {
  const liked = likeable(userId);
  const row = await get<Row>(`SELECT w.*, ${liked.select} FROM wallpapers w WHERE w.id = ?`, ...liked.params, id);
  return row ? mapCard(row) : null;
}

export async function kindCounts(): Promise<{ live: number; static: number; total: number }> {
  const rows = await all<{ kind: string; c: number }>(
    "SELECT kind, COUNT(*) AS c FROM wallpapers WHERE mature = 0 GROUP BY kind",
  );
  const live = Number(rows.find((r) => r.kind === "live")?.c ?? 0);
  const fixed = Number(rows.find((r) => r.kind === "static")?.c ?? 0);
  return { live, static: fixed, total: live + fixed };
}

export type Facet = { value: string; count: number };
export type Facets = {
  categories: Facet[];
  anime: Facet[];
  orientations: Facet[];
  styles: Facet[];
};

export async function getFacets(kind: WallpaperKindFilter = "all"): Promise<Facets> {
  const clause = kind === "all" ? "mature = 0" : "mature = 0 AND kind = ?";
  const params = kind === "all" ? [] : [kind];

  const categories = await all<{ value: string; count: number }>(
    `SELECT category AS value, COUNT(*) AS count FROM wallpapers WHERE ${clause} AND category != ''
     GROUP BY category ORDER BY count DESC`,
    ...params,
  );
  const anime = await all<{ value: string; count: number }>(
    `SELECT anime AS value, COUNT(*) AS count FROM wallpapers WHERE ${clause} AND anime != ''
     GROUP BY anime ORDER BY count DESC`,
    ...params,
  );
  const orientations = await all<{ value: string; count: number }>(
    `SELECT orientation AS value, COUNT(*) AS count FROM wallpapers WHERE ${clause} AND orientation != ''
     GROUP BY orientation ORDER BY count DESC`,
    ...params,
  );
  const styles = await all<{ value: string; count: number }>(
    `SELECT style AS value, COUNT(*) AS count FROM wallpapers WHERE ${clause} AND style != ''
     GROUP BY style ORDER BY count DESC`,
    ...params,
  );
  return { categories, anime, orientations, styles };
}

export async function getFeaturedLive(): Promise<WallpaperCardData | null> {
  const row = await get<Row>(
    `SELECT w.*, 0 AS liked FROM wallpapers w
     WHERE w.kind = 'live' AND w.mature = 0 AND w.video_url IS NOT NULL
     ORDER BY w.featured DESC, w.likes DESC, w.created_at DESC LIMIT 1`,
  );
  return row ? mapCard(row) : null;
}

export type CategoryRail = { category: string; count: number; thumb: string | null };

export async function getCategoryRails(limit = 8, excludeIds: string[] = []): Promise<CategoryRail[]> {
  // Rail art must not copy a wallpaper that is already visible on the page
  // (hero or first grid page): pick the top wallpaper that is not shown there.
  const skip = excludeIds.filter((id) => typeof id === "string" && id.length > 0 && id.length < 80).slice(0, 80);
  const skipClause = skip.length ? `AND x.id NOT IN (${skip.map(() => "?").join(",")})` : "";
  return all<{ category: string; count: number; thumb: string | null }>(
    `SELECT w.category AS category, COUNT(*) AS count,
       (SELECT thumb_url FROM wallpapers x WHERE x.category = w.category AND x.thumb_url IS NOT NULL ${skipClause}
        ORDER BY x.featured DESC, x.likes DESC LIMIT 1) AS thumb
     FROM wallpapers w WHERE w.mature = 0 AND w.kind = 'live' AND w.category != ''
     GROUP BY w.category ORDER BY count DESC LIMIT ?`,
    ...skip,
    limit,
  );
}

export async function listLivelyRows(ids: string[]): Promise<Row[]> {
  if (!ids.length) return [];
  const clean = ids.slice(0, 40);
  const marks = clean.map(() => "?").join(",");
  const rows = await all<Row>(`SELECT * FROM wallpapers WHERE id IN (${marks})`, ...clean);
  return rows.filter(canExportToLively);
}

export function isPremium(plan: string | null | undefined): boolean {
  return plan === "premium";
}
