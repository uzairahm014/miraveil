"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BookOpen, CheckCircle2, ExternalLink, FileArchive, Loader2, Plus } from "lucide-react";
import { adminJson, uploadAdminFile } from "@/lib/admin-client";
import type { AdminManga } from "@/lib/admin";

export default function MangaDetailClient({ manga }: { manga: AdminManga }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [number, setNumber] = useState("1");
  const [title, setTitle] = useState("");
  const [archive, setArchive] = useState<File | null>(null);

  async function addChapter(event: React.FormEvent) {
    event.preventDefault();
    setBusy("chapter");
    setNotice("");
    if (!archive) {
      setNotice("Choose a CBZ or ZIP file.");
      setBusy("");
      return;
    }
    try {
      const uploaded = await uploadAdminFile(archive);
      await adminJson(`/api/admin/manga/${manga.id}/chapters`, {
        number,
        title,
        uploadId: uploaded.id,
      });
      setNotice("Chapter added as a draft.");
      setTitle("");
      setArchive(null);
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The chapter could not be added.");
    } finally {
      setBusy("");
    }
  }

  async function publishManga() {
    setBusy("manga-publish");
    setNotice("");
    try {
      await adminJson(`/api/admin/manga/${manga.id}/publish`, {});
      setNotice("Manga published. Followers can now open its chapters.");
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The manga could not be published.");
    } finally {
      setBusy("");
    }
  }

  async function publishChapter(id: string) {
    setBusy(id);
    setNotice("");
    try {
      const result = await adminJson<{ notified: number; pushSent: number }>(`/api/admin/chapters/${id}/publish`, {});
      setNotice(`Chapter published. Notified ${result.notified ?? 0} follower(s); sent ${result.pushSent ?? 0} push(es).`);
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The chapter could not be published.");
    } finally {
      setBusy("");
    }
  }

  async function deleteManga() {
    if (!window.confirm("Delete this manga, its chapters and uploaded archives?")) return;
    setBusy("delete");
    try {
      await adminJson(`/api/admin/manga/${manga.id}`, { id: manga.id }, "DELETE");
      router.push("/admin/manga");
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The manga could not be deleted.");
      setBusy("");
    }
  }

  return (
    <div className="grid gap-4">
      <section className="panel overflow-hidden">
        <div className="flex gap-4 p-5">
          {manga.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={manga.cover} alt="" className="h-36 w-24 rounded-xl object-cover" />
          ) : <span className="h-36 w-24 rounded-xl bg-white/5" />}
          <div className="min-w-0 flex-1">
            <p className="eyebrow">{manga.published ? "Published" : "Draft"} · {manga.status.replaceAll("_", " ").toLowerCase()}</p>
            <h2 className="display mt-1 text-2xl">{manga.title}</h2>
            <p className="mt-1 line-clamp-3 text-[0.72rem] leading-relaxed text-[#8b8b9e]">{manga.description || "No description."}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {manga.genres.map((genre) => <span key={genre} className="chip !px-2 !py-0.5 text-[0.6rem]">{genre}</span>)}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-white/10 bg-white/[0.02] px-5 py-3">
          <button className="btn btn-primary btn-sm" onClick={() => void publishManga()} disabled={Boolean(busy) || manga.published}>
            {busy === "manga-publish" ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
            {manga.published ? "Manga published" : "Publish manga"}
          </button>
          <Link href={`/manga/${manga.id}`} className="btn btn-sm"><ExternalLink size={12} /> Preview page</Link>
          <button className="btn btn-sm ml-auto text-rose-200" onClick={() => void deleteManga()} disabled={Boolean(busy)}>
            Delete manga
          </button>
        </div>
      </section>

      <section className="panel p-5">
        <p className="eyebrow">Chapters</p>
        <h2 className="display mt-1 text-2xl">Upload the pages</h2>
        {notice && <p className="mt-3 rounded-xl border border-lilac/25 bg-lilac/10 px-3 py-2 text-[0.72rem] text-[#e4e0f5]" role="status" data-testid="admin-manga-notice">{notice}</p>}
        <form onSubmit={addChapter} className="mt-4 grid gap-3 rounded-2xl border border-white/[0.08] p-4" data-testid="admin-chapter-form">
          <div className="grid gap-3 sm:grid-cols-[110px_1fr]">
            <label className="text-[0.7rem] text-[#b9b9c9]">Number
              <input className="input mt-1 w-full" type="number" min={1} value={number} onChange={(event) => setNumber(event.target.value)} data-testid="chapter-number" />
            </label>
            <label className="text-[0.7rem] text-[#b9b9c9]">Chapter title
              <input className="input mt-1 w-full" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="The room at the end" data-testid="chapter-title" />
            </label>
          </div>
          <label className="text-[0.7rem] text-[#b9b9c9]">CBZ or ZIP of images
            <span className="mt-1 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-white/15 px-3 py-3 text-[0.7rem] text-[#8b8b9e] hover:border-white/30">
              <FileArchive size={15} /> {archive ? archive.name : "Choose a .cbz or .zip file (20 MB maximum)"}
              <input type="file" accept=".cbz,.zip,application/zip,application/x-cbz" className="sr-only" onChange={(event) => setArchive(event.target.files?.[0] ?? null)} data-testid="chapter-archive" />
            </span>
          </label>
          <p className="text-[0.64rem] leading-relaxed text-[#61627a]">
            The archive stays private to the owner until the chapter is published. After publishing, any signed-in reader
            can open it in the Miraveil reader.
          </p>
          <button className="btn btn-primary btn-sm" type="submit" disabled={Boolean(busy)}>
            {busy === "chapter" ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Add chapter draft
          </button>
        </form>

        <div className="mt-5 space-y-2">
          {manga.chapters.map((chapter) => (
            <div key={chapter.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.07] p-3" data-testid="admin-chapter-row">
              <BookOpen size={14} className="text-[#8b8b9e]" />
              <p className="text-[0.78rem]">Ch. {chapter.number} · {chapter.title}</p>
              <span className="chip !px-2 !py-0.5 text-[0.58rem]">{chapter.published ? "published" : "draft"}</span>
              <span className="text-[0.62rem] text-[#61627a]">{chapter.pageCount} page(s)</span>
              {chapter.published ? (
                <Link href={`/manga/read?mangaId=${manga.id}&chapterId=${chapter.id}`} className="btn btn-sm ml-auto">Open reader</Link>
              ) : (
                <button className="btn btn-sm ml-auto" onClick={() => void publishChapter(chapter.id)} disabled={Boolean(busy)} type="button">
                  {busy === chapter.id ? <Loader2 size={11} className="animate-spin" /> : <CheckCircle2 size={11} />} Publish chapter
                </button>
              )}
            </div>
          ))}
          {manga.chapters.length === 0 && <p className="text-[0.72rem] text-[#71728a]">No chapters yet.</p>}
        </div>
      </section>
    </div>
  );
}
