export type Anime = {
  id: number;
  title: string;
  title_english: string | null;
  title_native: string | null;
  description: string | null;
  cover: string | null;
  banner: string | null;
  colour: string | null;
  genres: string[];
  score: number | null;
  popularity: number | null;
  season: string | null;
  year: number | null;
  status: string | null;
  format: string | null;
  episodes: number | null;
  duration: number | null;
  studio: string | null;
  site_url: string | null;
  streaming: StreamingEpisode[];
  origin?: "anilist" | "admin";
  published?: boolean;
};

export type StreamingEpisode = {
  title: string;
  thumbnail: string | null;
  url: string;
  site: string;
};

export type Manga = {
  id: number;
  title: string;
  title_english: string | null;
  description: string | null;
  cover: string | null;
  banner: string | null;
  colour: string | null;
  genres: string[];
  score: number | null;
  popularity: number | null;
  chapters: number | null;
  volumes: number | null;
  status: string | null;
  format: string | null;
  year: number | null;
  site_url: string | null;
};

export type Wallpaper = {
  id: string;
  title: string;
  kind: "live" | "static";
  category: string | null;
  style: string | null;
  orientation: string | null;
  anime: string | null;
  character: string | null;
  colours: string | null;
  effect: string | null;
  tags: string | null;
  thumb_url: string | null;
  video_url: string | null;
  source_url: string | null;
  external_url: string | null;
  asset_type: string | null;
  mature: number;
  featured: number;
  verified_media: number;
  downloads: number;
  likes: number;
  origin: string | null;
  created_at: string;
  uploaded_by: string | null;
};

export type PublicUser = {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  bio: string;
  plan: string;
  points: number;
  role: string;
  createdAt: string;
};

export type Post = {
  id: string;
  body: string;
  title: string | null;
  kind: string;
  media_url: string | null;
  thumb_url: string | null;
  anime_id: number | null;
  created_at: string;
  likes: number;
  comments: number;
  liked: boolean;
  author: {
    handle: string;
    displayName: string;
    avatarUrl: string | null;
    plan: string;
  };
};
