"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, Search, X, ArrowUpRight } from "lucide-react";
import { NAV_GROUPS, MOBILE_NAV } from "@/lib/brand";
import { ICONS } from "@/lib/nav-icons";
import type { PublicUser } from "@/lib/types";
import SearchDialog from "./SearchDialog";
import NotificationBell from "./NotificationBell";
import MemberCounter from "./MemberCounter";

function ActiveLink({
  href,
  label,
  icon,
  active,
  onClick,
}: {
  href: string;
  label: string;
  icon: string;
  active: boolean;
  onClick?: () => void;
}) {
  const Icon = ICONS[icon] ?? ICONS.Home;
  return (
    <Link href={href} className="nav-link" data-active={active} onClick={onClick}>
      <Icon size={16} strokeWidth={1.8} />
      <span>{label}</span>
    </Link>
  );
}

export default function Shell({
  user,
  initialMembers,
  serverless = false,
  children,
}: {
  user: PublicUser | null;
  initialMembers: number | null;
  serverless?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname() || "/";
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState(false);

  const allHrefs = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.href));
  const best = allHrefs
    .filter((href) => pathname === href || (href !== "/" && pathname.startsWith(href + "/")))
    .sort((a, b) => b.length - a.length)[0] ?? (pathname === "/" ? "/" : null);

  useEffect(() => {
    setDrawer(false);
    setSearch(false);
  }, [pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearch(true);
      }
      if (event.key === "Escape") setSearch(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const avatar = user?.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={user.avatarUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
  ) : (
    <div
      className="flex h-8 w-8 items-center justify-center rounded-full text-[0.7rem] font-semibold text-white"
      style={{ background: "linear-gradient(135deg, var(--t-accent), var(--t-accent-2))" }}
    >
      {(user?.displayName ?? "?").slice(0, 1).toUpperCase()}
    </div>
  );

  // The account gate sends every signed-out visitor here. Keep the first page
  // clean: no rail, no topbar, no footer, just the sign-in scene.
  if (pathname === "/login" || pathname === "/signup") {
    return <main className="min-h-screen w-full">{children}</main>;
  }

  return (
    <>
      <div className="app-frame">
        <aside className="side-rail">
          <Link href="/" className="mb-5 flex items-center gap-2.5 px-2">
            <span className="relative grid h-9 w-9 place-items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/mark.svg" alt="" className="h-9 w-9" />
            </span>
            <span>
              <span className="wordmark block text-[0.72rem] leading-none">Miraveil</span>
              <span className="mt-1 block text-[0.57rem] tracking-[0.18em] text-[#5f6074] uppercase">after dark</span>
            </span>
          </Link>

          <nav aria-label="Main">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                <div className="nav-group-label">{group.label}</div>
                {group.items.map((item) => (
                  <ActiveLink key={item.href} {...item} active={best === item.href} />
                ))}
              </div>
            ))}
          </nav>

          <div className="mt-8 px-1">
            <div className="panel p-3.5">
              <div className="flex items-center justify-between">
                <span className="tag">Creator Studio</span>
                <span className="text-[0.7rem] text-[#c9c9d8]">Open</span>
              </div>
              <p className="mt-2 text-[0.73rem] leading-relaxed text-[#9292a6]">
                Make your own manga, edits and wallpapers. Your work saves to your account.
              </p>
              <Link href="/studio/manga" className="btn btn-sm mt-3 w-full">
                Open Manga Studio <ArrowUpRight size={13} />
              </Link>
            </div>
            <div className="mt-4 flex items-center justify-between px-2 text-[0.65rem] text-[#55566a]">
              <span>v0.2</span>
              <span>© Miraveil</span>
            </div>
          </div>
        </aside>

        <div className="main-col">
          <header className="topbar">
            <button className="icon-btn lg:hidden" aria-label="Open menu" onClick={() => setDrawer(true)}>
              <Menu size={18} />
            </button>
            <Link href="/" className="flex items-center gap-2 lg:hidden">
              <span className="wordmark text-[0.7rem]">Miraveil</span>
            </Link>

            <button
              onClick={() => setSearch(true)}
              className="ml-auto flex min-w-0 flex-1 items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-2 text-left text-[0.78rem] text-[#8b8b9e] transition-colors hover:border-white/20 hover:text-white sm:max-w-sm"
            >
              <Search size={15} />
              <span className="truncate">Search anime, manga, creators, wallpapers…</span>
              <kbd className="ml-auto hidden rounded border border-white/10 px-1.5 py-0.5 text-[0.6rem] text-[#6f7083] sm:block">
                ⌘K
              </kbd>
            </button>

            <div className="ml-auto flex items-center gap-2.5">
              {user ? (
                <>
                  <NotificationBell />
                  {user.role === "owner" ? (
                    <Link href="/admin" className="chip chip-accent" data-testid="admin-link">
                      Admin
                    </Link>
                  ) : null}
                  <Link href={`/u/${user.handle}`} className="hidden items-center gap-2 text-[0.78rem] text-[#c9c9d8] sm:flex">
                    {avatar}
                    <span className="max-w-[110px] truncate">{user.displayName}</span>
                  </Link>
                </>
              ) : (
                <>
                  <Link href="/login" className="btn btn-sm hidden sm:inline-flex">
                    Sign in
                  </Link>
                  <Link href="/signup" className="btn btn-primary btn-sm">
                    Join
                  </Link>
                </>
              )}
            </div>
          </header>

          <main className="page">{children}</main>
          {pathname !== "/" && !pathname.startsWith("/admin") ? (
            <footer className="site-footer" data-testid="site-footer">
              <div className="site-footer-inner">
                <span>© {new Date().getFullYear()} Miraveil · Your world after dark.</span>
                <Link href="/download" className="text-[0.7rem] text-[#8b8b9e] underline decoration-white/15 underline-offset-4 hover:text-white">
                  Download
                </Link>
                <MemberCounter initial={initialMembers} />
              </div>
            </footer>
          ) : null}
        </div>
      </div>

      <nav className="mobile-tabs" aria-label="Mobile">
        {MOBILE_NAV.map((item) => {
          const Icon = ICONS[item.icon];
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex flex-col items-center gap-1 rounded-xl py-1.5 text-[0.6rem]"
              style={{ color: active ? "white" : "#7c7d90" }}
            >
              <span
                className="grid h-8 w-12 place-items-center rounded-full transition-colors"
                style={{ background: active ? "color-mix(in srgb, var(--t-accent) 22%, transparent)" : "transparent" }}
              >
                <Icon size={18} strokeWidth={1.8} />
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      {drawer && (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <button className="absolute inset-0 bg-black/70 backdrop-blur-sm" aria-label="Close menu" onClick={() => setDrawer(false)} />
          <div className="relative flex h-full w-[86%] max-w-xs flex-col overflow-y-auto border-r border-white/10 bg-[#08090f] p-4">
            <div className="flex items-center justify-between px-1 pb-3">
              <span className="wordmark text-[0.72rem]">Miraveil</span>
              <button className="icon-btn" onClick={() => setDrawer(false)} aria-label="Close menu">
                <X size={17} />
              </button>
            </div>
            <nav>
              {NAV_GROUPS.map((group) => (
                <div key={group.label}>
                  <div className="nav-group-label">{group.label}</div>
                  {group.items.map((item) => (
                    <ActiveLink key={item.href} {...item} active={best === item.href} onClick={() => setDrawer(false)} />
                  ))}
                </div>
              ))}
            </nav>
            <div className="mt-auto pt-6">
              {user ? (
                <Link href={`/u/${user.handle}`} className="flex items-center gap-2.5 rounded-xl border border-white/10 p-3">
                  {avatar}
                  <span className="text-sm">{user.displayName}</span>
                </Link>
              ) : (
                <Link href="/login" className="btn btn-primary w-full">
                  Sign in
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      <SearchDialog open={search} onClose={() => setSearch(false)} />
    </>
  );
}
