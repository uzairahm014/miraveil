"use client";

import { Users } from "lucide-react";
import { useEffect, useState } from "react";

function formatMembers(count: number): string {
  return new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 }).format(count);
}

export default function MemberCounter({
  initial,
  variant = "compact",
}: {
  initial: number | null;
  variant?: "compact" | "hero";
}) {
  const [count, setCount] = useState<number | null>(() =>
    typeof initial === "number" && Number.isFinite(initial) && initial >= 0 ? Math.trunc(initial) : null,
  );

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    const read = async () => {
      try {
        const response = await fetch("/api/members", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { count?: unknown };
        const next = Number(data.count);
        if (!stopped && Number.isFinite(next) && next >= 0) {
          setCount((current) => (current === Math.trunc(next) ? current : Math.trunc(next)));
        }
      } catch {
        // Keep the last real number. The next poll retries.
      }
    };

    void read();
    timer = setInterval(() => {
      if (document.visibilityState === "visible") void read();
    }, 3000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void read();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stopped = true;
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const value = count === null ? "—" : formatMembers(count);
  const label = count === null ? "member count unavailable" : count === 1 ? "joined member" : "joined members";
  const body = (
    <>
      <Users size={variant === "hero" ? 12 : 11} aria-hidden />
      <span className="member-counter-value">{value}</span>
      <span className="member-counter-label">{label}</span>
    </>
  );

  return (
    <span
      className={variant === "hero" ? "chip chip-accent member-counter member-counter-hero" : "member-counter"}
      data-testid="member-counter"
      data-count={count ?? undefined}
      aria-live="polite"
      aria-label={`${value} ${label}`}
    >
      {body}
    </span>
  );
}
