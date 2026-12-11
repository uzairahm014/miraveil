import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, LockKeyhole } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { listStudioManga } from "@/lib/manga-studio";
import MangaStudio from "./MangaStudio";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Manga Studio",
  description: "Write, draw, upload and publish your own manga on Miraveil.",
};

export default async function MangaStudioPage() {
  const user = await getSessionUser();
  if (!user) {
    return (
      <main className="panel mx-auto my-12 max-w-lg p-8 text-center" data-testid="studio-sign-in">
        <LockKeyhole className="mx-auto h-7 w-7 text-[#fbbf24]" />
        <h1 className="display mt-3 text-2xl">Sign in to open Manga Studio.</h1>
        <p className="mt-2 text-[0.8rem] text-[#8b8b9e]">
          Your series, chapters and pages save to your account.
        </p>
        <Link href="/login?next=/studio/manga" className="btn btn-primary btn-sm mt-4">
          Sign in
        </Link>
      </main>
    );
  }
  const manga = await listStudioManga(user.id);
  return (
    <div className="pb-12 pt-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow flex items-center gap-2">
            <BookOpen size={12} /> Creator Studio
          </p>
          <h1 className="display mt-2 text-[clamp(2.2rem,6vw,4rem)]">
            Manga <span className="serif text-gradient">Studio.</span>
          </h1>
          <p className="mt-2 max-w-2xl text-[0.8rem] leading-relaxed text-[#8b8b9e]">
            Create a series, build chapters page by page, and publish to the public manga list. Only you can edit your
            series. AI help uses the model you connected in AI Studio.
          </p>
        </div>
        <Link href="/studio" className="btn btn-sm">Back to studio</Link>
      </header>
      <MangaStudio initial={manga} handle={user.handle} />
    </div>
  );
}
