"use client";

import { useEffect, useState } from "react";
import { Check, DownloadCloud, Megaphone, RefreshCw, Sparkles } from "lucide-react";
import type { UpdateLog } from "@/lib/updates";

const SEEN_KEY = "miraveil.updates.seen";

export default function UpdatesClient({ log }: { log: UpdateLog }) {
  const [seen, setSeen] = useState<string | null>(null);
  const [justUpdated, setJustUpdated] = useState(false);

  useEffect(() => {
    try {
      setSeen(localStorage.getItem(SEEN_KEY));
    } catch {
      setSeen(null);
    }
  }, []);

  const latest = log.entries[0];
  const hasUpdate = seen !== log.latest;

  function install() {
    try {
      localStorage.setItem(SEEN_KEY, log.latest);
    } catch {
      /* storage blocked: the update is applied for this page anyway */
    }
    setSeen(log.latest);
    setJustUpdated(true);
    window.dispatchEvent(new CustomEvent("miraveil:update-installed", { detail: { version: log.latest } }));
    window.setTimeout(() => {
      if (typeof window !== "undefined") window.location.reload();
    }, 300);
  }

  function dismiss() {
    try {
      sessionStorage.setItem("miraveil.updates.snooze", log.latest);
    } catch {
      /* ignore */
    }
    setSeen(log.latest);
  }

  return (
    <div className="mx-auto max-w-4xl pb-14">
      <div className="pt-6">
        <p className="eyebrow flex items-center gap-2">
          <Megaphone size={12} /> Update centre
        </p>
        <h1 className="display mt-3 text-4xl sm:text-5xl">Updates</h1>
        <p className="mt-3 max-w-2xl text-[0.86rem] leading-relaxed text-[#a6a6b8]">
          This page is linked to the computer that builds Miraveil and to the build chat. Every time the site changes,
          the newest update appears here and the site asks if you want to install it.
        </p>
      </div>

      {latest && (
        <section className="panel mt-6 overflow-hidden p-5 sm:p-6" data-testid="latest-update">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="chip chip-accent">
                <Sparkles size={11} /> Latest · v{latest.version}
              </span>
              <h2 className="display mt-2 text-2xl sm:text-3xl">{latest.title}</h2>
              <p className="mt-1 text-[0.7rem] text-[#8b8b9e]">
                {latest.date} · {latest.source ?? "This computer"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {hasUpdate ? (
                <>
                  <button type="button" className="btn btn-primary" onClick={install} data-testid="update-install">
                    <DownloadCloud size={14} /> Update now
                  </button>
                  <button type="button" className="btn btn-sm" onClick={dismiss} data-testid="update-later">
                    Later
                  </button>
                </>
              ) : (
                <span className="chip" data-testid="update-installed">
                  <Check size={11} /> Installed
                </span>
              )}
            </div>
          </div>
          <p className="mt-3 text-[0.84rem] leading-relaxed text-[#c2c2d4]">{latest.summary}</p>
          <ul className="mt-4 space-y-2">
            {latest.features.map((feature) => (
              <li key={feature} className="flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 text-[0.8rem] leading-relaxed text-[#d4d4e2]">
                <Check size={14} className="mt-0.5 shrink-0 text-[color:var(--t-accent-2)]" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
          {justUpdated && (
            <p className="mt-3 flex items-center gap-2 text-[0.74rem] text-[#34d399]" role="status">
              <RefreshCw size={12} className="animate-spin" /> Update installed. Reloading to apply it…
            </p>
          )}
          {hasUpdate && (
            <p className="mt-3 text-[0.68rem] leading-relaxed text-[#71728a]">
              This site does not guess your version. Press Update now to mark this update as installed and reload the site
              with the new files. Desktop and mobile apps get the same notice from the same update log.
            </p>
          )}
        </section>
      )}

      <section className="mt-8">
        <div className="section-head">
          <h2>Update history</h2>
          <span className="text-[0.68rem] text-[#61627a]">{log.entries.length} updates</span>
        </div>
        <div className="mt-3 space-y-3">
          {log.entries.slice(1).map((entry) => (
            <article key={entry.version} className="panel p-4 sm:p-5" data-testid="update-history-entry">
              <div className="flex flex-wrap items-center gap-2">
                <span className="tag">v{entry.version}</span>
                <span className="text-[0.66rem] text-[#71728a]">{entry.date}</span>
              </div>
              <h3 className="mt-2 text-[0.95rem] font-semibold text-white">{entry.title}</h3>
              <p className="mt-1 text-[0.78rem] leading-relaxed text-[#a6a6b8]">{entry.summary}</p>
              <ul className="mt-2.5 space-y-1">
                {entry.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-[0.74rem] leading-relaxed text-[#b9b9c9]">
                    <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[color:var(--t-accent-2)]" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
