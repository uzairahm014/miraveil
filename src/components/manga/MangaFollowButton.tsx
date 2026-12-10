"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellRing, Loader2 } from "lucide-react";

export default function MangaFollowButton({
  mangaId,
  signedIn,
  initialFollowing,
}: {
  mangaId: number;
  signedIn: boolean;
  initialFollowing: boolean;
}) {
  const router = useRouter();
  const [following, setFollowing] = useState(initialFollowing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    if (!signedIn) {
      router.push(`/login?next=/manga/${mangaId}`);
      return;
    }
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/favourites", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "manga", ref: String(mangaId) }),
      });
      const data = (await response.json().catch(() => ({}))) as { saved?: boolean; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not update this follow.");
      setFollowing(Boolean(data.saved));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update this follow.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={saving}
        title="Get a notification when a new chapter appears"
        className={`btn ${following ? "btn-ghost" : ""}`}
        data-testid="follow-chapters"
      >
        {saving ? (
          <Loader2 size={14} className="animate-spin" />
        ) : following ? (
          <BellRing size={14} />
        ) : (
          <Bell size={14} />
        )}
        {following ? "Following chapters" : "Follow new chapters"}
      </button>
      {error ? <span className="text-[0.68rem] text-red-300">{error}</span> : null}
    </span>
  );
}
