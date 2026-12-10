import Link from "next/link";
import { ChevronRight } from "lucide-react";
import MangaCreateForm from "@/components/admin/MangaCreateForm";
import { requireOwner } from "@/lib/auth";
import { listAdminManga } from "@/lib/admin";

export const dynamic = "force-dynamic";

export default async function AdminMangaPage() {
  const owner = await requireOwner();
  const manga = await listAdminManga(owner.id);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <MangaCreateForm />
      <section className="panel p-5">
        <p className="eyebrow">Your manga</p>
        <h2 className="display mt-1 text-2xl">Drafts and releases</h2>
        {manga.length === 0 ? (
          <p className="mt-4 rounded-xl border border-white/[0.07] p-4 text-[0.76rem] leading-relaxed text-[#8b8b9e]">
            No manga yet. Create one, upload a CBZ or ZIP chapter, then publish.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-white/[0.06]">
            {manga.map((item) => (
              <Link key={item.id} href={`/admin/manga/${item.id}`} className="flex items-center gap-3 py-3" data-testid="admin-manga-row">
                {item.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.cover} alt="" className="h-14 w-10 rounded-md object-cover" />
                ) : <span className="h-14 w-10 rounded-md bg-white/5" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.8rem]">{item.title}</span>
                  <span className="mt-0.5 block text-[0.64rem] text-[#71728a]">
                    {Number(item.published) === 1 ? "published" : "draft"} · {Number(item.chapters ?? 0)} chapter(s)
                  </span>
                </span>
                <ChevronRight size={14} className="text-[#61627a]" />
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
