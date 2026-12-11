import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bell, CheckCheck, Settings } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { notificationsFor, unreadNotificationCount } from "@/lib/community";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Notifications", description: "Recent activity in your Miraveil account." };

function when(value: string): string {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 45) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export default async function NotificationsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/notifications");
  const [items, unread] = await Promise.all([notificationsFor(user.id), unreadNotificationCount(user.id)]);

  return (
    <div className="mx-auto max-w-2xl pb-10">
      <header className="pt-6 sm:pt-9">
        <p className="eyebrow flex items-center gap-2"><Bell size={12} /> Notifications</p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <h1 className="display text-[clamp(2rem,5vw,3.4rem)]">The bell, in full.</h1>
          <Link href="/settings/notifications" className="chip"><Settings size={11} /> Push settings</Link>
        </div>
        <p className="mt-2 text-[0.76rem] text-[#8b8b9e]">
          {unread > 0 ? `${unread} unread` : "You are all caught up"}. This list stays here even when push is off.
        </p>
      </header>

      <div className="panel mt-6 overflow-hidden">
        {items.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <Bell className="mx-auto h-8 w-8 text-white/15" />
            <p className="mt-3 text-sm text-[#a6a6b8]">Nothing here yet.</p>
            <p className="mt-1 text-xs text-[#61627a]">Messages, calls and new chapters will appear here.</p>
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.06]" data-testid="notification-page-list">
            {items.map((item) => (
              <li key={item.id}>
                <Link
                  href={item.href || "/community"}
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
        )}
      </div>

      <p className="mt-3 flex items-center gap-1.5 text-[0.64rem] text-[#61627a]">
        <CheckCheck size={11} /> The header bell opens the same list and marks items read. Changes stay here.
      </p>
    </div>
  );
}
