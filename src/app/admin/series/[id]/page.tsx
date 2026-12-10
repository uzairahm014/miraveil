import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import SeriesDetailClient from "@/components/admin/SeriesDetailClient";
import { requireOwner } from "@/lib/auth";
import { getAdminSeries } from "@/lib/admin";

export const dynamic = "force-dynamic";

export default async function AdminSeriesDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const owner = await requireOwner();
  const { id } = await params;
  const seriesId = Number(id);
  if (!Number.isInteger(seriesId)) notFound();
  const series = await getAdminSeries(owner.id, seriesId);
  if (!series) notFound();
  return (
    <div>
      <Link href="/admin/series" className="inline-flex items-center gap-1.5 text-[0.72rem] text-[#a6a6b8] hover:text-white">
        <ArrowLeft size={13} /> All series
      </Link>
      <div className="mt-4">
        <SeriesDetailClient series={series} />
      </div>
    </div>
  );
}
