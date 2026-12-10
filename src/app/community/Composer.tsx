"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, Send, X } from "lucide-react";
import type { FeedPost } from "@/lib/community";
import type { PublicUser } from "@/lib/types";
import { apiJson, Avatar } from "./format";
import { uploadJson } from "@/lib/client-upload";

export default function Composer({
  viewer,
  onPosted,
}: {
  viewer: PublicUser;
  onPosted: (post: FeedPost) => void;
}) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tags, setTags] = useState("");
  const [mode, setMode] = useState<"post" | "edit">("post");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{ url: string; kind: "image" | "video" } | null>(null);
  const [busy, setBusy] = useState<"idle" | "upload" | "publish">("idle");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  function chooseFile(next: File | null) {
    setError("");
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(null);
    setFile(next);
    if (!next) return;
    if (!/^(image|video)\//.test(next.type)) {
      setError("Use an image or a video file.");
      setFile(null);
      return;
    }
    const limit = next.type.startsWith("video") ? 8 * 1024 * 1024 : 2 * 1024 * 1024;
    if (next.size > limit) {
      setError(next.type.startsWith("video") ? "Videos up to 8 MB." : "Images up to 2 MB.");
      setFile(null);
      return;
    }
    setPreview({ url: URL.createObjectURL(next), kind: next.type.startsWith("video") ? "video" : "image" });
  }

  async function submit() {
    setError("");
    if (!body.trim() && !file) {
      setError("Write something or add media first.");
      return;
    }
    if (mode === "edit" && !file?.type.startsWith("video/")) {
      setError("An edit needs a video file.");
      return;
    }
    setBusy("upload");
    try {
      let mediaUrl: string | null = null;
      if (file) {
        const uploaded = await uploadJson<{ url: string }>("/api/community/upload", file, { scope: "post" });
        mediaUrl = uploaded.url;
      }
      setBusy("publish");
      const tagList = tags
        .split(/[\s,]+/)
        .map((tag) => tag.replace(/^#/, "").trim())
        .filter(Boolean)
        .slice(0, 6);
      const kind = mediaUrl
        ? file?.type.startsWith("video/")
          ? mode === "edit"
            ? "edit"
            : "video"
          : "image"
        : "text";
      const data = await apiJson<{ post: FeedPost }>("/api/community/posts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: title.trim() || null, body: body.trim(), tags: tagList, kind, mediaUrl }),
      });
      onPosted(data.post);
      setTitle("");
      setBody("");
      setTags("");
      setMode("post");
      chooseFile(null);
      if (inputRef.current) inputRef.current.value = "";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish the post.");
    } finally {
      setBusy("idle");
    }
  }

  return (
    <section className="panel p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <Avatar src={viewer.avatarUrl} name={viewer.displayName} size={38} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[0.8rem] text-[#c9c9d8]">Post as @{viewer.handle}</span>
            <div className="ml-auto flex gap-1 rounded-full border border-white/10 p-0.5">
              {(["post", "edit"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setMode(option)}
                  className="rounded-full px-2.5 py-1 text-[0.68rem] transition-colors"
                  style={{
                    background: mode === option ? "color-mix(in srgb, var(--t-accent) 22%, transparent)" : "transparent",
                    color: mode === option ? "white" : "#8b8b9e",
                  }}
                >
                  {option === "post" ? "Post" : "Anime edit"}
                </button>
              ))}
            </div>
          </div>

          <input
            value={title}
            onChange={(event) => setTitle(event.target.value.slice(0, 120))}
            placeholder="Title (optional)"
            className="mt-3 w-full bg-transparent text-[1.02rem] font-medium outline-none placeholder:text-[#61627a]"
          />
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value.slice(0, 2000))}
            rows={3}
            placeholder={mode === "edit" ? "Tell people about this edit…" : "What are you watching, making or thinking about?"}
            className="mt-1.5 w-full resize-y bg-transparent text-[0.88rem] leading-relaxed outline-none placeholder:text-[#61627a]"
          />

          {preview && (
            <div className="relative mt-2 overflow-hidden rounded-xl border border-white/10 bg-black">
              {preview.kind === "video" ? (
                <video src={preview.url} controls className="max-h-72 w-full" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview.url} alt="Selected upload" className="max-h-72 w-full object-contain" />
              )}
              <button
                type="button"
                onClick={() => chooseFile(null)}
                className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-white"
                aria-label="Remove media"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {error && <p className="mt-2 text-[0.73rem] text-rose-300">{error}</p>}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              id="composer-media"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
              className="sr-only"
              onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
            />
            <label htmlFor="composer-media" className="btn btn-sm cursor-pointer">
              <ImagePlus size={14} /> Photo or video
            </label>
            <input
              value={tags}
              onChange={(event) => setTags(event.target.value.slice(0, 120))}
              placeholder="Tags: amv, night"
              className="input h-8 max-w-[190px] rounded-full py-1 text-[0.72rem]"
              aria-label="Tags"
            />
            <span className="ml-auto text-[0.68rem] text-[#61627a]">{body.length}/2000</span>
            <button className="btn btn-primary btn-sm" onClick={submit} disabled={busy !== "idle"}>
              {busy === "idle" ? (
                <>
                  <Send size={13} /> Publish
                </>
              ) : (
                <>
                  <Loader2 size={13} className="animate-spin" /> {busy === "upload" ? "Uploading" : "Publishing"}
                </>
              )}
            </button>
          </div>
          <p className="mt-2 text-[0.66rem] text-[#5f6074]">
            Images up to 2 MB · videos up to 8 MB. A published post earns 10 points, subject to the shared 60-point daily cap.
            Self-likes earn nothing.
          </p>
        </div>
      </div>
    </section>
  );
}
