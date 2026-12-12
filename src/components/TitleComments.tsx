"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Loader2, MessageCircle, Send } from "lucide-react";

type Comment = { id: string; body: string; created_at: string; handle: string; display_name: string };

export default function TitleComments({
  kind,
  titleId,
  signedIn,
}: {
  kind: "anime" | "manga";
  titleId: number;
  signedIn: boolean;
}) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const res = await fetch(`/api/title-comments?kind=${kind}&id=${titleId}`);
      const data = await res.json().catch(() => ({ comments: [] }));
      if (live) setComments(Array.isArray(data.comments) ? data.comments : []);
    })();
    return () => {
      live = false;
    };
  }, [kind, titleId]);

  async function send() {
    if (!text.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/title-comments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, id: titleId, body: text }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Could not post the comment.");
      setText("");
      const fresh = await fetch(`/api/title-comments?kind=${kind}&id=${titleId}`).then((r) => r.json());
      setComments(Array.isArray(fresh.comments) ? fresh.comments : []);
      setNotice("Comment posted.");
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Could not post the comment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel mt-6 p-5" data-testid="title-comments">
      <p className="eyebrow flex items-center gap-2">
        <MessageCircle size={12} /> Comments
      </p>
      <h2 className="mt-1 text-[0.95rem] font-medium">Talk about this title.</h2>

      {signedIn ? (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Write a comment…"
            aria-label="Comment"
            className="input min-h-[64px] flex-1 resize-y"
            maxLength={1000}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm self-end"
            onClick={() => void send()}
            disabled={busy || !text.trim()}
            data-testid="comment-send"
          >
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />} Send
          </button>
        </div>
      ) : (
        <p className="mt-3 text-[0.75rem] text-[#8b8b9e]">
          <Link href={`/login?next=/${kind}/${titleId}`} className="text-white underline">
            Sign in
          </Link>{" "}
          to comment.
        </p>
      )}
      {notice && <p className="mt-2 text-[0.7rem] text-emerald-300">{notice}</p>}

      <ul className="mt-4 space-y-3" data-testid="comment-list">
        {comments.length === 0 && <li className="text-[0.74rem] text-[#71728a]">No comments yet. Start the talk.</li>}
        {comments.map((comment) => (
          <li key={comment.id} className="rounded-xl border border-white/[0.06] bg-black/20 p-3">
            <div className="flex items-center gap-2 text-[0.7rem]">
              <span className="font-medium text-white">@{comment.handle}</span>
              <span className="text-[#565769]">{new Date(comment.created_at).toLocaleString()}</span>
            </div>
            <p className="mt-1 whitespace-pre-wrap text-[0.8rem] leading-relaxed text-[#c9c9d8]">{comment.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
