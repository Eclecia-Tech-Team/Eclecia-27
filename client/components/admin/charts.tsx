"use client";

import { useId, useState } from "react";

/**
 * Hand-drawn SVG charts: no library, two series at most, and they inherit the
 * panel's type and colours. Each exposes its numbers on hover and to readers.
 */

const GOLD = "#e3b04b";
const BLUE = "#9bbfd0";

export function TrendChart({ days, a, b, height = 190 }: { days: { date: string; signups: number; registrations: number }[]; a: string; b: string; height?: number }) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const W = 720;
  const H = height;
  const pad = { l: 30, r: 8, t: 10, b: 22 };
  const max = Math.max(4, ...days.map((d) => Math.max(d.signups, d.registrations)));
  const top = Math.ceil(max / 4) * 4;
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / Math.max(1, days.length - 1);
  const y = (v: number) => pad.t + (1 - v / top) * (H - pad.t - pad.b);
  const path = (key: "signups" | "registrations") => days.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d[key]).toFixed(1)}`).join(" ");
  const area = (key: "signups" | "registrations") => `${path(key)} L${x(days.length - 1)},${H - pad.b} L${x(0)},${H - pad.b} Z`;
  const label = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
  const h = hover !== null ? days[hover] : null;

  return (
    <div className="relative">
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12.5px] text-parchment/60">
        <span className="flex items-center gap-2">
          <i className="h-[2px] w-4" style={{ background: GOLD }} /> {a}
        </span>
        <span className="flex items-center gap-2">
          <i className="h-[2px] w-4" style={{ background: BLUE }} /> {b}
        </span>
        <span className="adm-num ml-auto min-h-[18px] text-parchment/80">{h ? `${label(h.date)} · ${h.signups} ${a.toLowerCase()} · ${h.registrations} ${b.toLowerCase()}` : ""}</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="adm-chart w-full"
        role="img"
        aria-label={`${a} and ${b} per day, last ${days.length} days`}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (days.length - 1));
          setHover(Math.max(0, Math.min(days.length - 1, i)));
        }}
      >
        <defs>
          <linearGradient id={`${id}-g`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={GOLD} stopOpacity="0.28" />
            <stop offset="1" stopColor={GOLD} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1={pad.l} x2={W - pad.r} y1={y(top * f)} y2={y(top * f)} stroke="rgba(236,228,210,0.07)" />
            <text x={pad.l - 8} y={y(top * f) + 3} textAnchor="end">
              {Math.round(top * f)}
            </text>
          </g>
        ))}
        {days.map((d, i) => (i % Math.ceil(days.length / 6) === 0 || i === days.length - 1 ? <text key={d.date} x={x(i)} y={H - 5} textAnchor={i === 0 ? "start" : i === days.length - 1 ? "end" : "middle"}>{label(d.date)}</text> : null))}
        <path d={area("signups")} fill={`url(#${id}-g)`} />
        <path d={path("registrations")} fill="none" stroke={BLUE} strokeWidth="1.5" strokeLinejoin="round" />
        <path d={path("signups")} fill="none" stroke={GOLD} strokeWidth="1.75" strokeLinejoin="round" />
        {hover !== null && h && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="rgba(236,228,210,0.25)" />
            <circle cx={x(hover)} cy={y(h.signups)} r="3.5" fill="#0c0d10" stroke={GOLD} strokeWidth="1.5" />
            <circle cx={x(hover)} cy={y(h.registrations)} r="3.5" fill="#0c0d10" stroke={BLUE} strokeWidth="1.5" />
          </g>
        )}
      </svg>
    </div>
  );
}

/** A ring split into parts, with the total in the middle and a legend beside it. */
export function Donut({ parts, label }: { parts: { name: string; n: number }[]; label: string }) {
  const total = parts.reduce((n, p) => n + p.n, 0);
  const shades = ["#e3b04b", "#9bbfd0", "#c9785f", "#8fae8c", "#b79ad0", "#d9d2bf", "#7d8ea8"];
  const R = 42;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="flex items-center gap-6">
      <svg viewBox="0 0 110 110" className="h-[124px] w-[124px] shrink-0 -rotate-90" role="img" aria-label={`${label}: ${parts.map((p) => `${p.name} ${p.n}`).join(", ")}`}>
        <circle cx="55" cy="55" r={R} fill="none" stroke="rgba(236,228,210,0.07)" strokeWidth="9" />
        {total > 0 &&
          parts.map((p, i) => {
            const len = (p.n / total) * C;
            const el = <circle key={p.name} cx="55" cy="55" r={R} fill="none" stroke={shades[i % shades.length]} strokeWidth="9" strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`} strokeDashoffset={-offset} />;
            offset += len;
            return el;
          })}
      </svg>
      <ul className="min-w-0 flex-1 space-y-1.5 text-[13px]">
        {parts.map((p, i) => (
          <li key={p.name} className="flex items-center gap-2.5">
            <i className="h-2 w-2 shrink-0 rounded-full" style={{ background: shades[i % shades.length] }} />
            <span className="min-w-0 flex-1 truncate text-parchment/75">{p.name}</span>
            <span className="adm-num text-parchment/55">{p.n.toLocaleString("en-IN")}</span>
          </li>
        ))}
        {!parts.length && <li className="text-parchment/45">Nothing yet.</li>}
      </ul>
    </div>
  );
}
