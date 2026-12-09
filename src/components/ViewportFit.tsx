"use client";

import { useEffect } from "react";

/**
 * Records the device class, viewport width and pixel density on the root
 * element. CSS and the editor use these values to fit small screens without
 * guessing from a user agent string.
 */
export default function ViewportFit() {
  useEffect(() => {
    const update = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const dpr = window.devicePixelRatio || 1;
      const device = width < 640 ? "phone" : width < 1024 ? "tablet" : "desktop";
      const root = document.documentElement;
      root.dataset.device = device;
      root.style.setProperty("--viewport-width", `${width}px`);
      root.style.setProperty("--viewport-height", `${height}px`);
      root.style.setProperty("--pixel-density", String(dpr));
    };
    update();
    window.addEventListener("resize", update, { passive: true });
    window.addEventListener("orientationchange", update, { passive: true });
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  return null;
}
