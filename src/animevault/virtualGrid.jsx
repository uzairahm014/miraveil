import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";

/* ---------------------------------------------------------------------- */
/* Performance helpers                                                     */
/*                                                                         */
/* These utilities exist purely to keep the DOM + media footprint small.   */
/* They never filter, sample or drop records — the full dataset is always  */
/* passed through, only the *rendered window* is reduced.                  */
/* ---------------------------------------------------------------------- */

/** True once the element is within `rootMargin` of the viewport. */
export function useNearViewport(ref, { rootMargin = "300px", once = false } = {}) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setNear(true);
      return undefined;
    }
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNear(true);
          if (once) obs.disconnect();
        } else if (!once) {
          setNear(false);
        }
      },
      { rootMargin }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [ref, rootMargin, once]);
  return near;
}

function useColumnCount(breakpoints) {
  const read = () => {
    if (typeof window === "undefined") return breakpoints.base;
    const w = window.innerWidth;
    if (w >= 1024) return breakpoints.lg;
    if (w >= 640) return breakpoints.sm;
    return breakpoints.base;
  };
  const [cols, setCols] = useState(read);
  useEffect(() => {
    const onResize = () => setCols(read());
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [breakpoints.base, breakpoints.sm, breakpoints.lg]);
  return cols;
}

/**
 * Windowed grid. Renders only the visible rows (plus a small overscan
 * buffer) while keeping every record in `items` for search/filtering.
 *
 * The row markup reuses the caller's grid classes so cards look and behave
 * exactly as before.
 */
export function VirtualGrid({
  items,
  renderItem,
  rowClassName,
  columns = { base: 2, sm: 3, lg: 4 },
  estimateRowHeight = 340,
  overscan = 2,
  gap = 20,
}) {
  const parentRef = useRef(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  const cols = useColumnCount(columns);
  const rowCount = Math.ceil(items.length / cols);

  useLayoutEffect(() => {
    const node = parentRef.current;
    if (!node) return undefined;
    const measure = () => setScrollMargin(node.getBoundingClientRect().top + window.scrollY);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const virtualizer = useWindowVirtualizer({
    count: rowCount,
    estimateSize: () => estimateRowHeight + gap,
    overscan,
    scrollMargin,
  });

  const virtualRows = virtualizer.getVirtualItems();

  return (
    <div ref={parentRef} style={{ position: "relative", height: virtualizer.getTotalSize() }}>
      {virtualRows.map((virtualRow) => {
        const start = virtualRow.index * cols;
        const rowItems = items.slice(start, start + cols);
        return (
          <div
            key={virtualRow.key}
            data-index={virtualRow.index}
            ref={virtualizer.measureElement}
            className={rowClassName}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              transform: `translateY(${virtualRow.start - virtualizer.options.scrollMargin}px)`,
              paddingBottom: gap,
            }}
          >
            {rowItems.map((item, i) => renderItem(item, start + i))}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Mounts its children only when the placeholder is close to the viewport.
 * Used for horizontally scrolling carousels, where the full row stays in the
 * DOM but off-screen cards never build images/videos.
 */
export function LazyMount({ children, className, style, rootMargin = "400px" }) {
  const ref = useRef(null);
  const near = useNearViewport(ref, { rootMargin, once: false });
  return (
    <div ref={ref} className={className} style={style}>
      {near ? children : null}
    </div>
  );
}
