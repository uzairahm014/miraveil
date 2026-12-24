"use client";

import dynamic from "next/dynamic";

const ArenaGame = dynamic(() => import("./ArenaGame"), {
  ssr: false,
  loading: () => (
    <div className="panel mt-6 p-12 text-center text-sm text-[#b8b9ce]" data-testid="arena-loading">
      Loading Neon Arena (Babylon.js)…
    </div>
  ),
});

export default function ArenaClient({ signedIn }: { signedIn: boolean }) {
  return <ArenaGame signedIn={signedIn} />;
}
