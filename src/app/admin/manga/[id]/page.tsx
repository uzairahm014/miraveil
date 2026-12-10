import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import MangaDetailClient from "@/components/admin/MangaDetailClient";
import { requireOwner } from "@/lib/auth";
import { getAdminManga } from "@/lib/admin";

export const dynamic = "force-dynamic";

export default async function AdminMangaDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const owner = await requireOwner();
  const { id } = await params;
  const mangaId = Number(id);
  if (!Number.isInteger(mangaId)) notFound();
  const manga = await getAdminManga(owner.id, mangaId);
  if (!manga) notFound();
  return (
    <div>
      <Link href="/admin/manga" className="inline-flex items-center gap-1.5 text-[0.72rem] text-[#a6a6b8] hover:text-white">
        <ArrowLeft size={13} /> All manga
      </Link>
      <div className="mt-4">
        <MangaDetailClient manga={manga} />
      </div>
    </div>
  );
}
