"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Check, Copy, LoaderCircle, Users, X } from "lucide-react";

type PartyState = { host: boolean; members: number };

export default function WatchTogether({
  episodeId,
  partyId,
  hasSource,
  animeId = null,
  episodeNumber = null,
}: {
  episodeId: string | null;
  partyId: string | null;
  hasSource: boolean;
  animeId?: number | null;
  episodeNumber?: number | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [party, setParty] = useState<PartyState | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!partyId) {
      setParty(null);
      setError("");
      return;
    }
    let live = true;
    async function loadParty() {
      if (!episodeId) return;
      try {
        const join = await fetch(`/api/watch-together/${partyId}/join`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ episodeId }),
        });
        const joined = await join.json().catch(() => ({}));
        if (!join.ok) throw new Error(joined.error || "Could not join this watch party.");
        const response = await fetch(`/api/watch-together/${partyId}`, { cache: "no-store" });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Could not load this watch party.");
        if (live) {
          setParty({ host: Boolean(data.host), members: Number(data.members) || 1 });
          setError("");
        }
      } catch (err) {
        if (live) setError(err instanceof Error ? err.message : "Could not load this watch party.");
      }
    }
    void loadParty();
    const timer = window.setInterval(() => void loadParty(), 5000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [episodeId, partyId]);

  function routeWithParty(id: string | null) {
    const query = new URLSearchParams(window.location.search);
    if (id) {
      query.set("party", id);
      if (episodeId) query.set("watchEpisode", episodeId);
    } else {
      query.delete("party");
      query.delete("watchEpisode");
    }
    const suffix = query.toString();
    router.replace(suffix ? `${pathname}?${suffix}` : pathname);
  }

  async function createParty() {
    if (!episodeId || !hasSource || busy) return;
    setBusy(true);
    setError("");
    try {
      // Miraveil originals open the same Watch Party room as catalogue anime:
      // synced playback plus a browser voice call.
      if (animeId && episodeNumber) {
        const response = await fetch("/api/party", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ animeId, episode: episodeNumber, audio: "sub" }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.id) throw new Error(data.error || "Could not start a watch party.");
        router.push(`/party/${data.id}`);
        return;
      }
      const response = await fetch("/api/watch-together", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ episodeId }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not start a watch party.");
      routeWithParty(data.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start a watch party.");
    } finally {
      setBusy(false);
    }
  }

  async function copyInvite() {
    if (!partyId) return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Clipboard access is blocked. Copy the address bar link to invite people.");
    }
  }

  async function endParty() {
    if (!partyId || busy) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/watch-together/${partyId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ active: false }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not end the watch party.");
      routeWithParty(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not end the watch party.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel mt-3 flex flex-wrap items-center gap-2 p-3" data-testid="watch-together">
      <Users size={14} className="text-[color:var(--t-accent-2)]" />
      {partyId ? (
        <>
          <span className="text-[0.72rem]">Watch party · {party?.members ?? 1}/16 signed in</span>
          <span className="text-[0.62rem] text-[#71728a]">{party?.host ? "You control synced playback." : "Host controls synced playback."}</span>
          <button className="btn btn-sm ml-auto" onClick={() => void copyInvite()}>
            {copied ? <Check size={12} /> : <Copy size={12} />}{copied ? "Copied" : "Copy invite"}
          </button>
          {party?.host && (
            <button className="btn btn-sm" onClick={() => void endParty()} disabled={busy}>
              <X size={12} /> End party
            </button>
          )}
        </>
      ) : (
        <>
          <span className="text-[0.72rem]">{hasSource ? "Watch this owner supplied episode together with synced playback and a voice call." : "This episode has no playable source yet."}</span>
          <button className="btn btn-sm ml-auto" onClick={() => void createParty()} disabled={!episodeId || !hasSource || busy}>
            {busy ? <LoaderCircle size={12} className="animate-spin" /> : <Users size={12} />}
            Start watch party
          </button>
        </>
      )}
      {error && <p className="w-full text-[0.68rem] text-rose-200" role="alert">{error}</p>}
      {!partyId && <p className="w-full text-[0.62rem] leading-relaxed text-[#71728a]">Invited viewers must sign in. Sync is available for published owner supplied episodes; third party provider pages cannot be controlled here.</p>}
    </div>
  );
}
