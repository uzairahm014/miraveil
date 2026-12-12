"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { isPublicPage } from "@/lib/public-paths";

const REF_KEY = "miraveil_ref";

/** First-party page counter. No cookies, no third-party scripts. */
export default function AnalyticsBeacon() {
  const pathname = usePathname();
  const sent = useRef("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.navigator.doNotTrack === "1" || (window as { doNotTrack?: string }).doNotTrack === "1") return;
    // Only public, indexable pages are counted. Private app pages are not.
    if (!isPublicPage(pathname)) return;
    if (sent.current === pathname) return;
    sent.current = pathname;

    let ref = "";
    try {
      const fromUrl = new URLSearchParams(window.location.search).get("ref");
      if (fromUrl) {
        ref = fromUrl.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
        if (ref) window.localStorage.setItem(REF_KEY, ref);
      } else {
        ref = window.localStorage.getItem(REF_KEY) ?? "";
      }
    } catch {
      ref = "";
    }

    void fetch("/api/growth/visit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: pathname, referrer: document.referrer, ref }),
      keepalive: true,
    }).catch(() => undefined);
  }, [pathname]);

  return null;
}
