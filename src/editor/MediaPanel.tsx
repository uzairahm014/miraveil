"use client";

import { useRef, useState } from "react";
import {
  FileMusic,
  FileVideo2,
  Image as ImageIcon,
  Loader2,
  Music2,
  Plus,
  Sparkles,
  Trash2,
  Type,
  UploadCloud,
} from "lucide-react";
import musicLibraryData from "@/data/music.json";
import type { Asset, Project } from "./types";

export type LibraryTrack = {
  id: string;
  title: string;
  artist: string;
  src: string;
  duration: number;
  bpm?: number;
  mood?: string;
};

const MUSIC_LIBRARY = musicLibraryData as LibraryTrack[];
const STICKERS = ["✨", "🌙", "💜", "🔥", "⭐", "🎧"];

function bytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

function KindIcon({ kind }: { kind: Asset["kind"] }) {
  if (kind === "video") return <FileVideo2 size={15} />;
  if (kind === "audio") return <FileMusic size={15} />;
  if (kind === "image") return <ImageIcon size={15} />;
  return <Type size={15} />;
}

export function MediaPanel({
  project,
  mediaVersion,
  importing,
  onImport,
  onAddAsset,
  onAddText,
  onAddSticker,
  onAddMusic,
  musicBusy,
  onRemoveAsset,
  urls,
}: {
  project: Project;
  mediaVersion: number;
  importing: boolean;
  onImport: (files: File[]) => void;
  onAddAsset: (asset: Asset) => void;
  onAddText: () => void;
  onAddSticker: (emoji: string) => void;
  onAddMusic: (track: LibraryTrack) => void;
  musicBusy: string | null;
  onRemoveAsset: (assetId: string) => void;
  urls: Map<string, string>;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div className="flex h-full flex-col" data-media-version={mediaVersion}>
      <div className="flex items-center justify-between px-3 pb-2 pt-3">
        <div>
          <p className="eyebrow">Media</p>
          <p className="mt-0.5 text-[0.7rem] text-[#77788c]">{project.assets.length} asset{project.assets.length === 1 ? "" : "s"}</p>
        </div>
        <button className="btn btn-primary btn-sm !px-2.5" onClick={() => inputRef.current?.click()} aria-label="Import media" title="Import video, audio, image or font" data-testid="media-import">
          {importing ? <Loader2 size={13} className="animate-spin" /> : <UploadCloud size={13} />}
          {importing ? "Importing…" : "Import"}
        </button>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="video/*,audio/*,image/*,.ttf,.otf,.woff,.woff2"
        multiple
        className="hidden"
        data-testid="media-file-input"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length > 0) onImport(files);
          event.target.value = "";
        }}
      />

      <div className="px-3">
        <button
          className={`flex w-full flex-col items-center gap-1.5 rounded-xl border border-dashed px-3 py-4 text-center transition-colors ${
            dragging ? "border-cyan-300/60 bg-cyan-300/[0.07]" : "border-white/15 hover:border-white/30 hover:bg-white/[0.03]"
          }`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const files = Array.from(event.dataTransfer.files ?? []);
            if (files.length > 0) onImport(files);
          }}
        >
          <UploadCloud size={17} className="text-[#9a9ab0]" />
          <span className="text-[0.74rem] font-medium text-[#d5d5e2]">Import video, audio or image</span>
          <span className="text-[0.62rem] text-[#6d6e82]">Click to browse or drop files here · 200 MB limit</span>
        </button>

        <button className="btn btn-sm mt-2 w-full" onClick={onAddText}>
          <Type size={12} /> Add text clip
        </button>

        <div className="mt-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[0.66rem] text-[#b9b9c9]">
              <Sparkles size={11} /> Sticker
            </span>
            <span className="text-[0.56rem] text-[#6d6e82]">tap to add</span>
          </div>
          <div className="mt-1.5 grid grid-cols-6 gap-1">
            {STICKERS.map((emoji) => (
              <button
                key={emoji}
                className="grid h-7 place-items-center rounded-md border border-white/[0.07] bg-black/25 text-[0.9rem] hover:border-white/25 hover:bg-white/[0.06]"
                onClick={() => onAddSticker(emoji)}
                aria-label={`Add ${emoji} sticker`}
                title={`Add ${emoji} sticker at the playhead`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 flex-1 overflow-y-auto px-2 pb-4">
        {project.assets.length > 0 && <p className="eyebrow mb-1.5 px-2">Imported media</p>}
        {project.assets.length === 0 ? (
          <div className="mx-1 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
            <p className="text-[0.72rem] text-[#8b8b9e]">Nothing imported yet.</p>
            <p className="mt-1.5 text-[0.66rem] leading-relaxed text-[#686a7d]">
              Imported video, audio and images drop onto the timeline at once. Signed-in projects also save the files privately to your account.
            </p>
          </div>
        ) : (
          <ul className="space-y-1">
            {project.assets.map((asset) => {
              const url = urls.get(asset.id);
              return (
                <li
                  key={asset.id}
                  className="group flex items-center gap-2 rounded-lg border border-transparent px-1.5 py-1.5 hover:border-white/10 hover:bg-white/[0.04]"
                >
                  <div className="relative grid h-9 w-12 shrink-0 place-items-center overflow-hidden rounded-md bg-[#12131c] text-[#9a9ab0]">
                    {asset.kind === "image" && url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <KindIcon kind={asset.kind} />
                    )}
                    {asset.kind === "audio" ? (
                      <Music2 size={9} className="absolute bottom-0.5 right-0.5 text-cyan-300/70" />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.72rem]" title={asset.name} data-testid="media-asset-name">{asset.name}</p>
                    <p className="text-[0.6rem] text-[#707185]">
                      {asset.kind}
                      {asset.duration ? ` · ${asset.duration.toFixed(1)}s` : ""}
                      {asset.width ? ` · ${asset.width}×${asset.height}` : ""}
                      {` · ${bytes(asset.size)}`}
                    </p>
                  </div>
                  <button
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-[#b9b9c9] transition-colors hover:bg-white/10 hover:text-white"
                    onClick={() => onAddAsset(asset)}
                    aria-label={`Add ${asset.name} to the timeline`}
                    title="Add to timeline"
                  >
                    <Plus size={13} />
                  </button>
                  <button
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-[#8b8b9e] transition-colors hover:bg-rose-500/15 hover:text-rose-300"
                    onClick={() => onRemoveAsset(asset.id)}
                    aria-label={`Remove ${asset.name}`}
                    title="Remove asset"
                  >
                    <Trash2 size={12} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <div className="mx-1 mb-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-1.5">
          <p className="eyebrow px-1.5 pb-1 pt-1.5">Music library</p>
          <ul className="space-y-0.5">
            {MUSIC_LIBRARY.map((track) => (
              <li key={track.id}>
                <button
                  className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left hover:bg-white/[0.05] disabled:cursor-wait disabled:opacity-50"
                  onClick={() => onAddMusic(track)}
                  disabled={musicBusy !== null}
                  title={`Add ${track.title} at the playhead`}
                >
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-emerald-300/10 text-emerald-200">
                    {musicBusy === track.id ? <Loader2 size={12} className="animate-spin" /> : <Music2 size={12} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.7rem]">{track.title}</span>
                    <span className="block truncate text-[0.58rem] text-[#707185]">
                      {track.artist} · {Math.round(track.duration)}s
                    </span>
                  </span>
                  <Plus size={12} className="shrink-0 text-[#8b8b9e]" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <p className="border-t border-white/[0.06] px-3 py-2.5 text-[0.62rem] leading-relaxed text-[#646578]">
        Media is cached in this browser for speed. Signed-in projects store private images, audio and video with the account, so the project opens on another device.
      </p>
    </div>
  );
}
