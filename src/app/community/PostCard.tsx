"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Bookmark,
  Flag,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Send,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import type { FeedComment, FeedPost } from "@/lib/community";
import type { PublicUser } from "@/lib/types";
import { apiJson, Avatar, BodyText, timeAgo } from "./format";

export default function PostCard({
  post,
  viewer,
  onChange,
  onDeleted,
}: {
  post: FeedPost;
  viewer: PublicUser | null;
  onChange?: (post: FeedPost) => void;
  onDeleted?: (id: string) => void;
}) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<FeedComment[]>([]);
  const [commentText, setCommentText] = useState("");
  const [replyTo, setReplyTo] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState(false);

  async function toggleLike() {
    if (!viewer) {
      window.location.href = "/login";
      return;
    }
    setBusy("like");
    try {
      const data = await apiJson<{ liked: boolean; likes: number }>(`/api/community/posts/${post.id}/like`, { method: "POST" });
      onChange?.({ ...post, liked: data.liked, likes: data.likes });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the like.");
    } finally {
      setBusy(null);
    }
  }

  async function toggleSave() {
    if (!viewer) {
      window.location.href = "/login";
      return;
    }
    setBusy("save");
    try {
      const data = await apiJson<{ saved: boolean }>(`/api/community/posts/${post.id}/save`, { method: "POST" });
      onChange?.({ ...post, saved: data.saved });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the post.");
    } finally {
      setBusy(null);
    }
  }

  async function openComments() {
    setCommentsOpen((open) => !open);
    if (comments.length === 0) {
      try {
        const data = await apiJson<{ comments: FeedComment[] }>(`/api/community/posts/${post.id}/comments`);
        setComments(data.comments);
      } catch {
        /* the panel still opens; the list stays empty */
      }
    }
  }

  async function sendComment() {
    if (!viewer) {
      window.location.href = "/login";
      return;
    }
    const text = commentText.trim();
    if (!text) return;
    setBusy("comment");
    setError("");
    try {
      const data = await apiJson<{ comments: FeedComment[] }>(`/api/community/posts/${post.id}/comments`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body: text, parentId: replyTo?.id ?? null }),
      });
      setComments(data.comments);
      setCommentText("");
      setReplyTo(null);
      onChange?.({ ...post, comments: post.comments + 1 });
      if (!commentsOpen) setCommentsOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post the comment.");
    } finally {
      setBusy(null);
    }
  }

  async function share() {
    const url = `${window.location.origin}/community?post=${post.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy the link. Copy it from the address bar instead.");
    }
  }

  async function remove() {
    if (!window.confirm("Delete this post? The points you earned for publishing it will be reversed.")) return;
    setBusy("delete");
    try {
      await apiJson(`/api/community/posts/${post.id}`, { method: "DELETE" });
      onDeleted?.(post.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the post.");
    } finally {
      setBusy(null);
    }
  }

  async function report() {
    setMenu(false);
    setError("");
    const reason = window.prompt("Why are you reporting this post?", "Inappropriate content");
    if (reason === null) return;
    try {
      await apiJson(`/api/community/posts/${post.id}/report`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      setNotice("Report sent. The Miraveil team will review it.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the report.");
    }
  }

  const roots = comments.filter((comment) => !comment.parentId);
  const repliesFor = (id: string) => comments.filter((comment) => comment.parentId === id);
  const mediaIsVideo = /[?&]kind=video(?:&|$)/i.test(post.mediaUrl ?? "") || /\.(mp4|webm|mov)(\?|$)/i.test(post.mediaUrl ?? "");

  return (
    <article className="panel p-4 sm:p-5">
      <header className="flex items-start gap-3">
        <Link href={`/u/${post.author.handle}`}>
          <Avatar src={post.author.avatarUrl} name={post.author.displayName} size={40} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <Link href={`/u/${post.author.handle}`} className="truncate text-[0.86rem] font-medium hover:underline">
              {post.author.displayName}
            </Link>
            {post.author.handle === "miraveil" && <span className="chip chip-accent">Team</span>}
            <span className="text-[0.7rem] text-[#717286]">@{post.author.handle}</span>
            <span className="text-[0.7rem] text-[#717286]">· {timeAgo(post.createdAt)}</span>
          </div>
          <span className="text-[0.66rem] uppercase tracking-[0.14em] text-[#5f6074]">
            {post.kind === "edit" ? "Anime edit" : post.kind === "video" ? "Video" : post.kind === "image" ? "Image" : "Post"}
          </span>
        </div>
        <div className="relative">
          <button className="icon-btn h-8 w-8 border-0" onClick={() => setMenu((open) => !open)} aria-label="Post menu">
            <MoreHorizontal size={16} />
          </button>
          {menu && (
            <div className="absolute right-0 top-9 z-20 w-40 overflow-hidden rounded-xl border border-white/10 bg-[#0d0e16] py-1 text-[0.78rem] shadow-2xl">
              <button className="flex w-full items-center gap-2 px-3 py-2 text-left text-[#e2e2ee] hover:bg-white/[0.06]" onClick={share}>
                <Share2 size={13} /> Copy link
              </button>
              {post.isOwn ? (
                <button className="flex w-full items-center gap-2 px-3 py-2 text-left text-rose-300 hover:bg-white/[0.06]" onClick={remove}>
                  <Trash2 size={13} /> Delete post
                </button>
              ) : (
                <button className="flex w-full items-center gap-2 px-3 py-2 text-left text-[#e2e2ee] hover:bg-white/[0.06]" onClick={report}>
                  <Flag size={13} /> Report
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      <div className="mt-3">
        {post.title && <h3 className="display mb-2 text-[1.15rem] leading-tight">{post.title}</h3>}
        <BodyText text={post.body} />
      </div>

      {post.mediaUrl && (
        <div className="mt-3 overflow-hidden rounded-xl border border-white/[0.06] bg-black">
          {mediaIsVideo ? (
            <video src={post.mediaUrl} controls preload="metadata" playsInline className="max-h-[540px] w-full bg-black" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={post.mediaUrl} alt="" loading="lazy" className="max-h-[640px] w-full object-contain" />
          )}
        </div>
      )}

      {error && <p className="mt-2 text-[0.72rem] text-rose-300">{error}</p>}
      {notice && <p className="mt-2 text-[0.72rem] text-emerald-300">{notice}</p>}

      <footer className="mt-3 flex items-center gap-1 border-t border-white/[0.06] pt-2.5">
        <button
          onClick={toggleLike}
          disabled={busy === "like"}
          className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[0.75rem] text-[#9a9ab0] hover:bg-white/[0.05] hover:text-white"
          aria-pressed={post.liked}
          aria-label={post.liked ? "Unlike" : "Like"}
        >
          <Heart size={16} fill={post.liked ? "currentColor" : "none"} className={post.liked ? "text-rose-400" : ""} />
          {post.likes}
        </button>
        <button onClick={openComments} className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[0.75rem] text-[#9a9ab0] hover:bg-white/[0.05] hover:text-white">
          <MessageCircle size={16} />
          {post.comments}
        </button>
        <button onClick={share} className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[0.75rem] text-[#9a9ab0] hover:bg-white/[0.05] hover:text-white">
          <Share2 size={15} />
          {copied ? "Copied" : "Share"}
        </button>
        <button
          onClick={toggleSave}
          disabled={busy === "save"}
          className="ml-auto flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[0.75rem] text-[#9a9ab0] hover:bg-white/[0.05] hover:text-white"
          aria-pressed={post.saved}
        >
          <Bookmark size={15} fill={post.saved ? "currentColor" : "none"} className={post.saved ? "text-[color:var(--t-accent-2)]" : ""} />
          {post.saved ? "Saved" : "Save"}
        </button>
      </footer>

      {commentsOpen && (
        <section className="mt-3 border-t border-white/[0.06] pt-3">
          {viewer ? (
            <div className="flex items-start gap-2">
              <Avatar src={viewer.avatarUrl} name={viewer.displayName} size={30} />
              <div className="min-w-0 flex-1">
                {replyTo && (
                  <div className="mb-1 flex items-center justify-between text-[0.68rem] text-[#8b8b9e]">
                    <span>Replying to {replyTo.name}</span>
                    <button onClick={() => setReplyTo(null)} className="text-[#9a9ab0] hover:text-white" aria-label="Cancel reply">
                      <X size={12} />
                    </button>
                  </div>
                )}
                <div className="flex items-end gap-1.5">
                  <textarea
                    value={commentText}
                    onChange={(event) => setCommentText(event.target.value.slice(0, 800))}
                    rows={1}
                    placeholder="Add a comment…"
                    className="input min-h-[38px] resize-y py-2 text-[0.8rem]"
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        void sendComment();
                      }
                    }}
                  />
                  <button
                    className="btn btn-primary h-9 w-9 shrink-0 rounded-full p-0"
                    onClick={sendComment}
                    disabled={busy === "comment" || !commentText.trim()}
                    aria-label="Send comment"
                  >
                    <Send size={14} />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <p className="py-2 text-[0.76rem] text-[#8b8b9e]">
              <Link href="/login" className="text-[color:var(--t-accent-2)] hover:underline">
                Sign in
              </Link>{" "}
              to join the conversation.
            </p>
          )}

          <div className="mt-3 space-y-3">
            {roots.length === 0 && <p className="text-[0.75rem] text-[#717286]">No comments yet.</p>}
            {roots.map((comment) => (
              <div key={comment.id}>
                <CommentRow comment={comment} onReply={() => setReplyTo({ id: comment.id, name: comment.author.displayName })} />
                {repliesFor(comment.id).map((reply) => (
                  <div key={reply.id} className="ml-8 mt-2 border-l border-white/[0.08] pl-3">
                    <CommentRow comment={reply} onReply={() => setReplyTo({ id: reply.id, name: reply.author.displayName })} />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}

function CommentRow({ comment, onReply }: { comment: FeedComment; onReply: () => void }) {
  return (
    <div className="flex items-start gap-2">
      <Avatar src={comment.author.avatarUrl} name={comment.author.displayName} size={28} />
      <div className="min-w-0 flex-1 rounded-lg bg-white/[0.035] px-2.5 py-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[0.7rem]">
          <Link href={`/u/${comment.author.handle}`} className="font-medium hover:underline">
            {comment.author.displayName}
          </Link>
          <span className="text-[#6f7083]">{timeAgo(comment.createdAt)}</span>
        </div>
        <BodyText text={comment.body} className="mt-0.5 text-[0.8rem]" />
        <button className="mt-1 text-[0.66rem] text-[#8b8b9e] hover:text-white" onClick={onReply}>
          Reply
        </button>
      </div>
    </div>
  );
}
