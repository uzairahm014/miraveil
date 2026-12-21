"use client";

import dynamic from "next/dynamic";

const MangaTabEmbedded = dynamic(
  () => import("@/animevault/App.jsx").then((m) => m.MangaTabEmbedded),
  {
    ssr: false,
    loading: () => (
      <div className="panel mt-6 p-10 text-center text-sm text-[#8b8b9e]">
        Loading Manga reader…
      </div>
    ),
  },
);

export default function MangaReaderHost({ initialQuery = "" }: { initialQuery?: string }) {
  return <MangaTabEmbedded initialQuery={initialQuery} />;
}
