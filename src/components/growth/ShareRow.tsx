"use client";

import { useEffect, useState } from "react";
import { Check, Link2, MessageCircle, Share2 } from "lucide-react";

type Props = {
  path: string;
  title: string;
  text?: string;
  compact?: boolean;
};

/** Share buttons with a copy fallback. Nothing opens without a user click. */
export default function ShareRow({ path, title, text, compact = false }: Props) {
  const [copied, setCopied] = useState(false);
  // The server has no window. Start from the configured site URL and let the
  // browser correct it after mount, so server rendering never throws.
  const [origin, setOrigin] = useState(process.env.NEXT_PUBLIC_SITE_URL ?? "");

  useEffect(() => {
    if (typeof window !== "undefined") setOrigin(window.location.origin);
  }, []);

  const url = () => `${origin}${path}`;
  const blurb = text ?? `${title} on Miraveil`;

  async function nativeShare() {
    const link = url();
    try {
      if (navigator.share) {
        await navigator.share({ title, text: blurb, url: link });
        return;
      }
      await copy(link);
    } catch {
      /* The user closed the share sheet. */
    }
  }

  async function copy(link?: string) {
    const value = link ?? url();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt("Copy this link", value);
    }
  }

  const encoded = encodeURIComponent(url());
  const shareText = encodeURIComponent(blurb);

  return (
    <div className={`flex flex-wrap items-center ${compact ? "gap-1.5" : "gap-2"}`} aria-label="Share this page">
      <button type="button" onClick={nativeShare} className={`btn ${compact ? "btn-sm" : ""}`} aria-label={`Share ${title}`}>
        <Share2 size={14} /> Share
      </button>
      <button type="button" onClick={() => copy()} className={`btn ${compact ? "btn-sm" : ""}`} aria-label="Copy link">
        {copied ? <Check size={14} /> : <Link2 size={14} />} {copied ? "Copied" : "Copy link"}
      </button>
      <a
        href={`https://twitter.com/intent/tweet?text=${shareText}&url=${encoded}`}
        target="_blank"
        rel="noreferrer noopener"
        className={`btn ${compact ? "btn-sm" : ""}`}
        aria-label={`Share ${title} on X`}
      >
        X
      </a>
      <a
        href={`https://wa.me/?text=${shareText}%20${encoded}`}
        target="_blank"
        rel="noreferrer noopener"
        className={`btn ${compact ? "btn-sm" : ""}`}
        aria-label={`Share ${title} on WhatsApp`}
      >
        <MessageCircle size={14} /> WhatsApp
      </a>
      <a
        href={`https://www.reddit.com/submit?url=${encoded}&title=${shareText}`}
        target="_blank"
        rel="noreferrer noopener"
        className={`btn ${compact ? "btn-sm" : ""}`}
        aria-label={`Share ${title} on Reddit`}
      >
        Reddit
      </a>
      <span aria-live="polite" className="sr-only">
        {copied ? "Link copied" : ""}
      </span>
    </div>
  );
}
