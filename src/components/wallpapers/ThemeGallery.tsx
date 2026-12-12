"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Loader2, Sparkles } from "lucide-react";
import { SCENE_THEMES, type SceneId } from "@/lib/scene-themes";
import { useTheme } from "@/components/Providers";
import ThemeCanvas from "@/components/themes/ThemeCanvas";

export default function ThemeGallery({ signedIn }: { signedIn: boolean }) {
  const { theme, setTheme } = useTheme();
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function apply(id: SceneId, target: "profile" | "room") {
    if (!signedIn) return;
    setBusy(`${target}:${id}`);
    setError(null);
    try {
      const res = await fetch("/api/scene", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ [target]: id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Could not save the theme.");
      setTheme({ ...theme, scene: data.theme.scene ?? null, roomScene: data.theme.roomScene ?? null });
      setDone(`${target}:${id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the theme.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section id="themes" className="mt-10" data-testid="theme-gallery">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow flex items-center gap-2">
            <Sparkles size={12} /> Theme
          </p>
          <h2 className="display mt-2 text-[clamp(1.5rem,3.4vw,2.4rem)]">Six animated backgrounds.</h2>
          <p className="mt-2 max-w-2xl text-[0.82rem] leading-relaxed text-[#a6a6b8]">
            Each theme runs on a canvas in this page. They stop when the tab is hidden and use no image or video files.
          </p>
        </div>
        {!signedIn && (
          <Link href="/login?next=/wallpapers%23themes" className="btn btn-primary btn-sm">
            Sign in to set one
          </Link>
        )}
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SCENE_THEMES.map((item) => (
          <article key={item.id} className="panel overflow-hidden" data-testid={`theme-${item.id}`}>
            <div className="relative aspect-video bg-black">
              <ThemeCanvas variant={item.id} className="absolute inset-0" />
            </div>
            <div className="p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[0.86rem] font-medium">{item.name}</h3>
                <span className="h-2 w-2 rounded-full" style={{ background: item.accent }} />
              </div>
              <p className="mt-1 text-[0.72rem] leading-relaxed text-[#8b8b9e]">{item.blurb}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!signedIn || busy !== null}
                  onClick={() => void apply(item.id, "profile")}
                  data-testid={`set-profile-${item.id}`}
                >
                  {busy === `profile:${item.id}` ? <Loader2 size={12} className="animate-spin" /> : done === `profile:${item.id}` ? <Check size={12} /> : null}
                  Set as profile
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!signedIn || busy !== null}
                  onClick={() => void apply(item.id, "room")}
                  data-testid={`set-room-${item.id}`}
                >
                  {busy === `room:${item.id}` ? <Loader2 size={12} className="animate-spin" /> : done === `room:${item.id}` ? <Check size={12} /> : null}
                  Set as room
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {done && <p className="mt-3 text-[0.72rem] text-emerald-300">Saved. Your background updates now.</p>}
      {error && <p className="mt-3 text-[0.72rem] text-rose-300">{error}</p>}
    </section>
  );
}
