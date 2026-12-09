"use client";

import Link from "next/link";
import type { ReactNode } from "react";

export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "";
  const seconds = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

export const ACHIEVEMENTS: Record<string, { label: string; description: string }> = {
  first_post: { label: "First light", description: "Published your first post." },
  prolific: { label: "Regular", description: "Published 10 posts." },
  first_follower: { label: "Not alone", description: "Earned your first follower." },
  well_liked: { label: "Well liked", description: "Received 10 genuine likes." },
  night_owl: { label: "Night owl", description: "Posted between midnight and 6am." },
  curator: { label: "Curator", description: "Saved 5 posts to your library." },
};

export function BodyText({ text, className = "" }: { text: string; className?: string }) {
  const parts = text.split(/(@[a-zA-Z0-9_]{2,20}|#[a-zA-Z0-9_-]{2,24})/g);
  const nodes: ReactNode[] = parts.map((part, index) => {
    if (/^@[a-zA-Z0-9_]{2,20}$/.test(part)) {
      return (
        <Link key={index} href={`/u/${part.slice(1).toLowerCase()}`} className="font-medium text-[color:var(--t-accent-2)] hover:underline">
          {part}
        </Link>
      );
    }
    if (/^#[a-zA-Z0-9_-]{2,24}$/.test(part)) {
      return (
        <Link key={index} href={`/community?tag=${encodeURIComponent(part.slice(1).toLowerCase())}`} className="text-[color:var(--t-accent-2)] hover:underline">
          {part}
        </Link>
      );
    }
    return <span key={index}>{part}</span>;
  });
  return <p className={`whitespace-pre-wrap break-words text-[0.88rem] leading-relaxed text-[#c9c9d8] ${className}`}>{nodes}</p>;
}

export async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? "GET").toUpperCase();
  const res = await fetch(url, { cache: method === "GET" ? "no-store" : undefined, ...init });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export function Avatar({
  src,
  name,
  size = 38,
}: {
  src: string | null;
  name: string;
  size?: number;
}) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-semibold text-[#07070c]"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: "linear-gradient(135deg, var(--t-accent), var(--t-accent-2))",
      }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
