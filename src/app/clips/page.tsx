import type { Metadata } from "next";
import fs from "node:fs";
import path from "node:path";
import ClipsGallery, { type Clip } from "./ClipsGallery";
import { getSessionUser } from "@/lib/auth";
import { all } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Clips & overlays",
  description: "Original transitions, overlays, light leaks, grain, glitch and loops for anime edits, made for the Miraveil editor.",
};

function normalise(raw: unknown): Clip[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { clips?: unknown }).clips)
      ? ((raw as { clips: unknown[] }).clips)
      : [];
  const clips: Clip[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    const src = [item.src, item.file, item.url, item.video].find((value) => typeof value === "string") as string | undefined;
    const title = typeof item.title === "string" ? item.title : src ? path.basename(src).replace(/\.[^.]+$/, "") : "";
    if (!src || !title) continue;
    const normalisedSrc = /^(https?:)?\//.test(src) ? src : `/clips/${src.replace(/^clips\//, "")}`;
    const posterRaw = [item.poster, item.thumb, item.thumbnail].find((value) => typeof value === "string") as string | undefined;
    const poster = posterRaw ? (/^(https?:)?\//.test(posterRaw) ? posterRaw : `/clips/${posterRaw.replace(/^clips\//, "")}`) : null;
    const tags = Array.isArray(item.tags) ? item.tags.filter((tag): tag is string => typeof tag === "string") : [];
    clips.push({
      id: String(item.id ?? normalisedSrc),
      title,
      description: typeof item.description === "string" ? item.description : "",
      category: typeof item.category === "string" && item.category ? item.category : "Overlay",
      tags,
      src: normalisedSrc,
      poster,
      width: Number.isFinite(Number(item.width)) ? Number(item.width) : null,
      height: Number.isFinite(Number(item.height)) ? Number(item.height) : null,
      fps: Number.isFinite(Number(item.fps)) ? Number(item.fps) : null,
      duration: Number.isFinite(Number(item.duration)) ? Number(item.duration) : null,
      license: typeof item.license === "string" ? item.license : "Original asset generated for Miraveil",
    });
  }
  return clips;
}

function readManifest(): { clips: Clip[]; source: string | null } {
  const file = path.join(process.cwd(), "src", "data", "clips.json");
  if (!fs.existsSync(file)) return { clips: [], source: null };
  try {
    return { clips: normalise(JSON.parse(fs.readFileSync(file, "utf8"))), source: "src/data/clips.json" };
  } catch {
    return { clips: [], source: null };
  }
}

export default async function ClipsPage() {
  const { clips } = readManifest();
  const categories = [...new Set(clips.map((clip) => clip.category))].sort();
  const user = await getSessionUser();
  const savedRows = user
    ? await all<{ ref: string }>("SELECT ref FROM library_items WHERE user_id = ? AND kind = 'clip'", user.id)
    : [];
  const savedIds = savedRows.map((row) => row.ref);

  return (
    <div className="pt-4">
      <section className="relative mb-7 overflow-hidden rounded-[26px] border border-white/10 px-5 py-10 sm:px-9 sm:py-14">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(700px 300px at 15% 0%, rgba(139,92,246,.4), transparent 65%), radial-gradient(600px 320px at 90% 30%, rgba(34,211,238,.22), transparent 65%), linear-gradient(120deg, #0c0b16, #08090f)",
          }}
        />
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "linear-gradient(to right, rgba(255,255,255,.08) 1px, transparent 1px)", backgroundSize: "64px 64px" }} />
        <div className="relative">
          <p className="eyebrow">The clip library</p>
          <h1 className="display mt-3 max-w-3xl text-[clamp(2.1rem,5.2vw,4rem)]">
            Material for the <span className="serif text-gradient">cut</span>.
          </h1>
          <p className="mt-3 max-w-2xl text-[0.88rem] leading-relaxed text-[#b9b9c9]">
            Original transitions, light leaks, grain, glitch and loops. Made for the Miraveil editor and free of
            third-party anime footage. Download the MP4 and drop it on a track.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <span className="chip">{clips.length} assets</span>
            <span className="chip">{categories.length} categories</span>
            <span className="chip">MP4 · H.264</span>
            <span className="chip-accent chip">Original</span>
          </div>
        </div>
      </section>

      {clips.length === 0 ? (
        <section className="panel flex flex-col items-center gap-4 px-6 py-16 text-center">
          <div className="grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-white/[0.04]">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M4 6h16M4 12h16M4 18h10" stroke="#8b8b9e" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>
          <h2 className="display text-2xl">The clip pipeline has not run yet.</h2>
          <p className="max-w-lg text-[0.84rem] leading-relaxed text-[#8b8b9e]">
            Miraveil renders original overlay loops into <span className="text-[#c9c9d8]">public/clips</span> and writes the
            manifest at <span className="text-[#c9c9d8]">src/data/clips.json</span>. This page reads that real manifest
            and does not invent items. Generate the assets, reload, and every clip appears here with its true
            resolution and frame rate.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <a href="/editor" className="btn btn-primary">
              Open the editor
            </a>
            <a href="/studio" className="btn btn-ghost">
              Creator Studio
            </a>
          </div>
          <p className="text-[0.67rem] text-[#61627a]">No copyrighted anime clips are hosted or redistributed.</p>
        </section>
      ) : (
        <ClipsGallery clips={clips} categories={categories} signedIn={Boolean(user)} initialSaved={savedIds} />
      )}

      <footer className="mt-10 border-t border-white/[0.07] pt-5 text-[0.7rem] leading-relaxed text-[#61627a]">
        Every asset in this library is generated for Miraveil or uploaded by a creator who holds the rights. Anime
        footage is not hosted here. For source material, use official providers.
      </footer>
    </div>
  );
}
