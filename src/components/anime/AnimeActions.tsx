"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, Check, Heart, Loader2, Star } from "lucide-react";

const STATUSES = [
  { key: "watching", label: "Watching" },
  { key: "plan", label: "Plan to watch" },
  { key: "completed", label: "Completed" },
  { key: "on_hold", label: "On hold" },
  { key: "dropped", label: "Dropped" },
];

export default function AnimeActions({
  animeId,
  signedIn,
  initialStatus,
  initialScore,
  initialFavourite,
}: {
  animeId: number;
  signedIn: boolean;
  initialStatus: string | null;
  initialScore: number | null;
  initialFavourite: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(initialStatus);
  const [score, setScore] = useState<number | null>(initialScore);
  const [favourite, setFavourite] = useState(initialFavourite);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);

  async function save(nextStatus: string | null, nextScore: number | null = score) {
    if (!signedIn) {
      router.push(`/login?next=/anime/${animeId}`);
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/watchlist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ animeId, status: nextStatus ?? status ?? "plan", score: nextScore, remove: nextStatus === null }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setNotice(data.error ?? "Could not save that.");
        return;
      }
      setStatus(nextStatus);
      setNotice(nextStatus ? "Saved to your library." : "Removed from your library.");
      router.refresh();
    } catch {
      setNotice("Network error.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleFavourite() {
    if (!signedIn) {
      router.push(`/login?next=/anime/${animeId}`);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/favourites", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "anime", ref: String(animeId) }),
      });
      const data = (await res.json().catch(() => ({}))) as { saved?: boolean; error?: string };
      if (res.ok) {
        setFavourite(Boolean(data.saved));
        setNotice(data.saved ? "Added to favourites." : "Removed from favourites.");
      } else {
        setNotice(data.error ?? "Could not update favourites.");
      }
    } catch {
      setNotice("Network error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <button className="btn" onClick={() => setMenu((open) => !open)} disabled={busy}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Bookmark size={14} />}
            {status ? STATUSES.find((item) => item.key === status)?.label ?? "In library" : "Add to library"}
          </button>
          {menu && (
            <div className="glass absolute left-0 top-full z-30 mt-2 w-48 rounded-xl p-1.5">
              {STATUSES.map((item) => (
                <button
                  key={item.key}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[0.78rem] hover:bg-white/[0.07]"
                  onClick={() => {
                    setMenu(false);
                    void save(item.key);
                  }}
                >
                  {item.label}
                  {status === item.key && <Check size={13} />}
                </button>
              ))}
              {status && (
                <button
                  className="w-full rounded-lg px-3 py-2 text-left text-[0.75rem] text-[#fca5a5] hover:bg-white/[0.07]"
                  onClick={() => {
                    setMenu(false);
                    void save(null);
                  }}
                >
                  Remove
                </button>
              )}
            </div>
          )}
        </div>

        <button className={`btn ${favourite ? "chip-accent" : ""}`} onClick={toggleFavourite} disabled={busy}>
          <Heart size={14} fill={favourite ? "currentColor" : "none"} /> {favourite ? "Favourite" : "Favourite"}
        </button>

        <label className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-2 text-[0.75rem]">
          <Star size={13} />
          <span className="text-[#8b8b9e]">Your score</span>
          <select
            className="bg-transparent text-[0.75rem] outline-none"
            value={score ?? ""}
            disabled={!signedIn || busy}
            onChange={(event) => {
              const value = event.target.value ? Number(event.target.value) : null;
              setScore(value);
              void save(status ?? "watching", value);
            }}
            aria-label="Your score"
          >
            <option value="">—</option>
            {[100, 90, 80, 70, 60, 50, 40, 30, 20, 10].map((value) => (
              <option key={value} value={value}>{value}%</option>
            ))}
          </select>
        </label>

        <Link href={`/anime/${animeId}/watch`} className="btn btn-primary">
          Watch
        </Link>
      </div>
      {!signedIn && (
        <p className="mt-2 text-[0.68rem] text-[#8b8b9e]">
          <Link href={`/login?next=/anime/${animeId}`} className="text-white underline decoration-white/30 underline-offset-4">Sign in</Link>{" "}
          to keep your list and progress across devices.
        </p>
      )}
      {notice && <p className="mt-2 text-[0.7rem] text-[#c9c9d8]">{notice}</p>}
    </div>
  );
}
