"use client";

import Link from "next/link";
import { Bell } from "lucide-react";

type Item = {
  id: string;
  kind: string;
  title: string | null;
  body: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
};

function when(value: string): string {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 45) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export default function NotificationPageList({ items }: { items: Item[] }) {
  return (
    <ul className="divide-y divide-white/[0.06]" data-testid="notification-page-list">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            href={item.href || "/community"}
            onClick={() => {
              if (item.readAt) return;
              void fetch("/api/community/notifications", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ id: item.id }),
              }).catch(() => undefined);
            }}
            className={`flex gap-3 px-4 py-4 transition-colors hover:bg-white/[0.04] ${item.readAt ? "opacity-55" : ""}`}
          >
            <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/5 text-[#a6a6b8]">
              <Bell size={15} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-start justify-between gap-2">
                <span className="text-sm font-medium text-[#e4e2f0]">{item.title || item.kind}</span>
                <span className="shrink-0 text-[10px] text-[#61627a]">{when(item.createdAt)}</span>
              </span>
              <span className="mt-0.5 block text-xs leading-5 text-[#8b8b9e]">{item.body}</span>
            </span>
            {!item.readAt ? <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--t-accent-2)]" /> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
