import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Box, ExternalLink, Upload } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { COMPANION_MODELS } from "@/lib/companion-models";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Companion library",
  description: "Every CC0 VRM character that ships with Miraveil, with a thumbnail, licence and a link into the 3D room.",
};

export default async function CompanionLibraryPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/ai/companion/library");

  return (
    <div className="mx-auto max-w-6xl pb-14">
      <div className="pt-6">
        <Link href="/ai/companion" className="inline-flex items-center gap-1.5 text-[0.72rem] text-[#8b8b9e] hover:text-white">
          <ArrowLeft size={13} /> Back to the room
        </Link>
        <p className="eyebrow mt-4 flex items-center gap-2">
          <Box size={12} /> Companion / Library
        </p>
        <h1 className="display mt-3 text-4xl sm:text-5xl">Every character, one shelf.</h1>
        <p className="mt-3 max-w-2xl text-[0.88rem] leading-relaxed text-[#a6a6b8]">
          {COMPANION_MODELS.length} characters ship with Miraveil. Each one is CC0 and loads in the 3D room with its idle
          animation. Pick a card to open it in the room.
        </p>
      </div>

      <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="companion-library">
        {COMPANION_MODELS.map((model) => (
          <article key={model.id} className="panel overflow-hidden">
            <div className="relative aspect-[4/5] bg-[#080910]">
              {/* Thumbnails are rendered from the real VRM in the room. */}
              <img src={model.thumb} alt={`${model.name} VRM thumbnail`} className="h-full w-full object-cover" loading="lazy" />
              <span className="absolute left-2 top-2 chip bg-black/60 text-[0.58rem]">{model.licence}</span>
            </div>
            <div className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-[0.92rem] font-medium">{model.name}</h2>
                  <p className="mt-0.5 text-[0.66rem] text-[#8b8b9e]">{model.credit} · {model.sizeMb.toFixed(1)} MB</p>
                </div>
                <span className="chip text-[0.56rem]">VRM</span>
              </div>
              <p className="mt-2 text-[0.72rem] leading-relaxed text-[#a6a6b8]">{model.note}</p>
              <Link href={`/ai/companion?model=${encodeURIComponent(model.id)}`} className="btn btn-sm mt-3 w-full justify-center">
                <ExternalLink size={12} /> Open in the room
              </Link>
            </div>
          </article>
        ))}
      </div>

      <div className="panel mt-4 flex flex-wrap items-center justify-between gap-3 p-4 text-[0.74rem] text-[#8b8b9e]">
        <span>Want your own? Import a .vrm from your computer. The file stays in this browser.</span>
        <Link href="/ai/companion" className="btn btn-sm">
          <Upload size={12} /> Import a VRM
        </Link>
      </div>
    </div>
  );
}
