"use client";

import { useEffect, useRef } from "react";
import type { SceneId } from "@/lib/scene-themes";

/**
 * Six canvas scenes. No image or video assets, so every theme is a few KB of
 * code. The loop stops completely while the tab is hidden and skips drawing
 * while the canvas is off screen.
 */
export default function ThemeCanvas({ variant, className = "" }: { variant: SceneId; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = 1;
    let h = 1;
    let raf = 0;
    let running = true;
    let onScreen = true;
    let last = performance.now();
    let time = 0;
    let frames = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rand = (a: number, b: number) => a + Math.random() * (b - a);
    let items: Record<string, number>[] = [];
    let extra: Record<string, number>[] = [];
    let skyline: { x: number; w: number; h: number; lit: number[] }[] = [];

    const reset = () => {
      const area = Math.max(1, w * h);
      if (variant === "petals") {
        items = Array.from({ length: Math.round(Math.min(70, area / 4200)) }, () => ({
          x: rand(0, w), y: rand(0, h), r: rand(2.4, 5.6), vy: rand(14, 34), vx: rand(-9, 9),
          rot: rand(0, 6.3), vr: rand(-1.6, 1.6), ph: rand(0, 6.3),
        }));
      } else if (variant === "rain") {
        items = Array.from({ length: Math.round(Math.min(150, area / 2600)) }, () => ({
          x: rand(0, w), y: rand(0, h), len: rand(8, 22), speed: rand(260, 520), a: rand(0.08, 0.3),
        }));
        extra = Array.from({ length: 16 }, () => ({ x: rand(0, w), y: rand(0, h), r: rand(2, 6), life: rand(0, 1), speed: rand(0.05, 0.16) }));
      } else if (variant === "neon") {
        skyline = [];
        let x = 0;
        while (x < w + 80) {
          const bw = rand(18, 54);
          const bh = rand(h * 0.18, h * 0.62);
          skyline.push({ x, w: bw, h: bh, lit: Array.from({ length: Math.round(bh / 9) }, () => (Math.random() > 0.55 ? 1 : 0)) });
          x += bw + rand(2, 10);
        }
        items = Array.from({ length: 5 }, () => ({ x: rand(0, w), y: rand(h * 0.6, h * 0.92), speed: rand(30, 110), hue: rand(170, 330) }));
      } else if (variant === "clouds") {
        items = Array.from({ length: 9 }, () => ({
          x: rand(-w * 0.2, w * 1.2), y: rand(h * 0.08, h * 0.82), r: rand(60, 190), speed: rand(3, 11), a: rand(0.05, 0.16),
        }));
      } else if (variant === "fireflies") {
        items = Array.from({ length: Math.round(Math.min(46, area / 9000)) }, () => ({
          x: rand(0, w), y: rand(0, h), r: rand(1, 2.6), vx: rand(-9, 9), vy: rand(-7, 7), ph: rand(0, 6.3),
        }));
      } else {
        items = Array.from({ length: Math.round(Math.min(160, area / 2500)) }, () => ({
          x: rand(0, w), y: rand(0, h), r: rand(0.8, 2.8), vy: rand(10, 30), sway: rand(4, 18), ph: rand(0, 6.3),
        }));
      }
    };

    const draw = (dt: number) => {
      time += dt;
      frames += 1;
      canvas.dataset.frames = String(frames);
      ctx.clearRect(0, 0, w, h);
      if (variant === "petals") {
        ctx.fillStyle = "#07060d";
        ctx.fillRect(0, 0, w, h);
        for (const p of items) {
          p.y += p.vy * dt; p.x += p.vx * dt + Math.sin(time + p.ph) * 9 * dt; p.rot += p.vr * dt;
          if (p.y > h + 10) { p.y = -10; p.x = rand(0, w); }
          if (p.x < -12) p.x = w + 10;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillStyle = "rgba(249,168,212,0.7)"; ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, 6.3); ctx.fill();
          ctx.restore();
        }
      } else if (variant === "rain") {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#071018"); bg.addColorStop(1, "#0b1620");
        ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
        for (const d of extra) {
          d.life += dt * d.speed; d.y += dt * 14;
          if (d.life > 1) { d.life = 0; d.x = rand(0, w); d.y = rand(0, h * 0.7); }
          ctx.fillStyle = `rgba(180,230,255,${0.05 + d.life * 0.18})`;
          ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 6.3); ctx.fill();
          ctx.fillStyle = `rgba(180,230,255,${0.05 + d.life * 0.1})`;
          ctx.fillRect(d.x - 0.5, d.y, 1, 26 * d.life);
        }
        ctx.lineWidth = 1;
        for (const d of items) {
          d.y += d.speed * dt; if (d.y > h + 30) { d.y = -30; d.x = rand(0, w); }
          ctx.strokeStyle = `rgba(150,210,255,${d.a})`;
          ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 1.5, d.y + d.len); ctx.stroke();
        }
      } else if (variant === "neon") {
        ctx.fillStyle = "#05030f"; ctx.fillRect(0, 0, w, h);
        const glow = ctx.createLinearGradient(0, h * 0.35, 0, h);
        glow.addColorStop(0, "rgba(20,10,40,0)"); glow.addColorStop(1, "rgba(34,211,238,0.18)");
        ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
        const pan = (time * 16) % (w + 80);
        for (let pass = 0; pass < 2; pass += 1) {
          for (const b of skyline) {
            const x = b.x - pan + (pass ? w + 80 : 0);
            if (x > w + 60 || x + b.w < -10) continue;
            ctx.fillStyle = "#0b0a1e"; ctx.fillRect(x, h - b.h, b.w, b.h);
            ctx.fillStyle = "rgba(34,211,238,0.55)"; ctx.fillRect(x, h - b.h, b.w, 1.5);
            for (let i = 0; i < b.lit.length; i += 1) {
              if (!b.lit[i]) continue;
              ctx.fillStyle = Math.random() > 0.02 ? "rgba(249,168,212,0.5)" : "rgba(34,211,238,0.9)";
              ctx.fillRect(x + 4 + (i % 3) * 9, h - b.h + 6 + i * 9, 4, 3);
            }
          }
        }
        for (const car of items) {
          car.x += car.speed * dt; if (car.x > w + 20) car.x = -20;
          ctx.fillStyle = `hsla(${car.hue},90%,65%,0.85)`; ctx.fillRect(car.x, car.y, 14, 2);
        }
      } else if (variant === "clouds") {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#070b1a"); bg.addColorStop(1, "#120a1c");
        ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
        for (const c of items) {
          c.x += c.speed * dt; if (c.x - c.r > w) c.x = -c.r;
          const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.r);
          g.addColorStop(0, `rgba(165,180,252,${c.a})`); g.addColorStop(1, "rgba(165,180,252,0)");
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, 6.3); ctx.fill();
        }
      } else if (variant === "fireflies") {
        ctx.fillStyle = "#060604"; ctx.fillRect(0, 0, w, h);
        for (const f of items) {
          f.x += f.vx * dt + Math.sin(time * 0.7 + f.ph) * 5 * dt;
          f.y += f.vy * dt + Math.cos(time * 0.55 + f.ph) * 4 * dt;
          if (f.x < -10) f.x = w + 8; if (f.x > w + 10) f.x = -8;
          if (f.y < -10) f.y = h + 8; if (f.y > h + 10) f.y = -8;
          const a = 0.25 + 0.75 * Math.abs(Math.sin(time * 0.9 + f.ph));
          const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 9);
          g.addColorStop(0, `rgba(251,191,36,${0.85 * a})`); g.addColorStop(1, "rgba(251,191,36,0)");
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 9, 0, 6.3); ctx.fill();
        }
      } else {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#0a0f1c"); bg.addColorStop(1, "#121a2b");
        ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
        for (const s of items) {
          s.y += s.vy * dt; s.x += Math.sin(time * 0.5 + s.ph) * s.sway * dt;
          if (s.y > h + 4) { s.y = -4; s.x = rand(0, w); }
          ctx.fillStyle = "rgba(226,232,240,0.82)"; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.3); ctx.fill();
        }
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (onScreen) draw(dt);
      raf = requestAnimationFrame(frame);
    };

    const resize = () => {
      const box = canvas.getBoundingClientRect();
      w = Math.max(1, box.width); h = Math.max(1, box.height);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      reset();
    };

    const observer = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; }, { threshold: 0.02 });
    observer.observe(canvas);
    const sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(canvas);
    const onVisibility = () => {
      if (document.hidden) { running = false; cancelAnimationFrame(raf); }
      else if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
    };
    document.addEventListener("visibilitychange", onVisibility);
    resize();
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect(); sizeObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [variant]);

  return <canvas ref={ref} data-scene={variant} aria-hidden className={className} style={{ display: "block", width: "100%", height: "100%" }} />;
}
