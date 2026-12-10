"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, BellRing, CheckCheck, Loader2, MessageSquare, Phone, Settings, Sparkles, Tv, BookOpen, X } from "lucide-react";

type NotificationItem = {
  id: string;
  kind: string;
  title: string | null;
  body: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
};

type PushToast = {
  title: string;
  body: string;
  url: string;
  kind: string;
};

function timeAgo(value: string): string {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 45) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

function KindIcon({ kind }: { kind: string }) {
  const Icon =
    kind === "call"
      ? Phone
      : kind === "chapter"
        ? BookOpen
        : kind === "episode"
          ? Tv
          : kind === "message"
            ? MessageSquare
            : Sparkles;
  return <Icon className="h-4 w-4" />;
}

function titleFor(item: NotificationItem): string {
  if (item.title) return item.title;
  if (item.kind === "message") return "New message";
  if (item.kind === "call") return "Incoming call";
  if (item.kind === "chapter") return "New chapter";
  if (item.kind === "episode") return "New episode";
  return "Notification";
}

export default function NotificationBell() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<PushToast | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/community/notifications", { cache: "no-store" });
      if (response.status === 401) return;
      if (!response.ok) return;
      const data = (await response.json()) as { notifications: NotificationItem[]; unread: number };
      setItems(data.notifications);
      setUnread(data.unread);
    } catch {
      /* the next poll retries */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const interval = window.setInterval(() => void load(), 12000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  useEffect(() => {
    setOpen(false);
    setToast(null);
  }, [pathname]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== "miraveil-push" || !event.data.payload) return;
      const payload = event.data.payload as Partial<PushToast>;
      const nextToast: PushToast = {
        title: typeof payload.title === "string" ? payload.title : "Miraveil",
        body: typeof payload.body === "string" ? payload.body : "You have a new update.",
        url: typeof payload.url === "string" ? payload.url : "/",
        kind: typeof payload.kind === "string" ? payload.kind : "general",
      };
      setToast(nextToast);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(null), 7000);
      void load();
    };
    const onChange = (event: MessageEvent) => {
      if (event.data?.type === "miraveil-pushsubscriptionchange") void load();
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    navigator.serviceWorker.addEventListener("message", onChange);
    return () => {
      navigator.serviceWorker.removeEventListener("message", onMessage);
      navigator.serviceWorker.removeEventListener("message", onChange);
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [load]);

  async function markAllRead() {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/community/notifications", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      if (response.ok) {
        const now = new Date().toISOString();
        setItems((current) => current.map((item) => ({ ...item, readAt: item.readAt ?? now })));
        setUnread(0);
      }
    } finally {
      setBusy(false);
    }
  }

  async function markRead(item: NotificationItem) {
    if (item.readAt) return;
    setItems((current) =>
      current.map((entry) => (entry.id === item.id ? { ...entry, readAt: new Date().toISOString() } : entry)),
    );
    setUnread((current) => Math.max(0, current - 1));
    try {
      await fetch("/api/community/notifications", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
    } catch {
      void load();
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Notifications"
        aria-expanded={open}
        data-testid="notification-bell"
        onClick={() => {
          setOpen((value) => !value);
          if (!open) void load();
        }}
        className="relative flex h-9 w-9 items-center justify-center rounded-full text-mist/60 transition-colors hover:bg-white/5 hover:text-mist"
      >
        {unread > 0 ? <BellRing className="h-[18px] w-[18px]" /> : <Bell className="h-[18px] w-[18px]" />}
        {unread > 0 ? (
          <span
            data-testid="notification-count"
            className="absolute -right-0.5 -top-0.5 flex min-w-[17px] items-center justify-center rounded-full bg-lilac px-1 text-[10px] font-semibold leading-[17px] text-ink"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>

      {toast ? (
        <div
          role="status"
          data-testid="push-toast"
          className="fixed left-3 right-3 top-3 z-[80] rounded-2xl border border-lilac/25 bg-[#17141f]/95 p-3.5 shadow-2xl backdrop-blur sm:left-auto sm:right-4 sm:w-[360px]"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-lilac/15 text-lilac">
              <KindIcon kind={toast.kind} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-lilac/70">Miraveil</p>
              <p className="mt-0.5 text-sm font-medium text-mist">{toast.title}</p>
              <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-mist/55">{toast.body}</p>
              <Link
                href={toast.url}
                onClick={() => setToast(null)}
                className="mt-2 inline-block text-xs font-medium text-lilac hover:underline"
              >
                Open
              </Link>
            </div>
            <button
              type="button"
              aria-label="Dismiss notification toast"
              onClick={() => setToast(null)}
              className="rounded-full p-1 text-mist/40 hover:bg-white/5 hover:text-mist"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}

      {open ? (
        <div
          data-testid="notification-panel"
          className="fixed inset-x-3 top-[4.5rem] z-[70] overflow-hidden rounded-3xl border border-white/10 bg-[#17141f] shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-[380px]"
        >
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
            <div>
              <p className="font-display text-base text-mist">Notifications</p>
              <p className="text-[11px] text-mist/40">{unread > 0 ? `${unread} unread` : "You are all caught up"}</p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="mark-all-read"
                onClick={() => void markAllRead()}
                disabled={busy || unread === 0}
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] text-mist/55 hover:bg-white/5 hover:text-mist disabled:cursor-default disabled:opacity-40"
              >
                {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCheck className="h-3 w-3" />} Mark all
              </button>
              <Link
                href="/settings/notifications"
                aria-label="Notification settings"
                className="rounded-lg p-1.5 text-mist/45 hover:bg-white/5 hover:text-mist"
              >
                <Settings className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                aria-label="Close notifications"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-mist/45 hover:bg-white/5 hover:text-mist"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-[min(28rem,65vh)] overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center py-12 text-mist/40">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : items.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Bell className="mx-auto mb-3 h-7 w-7 text-mist/20" />
                <p className="text-sm text-mist/55">Nothing here yet.</p>
                <p className="mt-1 text-xs text-mist/35">Messages, calls and new chapters will appear here.</p>
              </div>
            ) : (
              <ul data-testid="notification-list" className="divide-y divide-white/[0.06]">
                {items.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={item.href || "/community"}
                      onClick={() => void markRead(item)}
                      className={`flex gap-3 px-4 py-3.5 transition-colors hover:bg-white/[0.04] ${
                        item.readAt ? "opacity-55" : ""
                      }`}
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/5 text-mist/55">
                        <KindIcon kind={item.kind} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span className="text-sm font-medium text-mist/85">{titleFor(item)}</span>
                          <span className="shrink-0 text-[10px] text-mist/30">{timeAgo(item.createdAt)}</span>
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-xs leading-5 text-mist/45">{item.body}</span>
                      </span>
                      {!item.readAt ? <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-lilac" /> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-white/10 px-4 py-2.5">
            <Link
              href="/settings/notifications"
              className="flex items-center justify-between text-[11px] text-mist/45 hover:text-mist"
            >
              <span>Push and per-kind settings</span>
              <span className="text-lilac">Open</span>
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
