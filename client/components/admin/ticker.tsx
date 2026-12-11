"use client";

import { useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/* ---------- Figures that count to their value ---------- */

// Last value shown per screen and label, so a figure only moves when it has changed.
const seen = new Map<string, number>();
const still = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Shows `text` as given. When the number inside it differs from what this
 * figure last showed, it counts across instead of jumping. "₹1,200", "33%"
 * and "24" all work; anything without a number is left alone.
 */
export function Ticker({ text, id }: { text: string; id: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const key = `${usePathname()}|${id}`;

  useLayoutEffect(() => {
    const node = ref.current?.firstChild;
    const m = text.match(/^(\D*)(\d[\d,]*(?:\.\d+)?)([\s\S]*)$/);
    if (!node || !m) return;
    const to = Number(m[2].replace(/,/g, ""));
    const from = seen.get(key);
    seen.set(key, to);
    // First sight of a figure: just show it. Only a real change is worth watching.
    if (from === undefined || from === to || still()) return;
    const places = m[2].includes(".") ? m[2].split(".")[1].length : 0;
    const show = (v: number) => `${m[1]}${v.toLocaleString("en-IN", { minimumFractionDigits: places, maximumFractionDigits: places })}${m[3]}`;
    const ms = Math.min(900, 380 + Math.abs(to - from) * 6);
    let raf = 0;
    let start = 0;
    node.nodeValue = show(from);
    const step = (t: number) => {
      start ||= t;
      const p = Math.min(1, (t - start) / ms);
      const eased = 1 - Math.pow(1 - p, 4);
      node.nodeValue = p < 1 ? show(from + (to - from) * eased) : text;
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      node.nodeValue = text;
    };
  }, [text, key]);

  return <span ref={ref}>{text}</span>;
}
