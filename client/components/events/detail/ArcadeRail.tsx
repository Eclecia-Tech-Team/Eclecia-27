"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * The arcade of sibling events. On phones it is a swipeable row, so it shows that there is more:
 * the edges fade where niches run off screen, and under it a hairline track per event
 * (the lit ones are in view). On wider screens the niches wrap and none of this shows.
 */
export function ArcadeRail({ count, children }: { count: number; children: ReactNode }) {
  const ref = useRef<HTMLUListElement>(null);
  const [state, setState] = useState({ start: false, end: false, scrolls: false, seen: [] as boolean[] });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const seen = Array.from(el.children, (li) => {
      const r = li.getBoundingClientRect();
      const mid = r.left + r.width / 2;
      return mid > box.left && mid < box.right;
    });
    setState({
      scrolls: el.scrollWidth > el.clientWidth + 2,
      start: el.scrollLeft > 4,
      end: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
      seen,
    });
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.addEventListener("scroll", measure, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [measure]);

  const to = (i: number) => (ref.current?.children[i] as HTMLElement | undefined)?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });

  return (
    <div className="ev-rail" data-start={state.start ? "" : undefined} data-end={state.end ? "" : undefined}>
      <ul ref={ref} className="ev-arcade" role="list">
        {children}
      </ul>
      {state.scrolls && (
        <div className="ev-rail-nav" aria-hidden>
          <div className="ev-rail-dots">
            {Array.from({ length: count }, (_, i) => (
              <button key={i} type="button" tabIndex={-1} className="ev-rail-dot" data-on={state.seen[i] ? "" : undefined} onClick={() => to(i)} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
