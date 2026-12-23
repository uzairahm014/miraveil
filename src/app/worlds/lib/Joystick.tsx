"use client";

import { useRef, useState } from "react";

/** Touch joystick used on phones: drag inside the ring to walk. */
export default function Joystick({ onMove }: { onMove: (x: number, y: number) => void }) {
  const baseRef = useRef<HTMLDivElement>(null);
  const pidRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const update = (ev: React.PointerEvent) => {
    const base = baseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const max = rect.width * 0.36;
    let dx = ev.clientX - cx;
    let dy = ev.clientY - cy;
    const len = Math.hypot(dx, dy);
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / max, -dy / max);
  };
  const end = (ev: React.PointerEvent) => {
    if (pidRef.current !== ev.pointerId) return;
    pidRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div
      ref={baseRef}
      className="mvw-stick"
      onPointerDown={(ev) => {
        pidRef.current = ev.pointerId;
        try {
          ev.currentTarget.setPointerCapture(ev.pointerId);
        } catch {
          /* ignore */
        }
        update(ev);
      }}
      onPointerMove={(ev) => {
        if (pidRef.current === ev.pointerId) update(ev);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      aria-label="Movement joystick"
    >
      <i style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}
