"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { getPulse } from "@/lib/admin/actions/pulse";
import type { Pulse } from "@/lib/admin/pulse";

const FEST_START = Date.parse("2027-01-15T10:00:00+05:30");
const FEST_END = Date.parse("2027-01-17T23:59:59+05:30");
const REFRESH_MS = 30_000;

const two = (n: number) => String(n).padStart(2, "0");
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", weekday: "short", day: "2-digit", month: "short" });

function span(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  return `${d}d ${two(Math.floor((s % 86400) / 3600))}h ${two(Math.floor((s % 3600) / 60))}m`;
}
function since(iso: string, now: number) {
  const s = Math.max(0, Math.floor((now - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${two(Math.floor((s % 3600) / 60))}m`;
  return `${Math.floor(s / 86400)}d`;
}

function Cell({ k, children, tone, title, watch }: { k: string; children: ReactNode; tone?: "gold" | "ok" | "bad"; title?: string; /** The cell lights up briefly when this number changes after a refresh. */ watch?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const prev = useRef(watch);
  useEffect(() => {
    if (prev.current === watch) return;
    prev.current = watch;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    ref.current?.animate([{ backgroundColor: "rgba(255, 216, 117, 0.22)" }, { backgroundColor: "rgba(255, 216, 117, 0)" }], { duration: 1600, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
  }, [watch]);
  return (
    <div ref={ref} className="adm-sbar-cell" data-tone={tone} title={title}>
      <span>{k}</span>
      <b suppressHydrationWarning>{children}</b>
    </div>
  );
}

/**
 * The strip across the top of every screen: India time, the countdown to the
 * fest and the few figures worth keeping in the corner of your eye. It asks the
 * server again every 30 seconds while the tab is visible.
 */
export function StatusBar({ initial, brand }: { initial: Pulse | null; /** Shown at the left end of the strip on desktop. */ brand?: ReactNode }) {
  const [pulse, setPulse] = useState(initial);
  // null until mounted, so server and browser agree on the first paint.
  const [now, setNow] = useState<number | null>(null);
  const [stale, setStale] = useState(false);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const first = setTimeout(() => setNow(Date.now()), 0);
    return () => {
      clearInterval(tick);
      clearTimeout(first);
    };
  }, []);

  useEffect(() => {
    if (!initial) return;
    let live = true;
    const pull = () => {
      if (document.visibilityState !== "visible") return;
      getPulse()
        .then((p) => {
          if (!live) return;
          if (p) setPulse(p);
          setStale(!p);
        })
        .catch(() => live && setStale(true));
    };
    const t = setInterval(pull, REFRESH_MS);
    document.addEventListener("visibilitychange", pull);
    return () => {
      live = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", pull);
    };
  }, [initial]);

  const t = now ?? 0;
  const phase = !now ? "" : t < FEST_START ? `T−${span(FEST_START - t)}` : t <= FEST_END ? `Day ${Math.floor((t - FEST_START) / 86_400_000) + 1} of 3` : "Fest over";

  return (
    <div className="adm-sbar" role="status" aria-label="Live status">
      {brand && <div className="adm-sbar-brand">{brand}</div>}
      <Cell k="IST" title="India Standard Time">
        {now ? `${day.format(t)} · ${clock.format(t)}` : "—"}
      </Cell>
      <Cell k="Fest" tone="gold" title="15–17 January 2027">
        {phase || "—"}
      </Cell>
      {pulse && <i key={pulse.at} className="adm-sbar-sweep" aria-hidden />}
      {pulse && (
        <>
          <Cell k="Registrations" watch={pulse.regs} title="All registrations, and how many came in today">
            {pulse.regs.toLocaleString("en-IN")}
            <i>+{pulse.today} today</i>
          </Cell>
          <Cell k="Confirmed" watch={pulse.confirmed} title="Registrations confirmed, out of all registrations">
            {pulse.confirmed.toLocaleString("en-IN")}
            <i>{pulse.regs ? Math.round((pulse.confirmed / pulse.regs) * 100) : 0}%</i>
          </Cell>
          <Cell k="Payments due" watch={pulse.due} tone={pulse.due ? "gold" : undefined} title="Entries and teams waiting for a payment to be confirmed">
            {pulse.due.toLocaleString("en-IN")}
          </Cell>
          <Cell k="Checked in" watch={pulse.checkedIn} title="People checked in at the gate">
            {pulse.checkedIn.toLocaleString("en-IN")}
          </Cell>
          <Cell k="Accounts" watch={pulse.accounts}>{pulse.accounts.toLocaleString("en-IN")}</Cell>
          <Cell k="Last entry" title="Time since the latest registration">
            {pulse.lastReg && now ? `${since(pulse.lastReg, t)} ago` : "—"}
          </Cell>
          <Cell k="Registration" tone={pulse.open ? "ok" : "bad"} title="The site-wide registration switch (Settings)">
            <em aria-hidden />
            {pulse.open ? "Open" : "Off"}
          </Cell>
          <Cell k="Synced" tone={stale ? "bad" : undefined} title="Figures refresh every 30 seconds">
            {stale ? "No reply" : now ? `${since(pulse.at, t)} ago` : "—"}
          </Cell>
        </>
      )}
    </div>
  );
}
