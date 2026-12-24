"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, PhoneCall } from "lucide-react";

/** One-click watch party with a voice call, shown on the anime watch page. */
export default function StartPartyButton({
  animeId,
  episode,
  audio = "sub",
}: {
  animeId: number;
  episode: number;
  audio?: "sub" | "dub";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function start() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/party", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ animeId, episode, audio }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.id) throw new Error(data.error || "Could not start the watch party.");
      router.push(`/party/${data.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start the watch party.");
      setBusy(false);
    }
  }

  return (
    <div className="mb-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3" data-testid="start-party-box">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-[0.74rem]">
          <PhoneCall size={13} className="text-cyan-300" /> Watch together with a voice call
        </span>
        <span className="text-[0.64rem] text-[#77788c]">Watch this episode in sync with friends and talk on the call.</span>
        <button
          type="button"
          className="btn btn-primary btn-sm ml-auto"
          onClick={() => void start()}
          disabled={busy}
          data-testid="start-party"
        >
          {busy ? <Loader2 size={12} className="animate-spin" /> : <PhoneCall size={12} />}
          {busy ? "Finding the stream…" : "Start watch party"}
        </button>
      </div>
      {error ? (
        <p className="mt-2 text-[0.68rem] leading-relaxed text-amber-200" role="alert" data-testid="start-party-error">
          {error}
        </p>
      ) : null}
      <p className="mt-2 text-[0.6rem] leading-relaxed text-[#64657a]">
        Synced playback uses the built-in HD stream of this episode and works on Miraveil original episodes. A page inside a third-party provider frame cannot be controlled from here.
      </p>
    </div>
  );
}
