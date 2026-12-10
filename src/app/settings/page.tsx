import type { Metadata } from "next";
import { getSessionUser, publicUser } from "@/lib/auth";
import { all } from "@/lib/db";
import SettingsClient from "@/components/settings/SettingsClient";
import { getGrowth } from "@/lib/growth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Settings", description: "Theme your Miraveil home screen and PC, manage your account and your data." };

export default async function SettingsPage() {
  const user = await getSessionUser();
  const [growth, stills, live, own] = await Promise.all([
    getGrowth(),
    all<{ id: string; title: string; thumb_url: string | null }>(
      "SELECT id, title, thumb_url FROM wallpapers WHERE kind = 'static' AND thumb_url IS NOT NULL ORDER BY featured DESC LIMIT 12",
    ),
    all<{ id: string; title: string; thumb_url: string | null; video_url: string | null }>(
      "SELECT id, title, thumb_url, video_url FROM wallpapers WHERE kind = 'live' AND video_url IS NOT NULL AND video_url <> '' ORDER BY featured DESC, likes DESC LIMIT 8",
    ),
    user
      ? all<{ id: string; title: string; kind: string; thumb_url: string | null }>(
          "SELECT id, title, kind, thumb_url FROM wallpapers WHERE origin = 'upload' AND uploaded_by = ? ORDER BY created_at DESC LIMIT 12",
          user.id,
        )
      : Promise.resolve([]),
  ]);
  // Imported rows can contain the word "video" instead of a playable URL.
  const playableLive = live.filter((item) => /^(https?:\/\/|\/)/i.test(item.video_url ?? ""));
  const builtInLive = {
    id: "miraveil-drift",
    title: "Miraveil Drift",
    thumb_url: "/wallpapers/static/silver-rooftop.jpg",
    video_url: "/wallpapers/live/miraveil-drift.mp4",
  };
  return (
    <SettingsClient
      user={user ? publicUser(user) : null}
      stills={stills}
      live={[builtInLive, ...playableLive.filter((item) => item.id !== builtInLive.id)]}
      own={own}
      growth={growth}
    />
  );
}
