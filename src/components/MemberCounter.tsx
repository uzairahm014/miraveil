"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Users } from "lucide-react";

type Growth = {
  count: number;
  milestone: number;
  remaining: number;
  percent: number;
  phase: "free" | "premium";
  premiumEnabled: boolean;
  premiumFeatures?: { id: string; label: string; freeAfterLaunch: string }[];
};

export default function MemberCounter({
  initial,
  compact = false,
}: {
  initial: Growth;
  compact?: boolean;
}) {
  const [growth, setGrowth] = useState(initial);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch("/api/growth", { cache: "no-store" });
        if (res.ok && active) setGrowth((await res.json()) as Growth);
      } catch {
        /* the counter keeps the last real value */
      }
    }
    const timer = setInterval(load, 45_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const pct = Math.max(0.4, growth.percent);

  if (compact) {
    return (
      <span className="chip" title={`${growth.count.toLocaleString("en-GB")} members`}>
        <Users size={11} /> {growth.count.toLocaleString("en-GB")} members · {growth.premiumEnabled ? "post-launch" : "free until 100k"}
      </span>
    );
  }

  return (
    <div className="panel w-full max-w-sm p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 text-[0.68rem] uppercase tracking-[0.18em] text-[#8b8b9e]">
          <Users size={12} /> Members
        </span>
        <span className="text-[0.68rem] text-[#8b8b9e]">
          {growth.premiumEnabled ? "Milestone reached" : `${growth.percent}% of 100,000`}
        </span>
      </div>
      <div className="mt-2 flex items-end gap-2">
        <span className="display text-3xl tabular-nums">{growth.count.toLocaleString("en-GB")}</span>
        <span className="pb-1 text-[0.7rem] text-[#8b8b9e]">
          {growth.remaining > 0 ? `${growth.remaining.toLocaleString("en-GB")} to go` : "milestone reached"}
        </span>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full transition-[width] duration-700"
          style={{
            width: `${pct}%`,
            background: "linear-gradient(90deg, var(--t-accent), var(--t-accent-2))",
            boxShadow: "0 0 16px color-mix(in srgb, var(--t-accent) 55%, transparent)",
          }}
        />
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <p className="text-[0.66rem] leading-relaxed text-[#8b8b9e]">
          {growth.premiumEnabled
            ? "Post-launch phase active. Founding members keep full access. Nobody is charged without checkout."
            : "Every feature is free. At 100,000 members the launch phase changes. Nothing is charged automatically."}
        </p>
        <Link href="/pricing" className="shrink-0 text-[0.66rem] text-[color:var(--t-accent-2)] hover:underline">
          Details
        </Link>
      </div>
    </div>
  );
}
