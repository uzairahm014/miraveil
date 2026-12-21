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

export default function WatchAnimeHost({ initialSubTab = "Stream" }: { initialSubTab?: string }) {
  return <WatchAnimeEmbedded initialSubTab={initialSubTab} />;
}
