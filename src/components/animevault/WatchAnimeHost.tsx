"use client";

import dynamic from "next/dynamic";

const WatchAnimeEmbedded = dynamic(
  () => import("@/animevault/App.jsx").then((m) => m.WatchAnimeEmbedded),
  {
    ssr: false,
    loading: () => (
      <div className="panel mt-6 p-10 text-center text-sm text-[#8b8b9e]">
        Loading Watch Anime player…
      </div>
    ),
  },
);

const StreamAnimeWatchClient = dynamic(
  () => import("@/animevault/App.jsx").then((m) => m.StreamAnimeWatch),
  {
    ssr: false,
    loading: () => (
      <div className="panel mt-6 p-10 text-center text-sm text-[#b8b9ce]">
        Loading episode player…
      </div>
    ),
  },
);

export default function WatchAnimeHost({ initialSubTab = "Stream" }: { initialSubTab?: string }) {
  return <WatchAnimeEmbedded initialSubTab={initialSubTab} />;
}

export function StreamAnimeWatchHost({
  animeId,
  initialEp = 1,
  backHref = "/anime",
}: {
  animeId: number;
  initialEp?: number;
  backHref?: string;
}) {
  return <StreamAnimeWatchClient animeId={animeId} initialEp={initialEp} backHref={backHref} />;
}
