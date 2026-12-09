"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Download, Loader2, TriangleAlert } from "lucide-react";
import type { WallpaperCardData } from "./types";

export default function LivelyExport({ signedIn }: { isPremium?: boolean; signedIn: boolean }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (!signedIn) {
        setError("Sign in first so Miraveil can find your uploads.");
        return;
      }
      const ownRes = await fetch("/api/wallpapers/upload");
      if (!ownRes.ok) {
        setError("Could not read your uploads.");
        return;
      }
      const own = (await ownRes.json()) as { items: WallpaperCardData[] };
      const ids = own.items.filter((item) => item.kind === "live" && item.local).map((item) => item.id);
      if (!ids.length) {
        setError("No exportable live uploads yet. Upload your own MP4 or WebM first. Third-party wallpapers are linked, not rehosted, so they cannot go into a Lively playlist from Miraveil.");
        return;
      }

      const res = await fetch(`/api/wallpapers/lively?ids=${encodeURIComponent(ids.join(","))}`);
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? `The export failed with status ${res.status}.`);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "miraveil-lively-playlist.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setMessage(`Playlist downloaded for ${ids.length} ${ids.length === 1 ? "upload" : "uploads"}. In Lively, add each file or use the playlist JSON where it is supported.`);
    } catch {
      setError("Network error while building the playlist.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-white/[0.07] bg-black/20 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[0.8rem] font-medium">Export a Lively playlist</p>
          <p className="mt-1 max-w-lg text-[0.7rem] leading-relaxed text-[#8b8b9e]">
            Exports a LivelyInfo JSON array for your own live uploads, or Miraveil originals. Third-party files are not included
            because Miraveil does not rehost them.
          </p>
        </div>
        {signedIn ? (
          <button className="btn btn-sm" onClick={run} disabled={busy}>
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
            {busy ? "Building…" : "Export playlist"}
          </button>
        ) : (
          <Link href="/login?next=/wallpapers/live" className="btn btn-sm">
            Sign in
          </Link>
        )}
      </div>

      {message && (
        <p className="mt-3 flex items-start gap-2 text-[0.72rem] leading-relaxed text-emerald-300">
          <CheckCircle2 size={13} className="mt-0.5 shrink-0" /> {message}
        </p>
      )}
      {error && (
        <p className="mt-3 flex items-start gap-2 text-[0.72rem] leading-relaxed text-[#fca5a5]">
          <TriangleAlert size={13} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}
    </div>
  );
}
