"use client";

import { useEffect, useState } from "react";
import { Activity, BookOpen, Play, Radio, Users } from "lucide-react";
import type { ActivityTotals } from "@/lib/activity";

const TILES = [
  { key: "users", label: "Total users", icon: Users },
  { key: "plays", label: "Total plays", icon: Play },
  { key: "pagesRead", label: "Pages read", icon: BookOpen },
] as const;

export default function LiveActivityPanel({ initial }: { initial: ActivityTotals }) {
  const [totals, setTotals] = useState(initial);
  const [stale, setStale] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/admin/live", { cache: "no-store" });
        if (!response.ok) throw new Error("poll failed");
        const next = (await response.json()) as ActivityTotals;
        if (active) {
          setTotals(next);
          setStale(false);
        }
      } catch {
        if (active) setStale(true);
      }
    }
    const timer = setInterval(load, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <section className="panel p-5 sm:col-span-2" data-testid="live-activity">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="eyebrow flex items-center gap-1.5"><Radio size={11} /> Live activity</p>
          <h2 className="display mt-1 text-2xl">The real count.</h2>
          <p className="mt-1 text-[0.68rem] text-[#71728a]">
            Read from Postgres. No cap, no hardcoded number. Refreshes every 5 seconds.
          </p>
        </div>
        <span className={`chip ${stale ? "text-amber-200" : "chip-accent"}`}>
          <span className={`mr-1 inline-block h-1.5 w-1.5 rounded-full ${stale ? "bg-amber-300" : "animate-pulse bg-emerald-300"}`} />
          {stale ? "Reconnecting" : "Live"}
        </span>
      </div>
      <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
        {TILES.map((tile) => {
          const Icon = tile.icon;
          return (
            <div key={tile.key} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
              <Icon size={14} className="text-[color:var(--t-accent-2)]" />
              <p className="display mt-2 text-3xl tabular-nums" data-testid={`live-${tile.key}`}>
                {totals[tile.key].toLocaleString("en-GB")}
              </p>
              <p className="text-[0.64rem] text-[#8b8b9e]">{tile.label}</p>
            </div>
          );
        })}
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-[0.6rem] text-[#61627a]">
        <Activity size={10} /> Last database read {new Date(totals.updatedAt).toLocaleTimeString("en-GB")}
      </p>
    </section>
  );
}
