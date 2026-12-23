"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { DownloadCloud, Megaphone, X } from "lucide-react";

type UpdateInfo = {
  latest: string;
  entries: { version: string; title: string; summary: string; features: string[]; date: string }[];
};

const SEEN_KEY = "miraveil.updates.seen";
const SNOOZE_KEY = "miraveil.updates.snooze";

/** Asks the visitor to install a new update when the update log has one. */
export default function UpdatePrompt() {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [install, setInstall] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const response = await fetch("/api/updates", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as UpdateInfo & { ok?: boolean };
        if (dead || !data?.latest || !Array.isArray(data.entries)) return;
        let seen: string | null = null;
        let snoozed: string | null = null;
        try {
          seen = localStorage.getItem(SEEN_KEY);
          snoozed = sessionStorage.getItem(SNOOZE_KEY);
        } catch {
          /* storage blocked: show the prompt each visit */
        }
        if (seen !== data.latest && snoozed !== data.latest) {
          setInfo(data);
          window.dispatchEvent(new CustomEvent("miraveil:update-available", { detail: { version: data.latest } }));
        }
      } catch {
        /* offline or API down: no prompt */
      }
    })();
    const onInstalled = () => setInstall(false);
    window.addEventListener("miraveil:update-installed", onInstalled);
    return () => {
      dead = true;
      window.removeEventListener("miraveil:update-installed", onInstalled);
    };
  }, []);

  const later = useCallback(() => {
    if (!info) return;
    try {
      sessionStorage.setItem(SNOOZE_KEY, info.latest);
    } catch {
      /* ignore */
    }
    setInfo(null);
  }, [info]);

  const apply = useCallback(() => {
    if (!info) return;
    setBusy(true);
    try {
      localStorage.setItem(SEEN_KEY, info.latest);
    } catch {
      /* ignore */
    }
    setInstall(true);
    window.dispatchEvent(new CustomEvent("miraveil:update-installed", { detail: { version: info.latest } }));
    window.setTimeout(() => {
      window.location.reload();
    }, 500);
  }, [info]);

  if (!info) return null;
  const latest = info.entries[0];
  if (!latest) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center p-3 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Miraveil update available">
      <button type="button" className="absolute inset-0 bg-black/70 backdrop-blur-md" aria-label="Close update prompt" onClick={later} />
      <div className="panel sheet-enter relative w-full max-w-lg overflow-hidden p-5 shadow-[0_30px_90px_rgba(0,0,0,0.65)]" data-testid="update-prompt">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="chip chip-accent">
              <Megaphone size={11} /> Update available · v{info.latest}
            </span>
            <h2 className="display mt-2 text-xl leading-tight sm:text-2xl">{latest.title}</h2>
            <p className="mt-1 text-[0.68rem] text-[#8b8b9e]">{latest.date} · new from this computer</p>
          </div>
          <button type="button" className="icon-btn h-8 w-8" aria-label="Close" onClick={later}>
            <X size={14} />
          </button>
        </div>
        <p className="mt-3 text-[0.8rem] leading-relaxed text-[#c2c2d4]">{latest.summary}</p>
        <ul className="mt-3 max-h-[34vh] space-y-1.5 overflow-y-auto pr-1">
          {latest.features.slice(0, 6).map((feature) => (
            <li key={feature} className="flex items-start gap-2 text-[0.74rem] leading-relaxed text-[#c9c9d8]">
              <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[color:var(--t-accent-2)]" />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[0.76rem] text-[#a6a6b8]">Do you want to update to v{info.latest} now?</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-primary" onClick={apply} disabled={busy} data-testid="update-prompt-install">
            <DownloadCloud size={14} /> {install ? "Updating…" : "Update now"}
          </button>
          <button type="button" className="btn" onClick={later} data-testid="update-prompt-later">
            Later
          </button>
          <Link href="/updates" className="ml-auto text-[0.72rem] text-[#a6a6b8] underline decoration-white/15 underline-offset-4 hover:text-white" onClick={later}>
            What changed?
          </Link>
        </div>
      </div>
    </div>
  );
}
