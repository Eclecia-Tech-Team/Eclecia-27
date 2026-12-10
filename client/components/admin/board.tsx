import Link from "next/link";
import type { ReactNode } from "react";
import { Ticker } from "./ticker";

/**
 * The pieces every admin screen's summary is built from. No hooks, so server
 * pages and client desks can both use them. Put them inside <Board>: cells
 * share hairlines instead of floating apart as separate cards.
 */

export const SHADES = ["#e3b04b", "#9bbfd0", "#c9785f", "#8fae8c", "#b79ad0", "#d9d2bf", "#7d8ea8"];
const n0 = (n: number) => n.toLocaleString("en-IN");
const share = (n: number, of: number) => (of > 0 ? `${Math.round((n / of) * 100)}%` : "0%");

export function Board({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`adm-board ${className}`}>{children}</div>;
}

/** The band of headline figures across the top of a board. */
export function Readings({ children }: { children: ReactNode }) {
  return (
    <section data-span="12" className="adm-readings">
      {children}
    </section>
  );
}

export function Reading({ label, value, note, tone, spark }: { label: string; value: ReactNode; note?: ReactNode; tone?: "gold"; spark?: number[] }) {
  const max = Math.max(1, ...(spark ?? []));
  return (
    <div className="adm-reading" data-tone={tone}>
      <span>{label}</span>
      <b>{typeof value === "string" ? <Ticker text={value} id={label} /> : value}</b>
      <small>
        {note}
        {spark && (
          <span className="adm-spark" role="img" aria-label={`Last ${spark.length} days: ${spark.join(", ")}`}>
            {spark.map((n, i) => (
              <i key={i} data-zero={n ? undefined : ""} style={{ height: `${Math.max(6, (n / max) * 100)}%` }} />
            ))}
          </span>
        )}
      </small>
    </div>
  );
}

export function Cell({ span, rows, title, meta, link, pad = true, children }: { span?: number; rows?: number; title: string; meta?: ReactNode; link?: { href: string; label: string }; pad?: boolean; children: ReactNode }) {
  return (
    <section data-span={span} data-rows={rows}>
      <div className="adm-cell-head">
        <h2>{title}</h2>
        {link ? <Link href={link.href}>{link.label} →</Link> : meta ? <span>{meta}</span> : null}
      </div>
      <div className={pad ? "adm-cell-body" : undefined}>{children}</div>
    </section>
  );
}

/** One ranked line: a name, its count and a bar. `bar` scales against the biggest; otherwise it shows a share of `of`. */
export function Rank({ label, n, of, note, tone, bar, value }: { label: string; n: number; of: number; note?: string; tone?: "info"; bar?: boolean; value?: string }) {
  return (
    <div className="adm-rank" data-tone={tone}>
      <span title={label}>{label}</span>
      <b>
        {value ?? n0(n)}
        <i>{note ?? (bar ? "" : share(n, of))}</i>
      </b>
      <u>
        <s style={{ width: `${of > 0 ? Math.min(100, (n / of) * 100) : 0}%` }} />
      </u>
    </div>
  );
}

/** Top few of a list as ranked lines, counted by `by`. */
export function RankList<T>({ rows, by, weight, limit = 6, empty = "Nothing to show yet.", format }: { rows: T[]; by: (row: T) => string; weight?: (row: T) => number; limit?: number; empty?: string; format?: (n: number) => string }) {
  const tally = new Map<string, number>();
  for (const r of rows) {
    const k = by(r);
    if (k) tally.set(k, (tally.get(k) ?? 0) + (weight ? weight(r) : 1));
  }
  const top = [...tally].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const max = top[0]?.[1] ?? 1;
  if (!top.length) return <p className="text-[12.5px] text-parchment/50">{empty}</p>;
  return (
    <>
      {top.slice(0, limit).map(([name, n]) => (
        <Rank key={name} label={name} n={n} of={max} bar value={format?.(n)} />
      ))}
      {top.length > limit && <p className="pt-2 text-[11.5px] text-parchment/45">and {n0(top.length - limit)} more</p>}
    </>
  );
}

/** One bar cut into parts, with a legend under it. */
export function Split({ parts }: { parts: { name: string; n: number }[] }) {
  const total = parts.reduce((n, p) => n + p.n, 0);
  return (
    <>
      <div className="adm-split" role="img" aria-label={parts.map((p) => `${p.name} ${p.n}`).join(", ")}>
        {total > 0 ? parts.map((p, i) => (p.n ? <i key={p.name} title={`${p.name}: ${p.n}`} style={{ flex: p.n, background: SHADES[i % SHADES.length] }} /> : null)) : <i style={{ flex: 1, background: "rgba(236,228,210,0.07)" }} />}
      </div>
      <ul className="adm-legend">
        {parts.map((p, i) => (
          <li key={p.name}>
            <i style={{ background: SHADES[i % SHADES.length] }} />
            <span title={p.name}>{p.name}</span>
            <b>
              {n0(p.n)}
              <em>{share(p.n, total)}</em>
            </b>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Count rows into named parts for <Split>, biggest first. */
export function tally<T>(rows: T[], by: (row: T) => string, weight?: (row: T) => number) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(by(r), (m.get(by(r)) ?? 0) + (weight ? weight(r) : 1));
  return [...m].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n);
}

export function Facts({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 }) {
  return <dl className={`grid gap-x-4 gap-y-3 text-[12px] text-parchment/55 ${cols === 3 ? "grid-cols-3" : "grid-cols-2"}`}>{children}</dl>;
}
export function Fact({ k, v, tone }: { k: string; v: ReactNode; tone?: "gold" }) {
  return (
    <div className="min-w-0">
      <dt className="truncate">{k}</dt>
      <dd className={`mt-0.5 text-[15px] font-medium ${tone === "gold" ? "text-[#ffd875]" : "text-parchment"}`}>{v}</dd>
    </div>
  );
}
