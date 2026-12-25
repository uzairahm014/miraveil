"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu, Search, X, ArrowUpRight, Sparkles, Megaphone, DownloadCloud, Check } from "lucide-react";
import { NAV_GROUPS, MOBILE_NAV } from "@/lib/brand";
import { ICONS } from "@/lib/nav-icons";
import type { PublicUser } from "@/lib/types";
import SearchDialog from "./SearchDialog";
import NotificationBell from "./NotificationBell";
import MemberCounter from "./MemberCounter";
import UpdatePrompt from "./UpdatePrompt";

function ActiveLink({
  href,
  label,
  icon,
  active,
  onClick,
  badge,
}: {
  href: string;
  label: string;
  icon: string;
  active: boolean;
  onClick?: () => void;
  badge?: boolean | string;
}) {
  const Icon = ICONS[icon] ?? ICONS.Home;
  return (
    <Link href={href} className="nav-link" data-active={active} onClick={onClick}>
      <Icon size={16} strokeWidth={1.8} />
      <span>{label}</span>
      {badge ? (
        <span
          className="ml-auto inline-flex items-center gap-1 rounded-full border border-[color:color-mix(in_srgb,var(--t-accent-2)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--t-accent-2)_16%,transparent)] px-1.5 py-0.5 text-[0.52rem] font-semibold uppercase tracking-[0.1em] text-[color:color-mix(in_srgb,var(--t-accent-2)_72%,white)]"
          data-testid={typeof badge === "string" ? "nav-soon-badge" : "update-badge"}
        >
          {typeof badge === "string" ? badge : "New"}
        </span>
      ) : null}
    </Link>
  );
}

function BrandLockup({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="group flex items-center gap-2.5" aria-label="Miraveil home">
      <span className="brand-tile transition-transform duration-300 group-hover:scale-105">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/mark.svg" alt="" />
      </span>
      {!compact && (
        <span className="min-w-0">
          <span className="wordmark block text-[0.74rem] leading-none text-white">Miraveil</span>
          <span className="mt-1.5 flex items-center gap-1.5 text-[0.55rem] font-medium uppercase tracking-[0.22em] text-[#a9a9c0]">
            <span className="inline-block h-1 w-1 rounded-full bg-[color:var(--t-accent-2)] shadow-[0_0_8px_var(--t-accent-2)]" />
            after dark
          </span>
        </span>
      )}
    </Link>
  );
}

export default function Shell({
  user: initialUser,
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
  const drawerRef = useRef<HTMLDivElement>(null);
  // Static pages (about, terms, privacy, aetherveil) render the Shell with no user at build time.
  // Ask the server once on mount so a signed-in header does not show Sign in / Join.
  const [user, setUser] = useState<PublicUser | null>(initialUser);
  useEffect(() => {
    setUser(initialUser);
    if (initialUser) return;
    let dead = false;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { user?: PublicUser | null } | null) => {
        if (!dead && data?.user) setUser(data.user);
      })
      .catch(() => undefined);
    return () => {
      dead = true;
    };
  }, [initialUser]);

  const allHrefs = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.href));
  const best = allHrefs
    .filter((href) => pathname === href || (href !== "/" && pathname.startsWith(href + "/")))
    .sort((a, b) => b.length - a.length)[0] ?? (pathname === "/" ? "/" : null);

  useEffect(() => {
    setDrawer(false);
    setSearch(false);
  }, [pathname]);

  const [hasUpdate, setHasUpdate] = useState(false);
  const [updateCard, setUpdateCard] = useState<{ version: string; title: string; date: string } | null>(null);
  const [updateResolved, setUpdateResolved] = useState(false);
  useEffect(() => {
    let dead = false;
    const check = async () => {
      try {
        const response = await fetch("/api/updates", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { latest?: string; entries?: { version: string; title: string; date: string }[] };
        let seen: string | null = null;
        try {
          seen = localStorage.getItem("miraveil.updates.seen");
        } catch {
          seen = null;
        }
        if (dead || !data.latest) return;
        setHasUpdate(seen !== data.latest);
        const top = data.entries?.find((entry) => entry.version === data.latest) ?? data.entries?.[0];
        if (top) setUpdateCard({ version: data.latest, title: top.title, date: top.date });
      } catch {
        /* the card stays in its checking state and offers the Updates tab */
      } finally {
        // Only claim "Up to date" after the update log has answered.
        if (!dead) setUpdateResolved(true);
      }
    };
    void check();
    const onInstalled = () => setHasUpdate(false);
    window.addEventListener("miraveil:update-installed", onInstalled);
    return () => {
      dead = true;
      window.removeEventListener("miraveil:update-installed", onInstalled);
    };
  }, [pathname]);

  const installUpdate = () => {
    const version = updateCard?.version;
    if (!version) return;
    try {
      localStorage.setItem("miraveil.updates.seen", version);
    } catch {
      /* storage blocked: reload still applies the update */
    }
    setHasUpdate(false);
    window.dispatchEvent(new CustomEvent("miraveil:update-installed", { detail: { version } }));
    window.setTimeout(() => window.location.reload(), 350);
  };

  // Mobile drawer: lock page scroll, move focus into the panel, keep Tab inside
  // it (it is a modal dialog) and return focus to the menu button on close.
  useEffect(() => {
    if (!drawer) return;
    const panel = drawerRef.current;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    const focusables = () =>
      Array.from(
        panel?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? [],
      ).filter((el) => el.offsetParent !== null);
    focusables()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const inside = Boolean(active && panel?.contains(active));
      if (event.shiftKey) {
        if (!inside || active === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (!inside || active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown, true);
      previousFocus?.focus?.();
    };
  }, [drawer]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearch(true);
      }
      if (event.key === "Escape") {
        setSearch(false);
        setDrawer(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const avatar = user?.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={user.avatarUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
  ) : (
    <div
      className="flex h-8 w-8 items-center justify-center rounded-full text-[0.7rem] font-semibold text-[#06060c]"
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
          <div className="px-2 pb-4 pt-1">
            <BrandLockup />
          </div>

          <div className="mb-3 px-1">
            <div
              className="rounded-2xl border p-3"
              style={{
                borderColor: hasUpdate ? "color-mix(in srgb, var(--t-accent-2) 45%, transparent)" : "rgba(255,255,255,0.08)",
                background: hasUpdate ? "color-mix(in srgb, var(--t-accent-2) 9%, rgba(255,255,255,0.03))" : "rgba(255,255,255,0.03)",
              }}
              data-testid="sidebar-update"
              data-update-state={!updateResolved ? "checking" : hasUpdate ? "available" : updateCard ? "installed" : "unknown"}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="tag inline-flex items-center gap-1.5">
                  <Megaphone size={11} /> Latest update
                </span>
                <span className="text-[0.56rem] font-semibold uppercase tracking-[0.12em] text-[#a9a9c0]" data-testid="sidebar-update-version">
                  {updateCard ? `v${updateCard.version}` : updateResolved ? "" : "…"}
                </span>
              </div>
              <p className="mt-1.5 line-clamp-2 text-[0.7rem] font-semibold leading-snug text-white" data-testid="sidebar-update-title">
                {updateCard?.title ?? (updateResolved ? "Updates from this computer and chat" : "Checking for updates…")}
              </p>
              <p className="mt-0.5 text-[0.56rem] text-[#8e8fa6]">
                {updateCard ? `${updateCard.date} · this computer + chat` : updateResolved ? "Open the Updates tab to see changes." : "Asking this computer for the latest version."}
              </p>
              <div className="mt-2 flex items-center gap-1.5">
                {updateResolved && hasUpdate ? (
                  <button type="button" className="btn btn-sm flex-1 justify-center" onClick={installUpdate} data-testid="sidebar-update-install">
                    <DownloadCloud size={12} /> Update now
                  </button>
                ) : updateResolved && updateCard ? (
                  <span className="chip flex-1 justify-center text-[0.58rem]" data-testid="sidebar-update-installed">
                    <Check size={11} /> Up to date
                  </span>
                ) : (
                  <span className="chip flex-1 justify-center text-[0.58rem]">
                    {updateResolved ? "Open Updates" : "Checking…"}
                  </span>
                )}
                <Link href="/updates" className="btn btn-sm justify-center" data-testid="sidebar-update-link">
                  Details
                </Link>
              </div>
            </div>
          </div>

          <nav aria-label="Main">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                <div className="nav-group-label">{group.label}</div>
                {group.items.map((item) => (
                  <ActiveLink key={item.href} {...item} active={best === item.href} badge={item.href === "/updates" && hasUpdate ? true : item.href === "/aetherveil" ? "Soon" : undefined} />
                ))}
              </div>
            ))}
          </nav>

          <div className="mt-5 px-1">
            <div className="panel panel-hover overflow-hidden p-3.5" style={{ borderRadius: 18 }}>
              <div className="flex items-center justify-between">
                <span className="tag inline-flex items-center gap-1.5">
                  <Sparkles size={11} /> Creator Studio
                </span>
                <span className="rounded-full border border-[color:color-mix(in_srgb,var(--t-accent-2)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--t-accent-2)_14%,transparent)] px-2 py-0.5 text-[0.56rem] font-semibold uppercase tracking-[0.14em] text-[color:color-mix(in_srgb,var(--t-accent-2)_70%,white)]">
                  Open
                </span>
              </div>
              <p className="mt-2.5 text-[0.73rem] leading-relaxed text-[#b0b1c6]">
                Make your own manga, edits and wallpapers. Your work saves to your account.
              </p>
              <Link href="/studio/manga" className="btn btn-sm mt-3.5 w-full" style={{ borderRadius: 12 }}>
                Open Manga Studio <ArrowUpRight size={13} />
              </Link>
            </div>
            <div className="mt-4 flex items-center justify-between px-2 text-[0.62rem] text-[#8e8fa6]">
              <span>{updateCard ? `v${updateCard.version} · ` : ""}Miraveil</span>
              <span>© Miraveil</span>
            </div>
          </div>
        </aside>

        <div className="main-col">
          <header className="topbar">
            <button className="icon-btn lg:hidden" aria-label="Open menu" onClick={() => setDrawer(true)}>
              <Menu size={18} />
            </button>
            <div className="lg:hidden">
              <BrandLockup compact />
            </div>

            <button
              type="button"
              onClick={() => setSearch(true)}
              className="search-pill ml-auto sm:max-w-md lg:ml-0"
              aria-label="Search Miraveil"
            >
              <Search size={15} className="shrink-0" />
              <span className="truncate">Search anime, manga, creators, wallpapers…</span>
              <kbd className="ml-auto hidden rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[0.6rem] text-[#a9a9c0] sm:block">
                ⌘K
              </kbd>
            </button>

            <div className="ml-auto flex items-center gap-2 sm:gap-2.5">
              {user ? (
                <>
                  <NotificationBell />
                  {user.role === "owner" ? (
                    <Link href="/admin" className="chip chip-accent hidden sm:inline-flex" data-testid="admin-link">
                      Admin
                    </Link>
                  ) : null}
                  <Link
                    href={`/u/${user.handle}`}
                    className="hidden items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-3.5 text-[0.78rem] text-[#e2e2ee] transition-colors hover:border-white/25 hover:bg-white/[0.08] sm:flex"
                  >
                    <span className="rounded-full p-[1.5px]" style={{ background: "linear-gradient(135deg, var(--t-accent), var(--t-accent-2))" }}>
                      {avatar}
                    </span>
                    <span className="max-w-[110px] truncate font-medium">{user.displayName}</span>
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

          <main className="page" key={pathname}>
            <div className="page-enter">{children}</div>
          </main>
          {pathname !== "/" && !pathname.startsWith("/admin") ? (
            <footer className="site-footer" data-testid="site-footer">
              <div className="site-footer-inner">
                <span className="inline-flex items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/brand/mark.svg" alt="" className="h-5 w-5 opacity-80" />
                  © {new Date().getFullYear()} Miraveil · Your world after dark.
                </span>
                <Link
                  href="/download"
                  className="text-[0.7rem] text-[#b8b9ce] underline decoration-white/15 underline-offset-4 transition-colors hover:text-white"
                >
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
          const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href + "/"));
          return (
            <Link key={item.href} href={item.href} className="mobile-tab" data-active={active}>
              <span className="mobile-tab-icon">
                <Icon size={18} strokeWidth={1.9} />
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      {drawer && (
        <div className="fixed inset-0 z-[70] lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button
            type="button"
            className="absolute inset-0 bg-black/70 backdrop-blur-md"
            aria-label="Close menu"
            onClick={() => setDrawer(false)}
          />
          <div
            ref={drawerRef}
            tabIndex={-1}
            className="sheet-enter relative flex h-full w-[88%] max-w-[330px] flex-col overflow-y-auto border-r border-white/10 bg-[linear-gradient(170deg,rgba(17,18,30,0.98),rgba(6,7,13,0.99))] p-4 shadow-[24px_0_80px_rgba(0,0,0,0.6)]"
          >
            <div className="flex items-center justify-between px-1 pb-4 pt-1">
              <BrandLockup />
              <button type="button" className="icon-btn" onClick={() => setDrawer(false)} aria-label="Close menu">
                <X size={17} />
              </button>
            </div>
            <nav aria-label="Mobile main">
              {NAV_GROUPS.map((group) => (
                <div key={group.label}>
                  <div className="nav-group-label">{group.label}</div>
                  {group.items.map((item) => (
                    <ActiveLink key={item.href} {...item} active={best === item.href} onClick={() => setDrawer(false)} badge={item.href === "/updates" && hasUpdate ? true : item.href === "/aetherveil" ? "Soon" : undefined} />
                  ))}
                </div>
              ))}
            </nav>
            <div className="mt-auto pt-6">
              {user ? (
                <Link
                  href={`/u/${user.handle}`}
                  className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.04] p-3"
                  onClick={() => setDrawer(false)}
                >
                  {avatar}
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{user.displayName}</span>
                    <span className="block truncate text-[0.68rem] text-[#a9a9c0]">@{user.handle}</span>
                  </span>
                </Link>
              ) : (
                <Link href="/login" className="btn btn-primary w-full" onClick={() => setDrawer(false)}>
                  Sign in
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      <SearchDialog open={search} onClose={() => setSearch(false)} />
      <UpdatePrompt />
    </>
  );
}
