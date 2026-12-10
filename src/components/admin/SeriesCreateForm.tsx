"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ImagePlus, Loader2, Plus } from "lucide-react";
import { adminJson, uploadAdminFile } from "@/lib/admin-client";

export default function SeriesCreateForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [genre, setGenre] = useState("");
  const [status, setStatus] = useState("RELEASING");
  const [poster, setPoster] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setNotice("");
    if (!poster) {
      setNotice("Choose a poster image.");
      return;
    }
    setBusy(true);
    try {
      const uploaded = await uploadAdminFile(poster);
      const data = await adminJson<{ id: number }>("/api/admin/series", {
        title,
        description,
        genre,
        status,
        cover: uploaded.url,
      });
      router.push(`/admin/series/${data.id}`);
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The series could not be created.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="panel p-5" data-testid="admin-series-form">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="eyebrow">New series</p>
          <h2 className="display mt-1 text-2xl">Build a world</h2>
        </div>
        <Plus size={18} className="text-[color:var(--t-accent-2)]" />
      </div>
      <div className="mt-4 grid gap-3">
        <label className="text-[0.72rem] text-[#b9b9c9]">
          Title
          <input
            className="input mt-1 w-full"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="The Lantern District"
            required
            data-testid="series-title"
          />
        </label>
        <label className="text-[0.72rem] text-[#b9b9c9]">
          Poster image
          <span className="mt-1 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-white/15 px-3 py-3 text-[0.72rem] text-[#8b8b9e] hover:border-white/30">
            <ImagePlus size={15} />
            {poster ? poster.name : "Choose JPG, PNG, WebP or GIF"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              onChange={(event) => setPoster(event.target.files?.[0] ?? null)}
              data-testid="series-poster"
            />
          </span>
        </label>
        <label className="text-[0.72rem] text-[#b9b9c9]">
          Genre
          <input
            className="input mt-1 w-full"
            value={genre}
            onChange={(event) => setGenre(event.target.value)}
            placeholder="Drama, supernatural"
            required
            data-testid="series-genre"
          />
        </label>
        <label className="text-[0.72rem] text-[#b9b9c9]">
          Description
          <textarea
            className="input mt-1 min-h-24 w-full resize-y"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What happens in this story?"
            data-testid="series-description"
          />
        </label>
        <label className="text-[0.72rem] text-[#b9b9c9]">
          Status
          <select className="select mt-1 w-full" value={status} onChange={(event) => setStatus(event.target.value)} data-testid="series-status">
            <option value="RELEASING">Releasing</option>
            <option value="FINISHED">Finished</option>
            <option value="HIATUS">On hold</option>
            <option value="NOT_YET_RELEASED">Upcoming</option>
          </select>
        </label>
      </div>
      {notice && <p className="mt-3 rounded-xl border border-rose-300/25 bg-rose-300/10 px-3 py-2 text-[0.72rem] text-rose-100" role="status">{notice}</p>}
      <button className="btn btn-primary mt-4 w-full" disabled={busy} type="submit">
        {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Create draft series
      </button>
      <p className="mt-2 text-[0.64rem] leading-relaxed text-[#61627a]">
        The draft is private until you publish it. Only the owner can see this desk.
      </p>
    </form>
  );
}
