"use client";

import type { ActivityKind } from "./activity";

/** Sends a small event without blocking the player or the reader. */
export function recordActivity(kind: ActivityKind, ref: string) {
  void fetch("/api/activity", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind, ref }),
    keepalive: true,
  }).catch(() => undefined);
}
