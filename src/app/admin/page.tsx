import Link from "next/link";
import { BookOpen, Clapperboard, FileVideo, HardDrive, ShieldCheck } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { listAdminManga, listAdminSeries } from "@/lib/admin";
import { activityTotals } from "@/lib/activity";
import { storageStatus } from "@/lib/uploads";
import LiveActivityPanel from "@/components/admin/LiveActivityPanel";

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const owner = await requireOwner();
  const [series, manga, totals, storage] = await Promise.all([
    listAdminSeries(owner.id),
    listAdminManga(owner.id),
    activityTotals(),
    storageStatus(),
  ]);
  const publishedSeries = series.filter((item) => Number(item.published) === 1).length;
  const publishedManga = manga.filter((item) => Number(item.published) === 1).length;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Link href="/admin/series" className="panel p-5 hover:border-white/25" data-testid="admin-series-card">
        <Clapperboard size={18} className="text-[color:var(--t-accent-2)]" />
        <p className="display mt-3 text-3xl">{series.length}</p>
        <p className="text-[0.78rem] text-[#c9c9d8]">Series</p>
        <p className="mt-1 text-[0.68rem] text-[#71728a]">{publishedSeries} published</p>
        <span className="mt-4 inline-flex text-[0.7rem] text-[color:var(--t-accent-2)]">Create or manage series</span>
      </Link>
      <Link href="/admin/manga" className="panel p-5 hover:border-white/25" data-testid="admin-manga-card">
        <BookOpen size={18} className="text-[color:var(--t-accent-2)]" />
        <p className="display mt-3 text-3xl">{manga.length}</p>
        <p className="text-[0.78rem] text-[#c9c9d8]">Manga</p>
        <p className="mt-1 text-[0.68rem] text-[#71728a]">{publishedManga} published</p>
        <span className="mt-4 inline-flex text-[0.7rem] text-[color:var(--t-accent-2)]">Create or manage manga</span>
      </Link>
      <LiveActivityPanel initial={totals} />
      <div className="panel p-5" data-testid="admin-storage-card">
        <p className="eyebrow flex items-center gap-1.5"><HardDrive size={11} /> Upload storage</p>
        <p className="display mt-3 text-3xl">
          {storage.mode === "s3" ? "Cloud bucket" : storage.mode === "ssd" ? "This PC's SSD" : "Database fallback"}
        </p>
        <p className="mt-1 break-all text-[0.68rem] text-[#71728a]">{storage.folder ?? "No folder set"}</p>
        <p className="mt-1 text-[0.68rem] text-[#71728a]">
          {storage.files} stored files, {(storage.bytes / (1024 * 1024 * 1024)).toFixed(2)} GB
        </p>
        <p className="mt-1 text-[0.68rem] text-[#71728a]">
          {storage.online === true
            ? "Node online. New uploads land on this PC."
            : storage.online === false
              ? "Node unreachable. New uploads use the fallback store."
              : "Local folder. The live site needs MEDIA_NODE_URL and a tunnel."}
        </p>
      </div>
      <div className="panel p-5 sm:col-span-2">
        <p className="eyebrow flex items-center gap-1.5"><ShieldCheck size={11} /> Rights first</p>
        <p className="mt-2 text-[0.78rem] leading-relaxed text-[#8b8b9e]">
          Only upload files you have the rights to use. External stream URLs must be yours or licensed to you. Miraveil
          does not scrape or copy streams from another site.
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-[0.68rem] text-[#61627a]">
          <FileVideo size={11} /> Episode uploads: up to 30 GB with SSD/object storage; 200 MB without it.
        </p>
      </div>
    </div>
  );
}
