export type WallpaperKind = "live" | "static";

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

export type WallpaperListResponse = {
  items: WallpaperCardData[];
  total: number;
  page: number;
  pageSize: number;
};
