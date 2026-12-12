import Link from "next/link";
import { forbidden, redirect } from "next/navigation";
import { ArrowLeft, BarChart3, BookOpen, Clapperboard, Megaphone, ShieldCheck } from "lucide-react";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/admin");
  if (user.role !== "owner") forbidden();

  return (
    <div className="pb-12 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="inline-flex items-center gap-1.5 text-[0.72rem] text-[#a6a6b8] hover:text-white">
          <ArrowLeft size={13} /> Back to Miraveil
        </Link>
        <span className="chip chip-accent"><ShieldCheck size={11} /> Owner only</span>
      </div>
      <header className="mt-7">
        <p className="eyebrow">Owner desk</p>
        <h1 className="display mt-2 text-[clamp(2rem,5vw,3.8rem)]">Content admin</h1>
        <p className="mt-2 max-w-2xl text-[0.8rem] leading-relaxed text-[#8b8b9e]">
          Upload licensed files, build original series and manga, and publish them to the people who follow you.
        </p>
      </header>
      <nav className="mt-5 flex flex-wrap gap-2" aria-label="Admin sections">
        <Link href="/admin" className="btn btn-sm">Overview</Link>
        <Link href="/admin/series" className="btn btn-sm"><Clapperboard size={13} /> Series</Link>
        <Link href="/admin/manga" className="btn btn-sm"><BookOpen size={13} /> Manga</Link>
        <Link href="/admin/growth" className="btn btn-sm"><BarChart3 size={13} /> Growth</Link>
        <Link href="/admin/marketing" className="btn btn-sm"><Megaphone size={13} /> Marketing</Link>
      </nav>
      <div className="mt-6">{children}</div>
    </div>
  );
}
