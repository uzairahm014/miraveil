import type { Metadata } from "next";
import Link from "next/link";
import { Download, ExternalLink, ShieldCheck, Film, Music2, Image as ImageIcon, Sparkles, Upload } from "lucide-react";
import { all } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import DownloadManager, { type DownloadItem } from "@/components/downloads/DownloadManager";
import clips from "@/data/clips.json";
import tracks from "@/data/music.json";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Downloads", description: "Batch download original and user-owned media." };

export default async function DownloadsPage() {
  const user = await getSessionUser();
  const items: DownloadItem[] = [];

  const originals = await all<{ id: string; title: string; kind: string; thumb_url: string | null; video_url: string | null }>(
    "SELECT id, title, kind, thumb_url, video_url FROM wallpapers WHERE origin = 'miraveil-original' ORDER BY featured DESC",
  );
  for (const item of originals) {
    items.push({
      id: `wallpaper:${item.id}`,
      group: "Miraveil original wallpapers",
      title: item.title,
      detail: item.kind === "live" ? "Live wallpaper · MP4" : "Still · JPEG",
      href: "/wallpapers?kind=static",
      icon: "image",
    });
  }

  if (user) {
    const uploads = await all<{ id: string; title: string; kind: string }>(
      "SELECT id, title, kind FROM wallpapers WHERE origin = 'upload' AND uploaded_by = ? ORDER BY created_at DESC",
      user.id,
    );
    for (const item of uploads) {
      items.push({
        id: `upload:${item.id}`,
        group: "Your wallpaper uploads",
        title: item.title,
        detail: item.kind === "live" ? "Live upload" : "Still upload",
        href: "/wallpapers",
        icon: "upload",
      });
    }

    const generated = await all<{ id: string; prompt: string; url: string | null }>(
      "SELECT id, prompt, url FROM image_jobs WHERE user_id = ? AND status = 'complete' AND url LIKE '/generated/%' ORDER BY created_at DESC LIMIT 40",
      user.id,
    );
    for (const item of generated) {
      items.push({
        id: `generated:${item.id}`,
        group: "Your AI images",
        title: item.prompt.slice(0, 60),
        detail: "PNG generated in AI Studio",
        href: "/ai?tab=image",
        icon: "sparkles",
      });
    }
  }

  for (const clip of clips) {
    items.push({
      id: `clip:${clip.id}`,
      group: "Miraveil original clips",
      title: clip.title,
      detail: `${clip.category} · ${clip.width}×${clip.height} · ${clip.duration}s`,
      href: "/clips",
      icon: "film",
    });
  }

  for (const track of tracks) {
    items.push({
      id: `music:${track.id}`,
      group: "Miraveil original music",
      title: track.title,
      detail: `MP3 · ${Math.floor(track.duration / 60)}:${String(track.duration % 60).padStart(2, "0")} · ${track.bpm} BPM`,
      href: "/music",
      icon: "music",
    });
  }

  const providerRows = await all<{ id: number; title: string; title_english: string | null; streaming: string }>(
    "SELECT id, title, title_english, streaming FROM anime WHERE published = 1 AND streaming LIKE '%http%' ORDER BY popularity DESC LIMIT 5",
  );

  return (
    <div className="pb-10">
      <header className="pt-6 sm:pt-9">
        <p className="eyebrow flex items-center gap-2"><Download size={12} /> Downloads</p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <h1 className="display text-[clamp(2.3rem,6vw,4.4rem)]">
            Take what is
            <span className="serif text-gradient"> yours.</span>
          </h1>
          <p className="max-w-md text-[0.78rem] leading-relaxed text-[#8b8b9e]">
            Queue Miraveil originals, whole groups, or your own uploads. Pause, resume, cancel, and keep finished files
            for offline playback. Third-party media stays on its creator&apos;s server. Anime episodes, seasons and films
            download only in the licensed provider&apos;s app.
          </p>
        </div>
      </header>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="panel flex items-start gap-3 p-4">
          <ShieldCheck size={16} className="mt-0.5 text-[#34d399]" />
          <div>
            <p className="text-[0.78rem] font-medium">Permitted files only</p>
            <p className="mt-1 text-[0.68rem] leading-relaxed text-[#8b8b9e]">Miraveil originals, your uploads and your generated images.</p>
          </div>
        </div>
        <div className="panel flex items-start gap-3 p-4">
          <ImageIcon size={16} className="mt-0.5 text-[color:var(--t-accent-2)]" />
          <div>
            <p className="text-[0.78rem] font-medium">Real queue</p>
            <p className="mt-1 text-[0.68rem] leading-relaxed text-[#8b8b9e]">Progress is bytes received. Pause keeps those bytes; cancel stops and leaves no finished file.</p>
          </div>
        </div>
        <div className="panel flex items-start gap-3 p-4">
          <Film size={16} className="mt-0.5 text-[#f9a8d4]" />
          <div>
            <p className="text-[0.78rem] font-medium">Owned and permitted only</p>
            <p className="mt-1 text-[0.68rem] leading-relaxed text-[#8b8b9e]">No anime or third-party file is proxied. Episode, season and film queues say provider-only instead of pretending.</p>
          </div>
        </div>
      </div>

      <div className="mt-6">
        <DownloadManager items={items} signedIn={Boolean(user)} />
      </div>

      <section className="mt-10 panel p-5" data-testid="app-downloads">
        <p className="eyebrow flex items-center gap-2"><Download size={12} /> Miraveil apps</p>
        <h2 className="display mt-2 text-2xl">Take the night with you.</h2>
        <p className="mt-1.5 max-w-2xl text-[0.74rem] leading-relaxed text-[#8b8b9e]">
          Real installers from the public release. The Windows and macOS builds are unsigned; the iOS build is unsigned and
          needs an Apple certificate and provisioning profile to install. The checksum file covers every asset.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {[
            ["Windows setup", "Miraveil-0.2.0-setup.exe", "102 MB"],
            ["Windows portable", "Miraveil-0.2.0-portable.exe", "94 MB"],
            ["macOS arm64 DMG", "Miraveil-0.2.0-arm64.dmg", "111 MB"],
            ["iOS unsigned IPA", "Miraveil-0.2.0-unsigned.ipa", "177 KB"],
          ].map(([label, asset, size]) => (
            <a
              key={asset}
              href={`https://github.com/uzairahm014/miraveil/releases/download/v0.2.0/${asset}`}
              className="flex items-center justify-between rounded-xl border border-white/[0.07] px-3 py-2.5 text-[0.76rem] hover:border-white/20"
              data-testid="app-download"
            >
              <span>{label}</span>
              <span className="flex items-center gap-2 text-[0.64rem] text-[#61627a]">{size} <ExternalLink size={11} /></span>
            </a>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            href="https://github.com/uzairahm014/miraveil/releases/download/v0.2.0/SHA256SUMS.txt"
            className="chip"
            data-testid="app-checksums"
          >
            <ShieldCheck size={11} /> SHA-256 checksums
          </a>
          <a href="https://github.com/uzairahm014/miraveil/releases/tag/v0.2.0" className="chip">
            Release notes <ExternalLink size={11} />
          </a>
        </div>
      </section>

      <section className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="panel p-5">
          <p className="eyebrow flex items-center gap-2"><Film size={12} /> Anime and film downloads</p>
          <p className="mt-2 text-[0.78rem] leading-relaxed text-[#8b8b9e]">
            Miraveil does not distribute anime episodes or films. Providers such as Crunchyroll offer offline downloads in
            their own applications where the licence permits. Use the official link for each title.
          </p>
          <div className="mt-3 space-y-1.5">
            {providerRows.map((row) => {
              let site = "Official provider";
              let url = "";
              try {
                const episodes = JSON.parse(row.streaming) as { url: string; site: string }[];
                if (episodes[0]) {
                  site = episodes[0].site || site;
                  url = episodes[0].url;
                }
              } catch {
                /* ignore malformed cache */
              }
              return (
                <Link key={row.id} href={`/anime/${row.id}`} className="flex items-center justify-between rounded-lg border border-white/[0.07] px-3 py-2 text-[0.75rem] hover:border-white/20">
                  <span className="truncate">{row.title_english || row.title}</span>
                  <span className="ml-3 flex shrink-0 items-center gap-1 text-[0.65rem] text-[#8b8b9e]">
                    {site} <ExternalLink size={10} />
                  </span>
                  {url ? null : null}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="panel p-5">
          <p className="eyebrow flex items-center gap-2"><Music2 size={12} /> What is in the archive</p>
          <ul className="mt-2 space-y-2 text-[0.76rem] text-[#a6a6b8]">
            <li>· {originals.length} original still and live wallpapers</li>
            <li>· {clips.length} original transition and overlay clips</li>
            <li>· {tracks.length} original music tracks</li>
            <li>· {user ? "Your own uploads and generated images" : "Sign in for your own uploads and generated images"}</li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/wallpapers?kind=static" className="btn btn-sm"><ImageIcon size={12} /> Wallpapers</Link>
            <Link href="/clips" className="btn btn-sm"><Film size={12} /> Clips</Link>
            <Link href="/music" className="btn btn-sm"><Music2 size={12} /> Music</Link>
            <Link href="/ai" className="btn btn-sm"><Sparkles size={12} /> AI images</Link>
          </div>
          {!user && (
            <p className="mt-3 text-[0.68rem] text-[#8b8b9e]">
              <Link href="/login?next=/downloads" className="text-white underline">Sign in</Link> to include your files. Guest uploads are not stored.
            </p>
          )}
          <p className="mt-3 flex items-center gap-1.5 text-[0.62rem] text-[#61627a]"><Upload size={11} /> Files are read from this server only.</p>
        </div>
      </section>
    </div>
  );
}
