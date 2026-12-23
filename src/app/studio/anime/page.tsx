import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import AnimeStudio from "./AnimeStudio";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Create an Anime",
  description:
    "Type an idea and build your own anime episode with painted scenes, an editable storyboard, vertical shorts or widescreen video, subtitles and a downloadable MP4 with music.",
};

export default async function CreateAnimePage() {
  const user = await getSessionUser();
  return <AnimeStudio signedIn={Boolean(user)} />;
}
