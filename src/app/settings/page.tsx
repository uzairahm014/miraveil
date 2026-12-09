import type { Metadata } from "next";
import { getSessionUser, publicUser } from "@/lib/auth";
import { all } from "@/lib/db";
import SettingsClient from "@/components/settings/SettingsClient";
import { getGrowth } from "@/lib/growth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Settings", description: "Theme your Miraveil home screen and PC, manage your account and your data." };

export default async function SettingsPage() {
  const user = await getSessionUser();
  const [growth, stills, own] = await Promise.all([
    getGrowth(),
    all<{ id: string; title: string; thumb_url: string | null }>(
      "SELECT id, title, thumb_url FROM wallpapers WHERE kind = 'static' AND thumb_url IS NOT NULL ORDER BY featured DESC LIMIT 12",
    ),
    user
      ? all<{ id: string; title: string; kind: string; thumb_url: string | null }>(
          "SELECT id, title, kind, thumb_url FROM wallpapers WHERE origin = 'upload' AND uploaded_by = ? ORDER BY created_at DESC LIMIT 12",
          user.id,
        )
      : Promise.resolve([]),
  ]);
  return (
    <SettingsClient
      user={user ? publicUser(user) : null}
      stills={stills}
      own={own}
      growth={growth}
    />
  );
}
