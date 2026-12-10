"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BookPlus, ImagePlus, Loader2 } from "lucide-react";
import { adminJson, uploadAdminFile } from "@/lib/admin-client";

export default function MangaCreateForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [genre, setGenre] = useState("");
  const [cover, setCover] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setNotice("");
    if (!cover) {
      setNotice("Choose a cover image.");
      return;
    }
    setBusy(true);
    try {
      const uploaded = await uploadAdminFile(cover);
      const data = await adminJson<{ id: number }>("/api/admin/manga", {
        title,
        description,
        genre,
        cover: uploaded.url,
      });
      router.push(`/admin/manga/${data.id}`);
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The manga could not be created.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="panel p-5" data-testid="admin-manga-form">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="eyebrow">New manga</p>
          <h2 className="display mt-1 text-2xl">Open a book</h2>
        </div>
        <BookPlus size={18} className="text-[color:var(--t-accent-2)]" />
      </div>
      <div className="mt-4 grid gap-3">
        <label className="text-[0.72rem] text-[#b9b9c9]">
          Title
          <input className="input mt-1 w-full" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Paper Moons" required data-testid="manga-title" />
        </label>
        <label className="text-[0.72rem] text-[#b9b9c9]">
          Cover image
          <span className="mt-1 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-white/15 px-3 py-3 text-[0.72rem] text-[#8b8b9e] hover:border-white/30">
            <ImagePlus size={15} /> {cover ? cover.name : "Choose JPG, PNG, WebP or GIF"}
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={(event) => setCover(event.target.files?.[0] ?? null)} data-testid="manga-cover" />
          </span>
        </label>
        <label className="text-[0.72rem] text-[#b9b9c9]">
          Genre
          <input className="input mt-1 w-full" value={genre} onChange={(event) => setGenre(event.target.value)} placeholder="Romance, mystery" required data-testid="manga-genre" />
        </label>
        <label className="text-[0.72rem] text-[#b9b9c9]">
          Description
          <textarea className="input mt-1 min-h-24 w-full resize-y" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What is this story about?" data-testid="manga-description" />
        </label>
      </div>
      {notice && <p className="mt-3 rounded-xl border border-rose-300/25 bg-rose-300/10 px-3 py-2 text-[0.72rem] text-rose-100" role="status">{notice}</p>}
      <button className="btn btn-primary mt-4 w-full" disabled={busy} type="submit">
        {busy ? <Loader2 size={14} className="animate-spin" /> : <BookPlus size={14} />} Create draft manga
      </button>
    </form>
  );
}
