"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useAdminHref, useAdminRoute } from "./base";
import { groupOf, labelOf } from "./nav";
import { LockButton } from "./LockButton";
import { getPulse } from "@/lib/admin/actions/pulse";
import type { Pulse } from "@/lib/admin/pulse";

const FEST_START = Date.parse("2027-01-15T10:00:00+05:30");
const FEST_END = Date.parse("2027-01-17T23:59:59+05:30");
const REFRESH_MS = 30_000;

const two = (n: number) => String(n).padStart(2, "0");
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", weekday: "short", day: "2-digit", month: "short" });

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: String(Math.floor(s / 86400)), h: two(Math.floor((s % 86400) / 3600)), m: two(Math.floor((s % 3600) / 60)) };
}function since(iso: string, now: number) {
  const s = Math.max(0, Math.floor((now - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${two(Math.floor((s % 3600) / 60))}m`;
  return `${Math.floor(s / 86400)}d`;
}

function Figure({ k, children, tone, title, watch, href, extra }: { k: string; children: ReactNode; tone?: "gold" | "ok" | "bad"; title?: string; /** Glows for a moment when this number changes after a refresh. */ watch?: number; /** The screen this figure comes from. */ href?: string; /** Dropped first when the strip runs out of room. */ extra?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const prev = useRef(watch);
  useEffect(() => {
    if (prev.current === watch) return;
    prev.current = watch;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    ref.current?.querySelector("b")?.animate([{ color: "#f0c66a", textShadow: "0 0 12px rgba(240,198,106,0.6)" }, { color: "", textShadow: "0 0 0 transparent" }], { duration: 1800, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
  }, [watch]);
  const props = { className: "adm-sbar-fig", "data-tone": tone, "data-extra": extra ? "" : undefined, title };
  const body = (
    <>
      <b suppressHydrationWarning>{children}</b>
      <span>{k}</span>
    </>
  );
  return href ? (
    <Link ref={ref as React.Ref<HTMLAnchorElement>} href={href} {...props}>
      {body}
    </Link>
  ) : (
    <div ref={ref as React.Ref<HTMLDivElement>} {...props}>
      {body}
    </div>
  );
}

/**
 * The strip across the top of every screen: India time, the countdown to the
 * fest and the few figures worth keeping in the corner of your eye. It asks the
 * server again every 30 seconds while the tab is visible.
 */
export function StatusBar({ initial, settings, lead }: { initial: Pulse | null; /** The brand, at the far left. */ lead?: ReactNode; /** May open Settings (the registration switch links there). */ settings: boolean }) {
  const ah = useAdminHref();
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

  const route = useAdminRoute(usePathname());
  const group = groupOf(route);
  const page = labelOf(route) || "Control room";
  const t = now ?? 0;
  const phase = t <= FEST_END ? `Day ${Math.floor((t - FEST_START) / 86_400_000) + 1} of 3` : "Wrapped";
  const left = now && t < FEST_START ? parts(FEST_START - t) : null;

  return (
    <div className="adm-sbar" role="status" aria-label="Live status">
      {lead}
      <div className="adm-sbar-crumb">
        <span>{group}</span>
        <b>{page}</b>
      </div>
      {pulse && (
        <div className="adm-sbar-figs">
          <Figure k={`+${pulse.today} today`} watch={pulse.regs} href={ah("/registrations")} title="All registrations, and how many came in today">
            {pulse.regs.toLocaleString("en-IN")} <i>entries</i>
          </Figure>
          <Figure k={`${pulse.regs ? Math.round((pulse.confirmed / pulse.regs) * 100) : 0}% of entries`} watch={pulse.confirmed} href={ah("/registrations?status=verified")} title="Registrations confirmed" extra>
            {pulse.confirmed.toLocaleString("en-IN")} <i>confirmed</i>
          </Figure>
          <Figure k="to confirm" watch={pulse.due} tone={pulse.due ? "gold" : undefined} href={ah("/payments?status=pending")} title="Entries and teams waiting for a payment to be confirmed">
            {pulse.due.toLocaleString("en-IN")} <i>payments</i>
          </Figure>
          <Figure k={`of ${pulse.accounts.toLocaleString("en-IN")} accounts`} watch={pulse.checkedIn} href={ah("/checkin")} title="People checked in at the gate" extra>
            {pulse.checkedIn.toLocaleString("en-IN")} <i>checked in</i>
          </Figure>
        </div>
      )}
      <div className="adm-sbar-time">
        {pulse && (
          <Link
            href={settings ? ah("/settings") : "#"}
            onClick={settings ? undefined : (e) => e.preventDefault()}
            className="adm-sbar-reg"
            data-on={pulse.open ? "" : undefined}
            title={`Registration is ${pulse.open ? "open" : "switched off"} site-wide${settings ? " (Settings)" : ""}`}
          >
            <em aria-hidden />
            {pulse.open ? "Open" : "Closed"}
          </Link>
        )}
        <div className="adm-sbar-clock" title="India Standard Time">
          <b suppressHydrationWarning>{now ? clock.format(t) : "--:--:--"}</b>
          <span suppressHydrationWarning>{now ? `${day.format(t)} · IST` : "IST"}</span>
        </div>
        <div
          className="adm-sbar-count"
          title={`Eclecia ’27 runs 15–17 January 2027${pulse ? (stale ? " · figures didn't refresh, retrying" : ` · figures refresh every 30 s${pulse.lastReg && now ? `, latest entry ${since(pulse.lastReg, t)} ago` : ""}`) : ""}`}
        >
          <b suppressHydrationWarning>
            {!now ? (
              "—"
            ) : left ? (
              <>
                {left.d}
                <small>d</small> {left.h}
                <small>h</small> {left.m}
                <small>m</small>
              </>
            ) : (
              phase
            )}
          </b>
          <span>
            {stale && <em className="adm-sbar-stale">Offline · </em>}
            {t > FEST_END ? "Eclecia ’27" : t >= FEST_START ? "Fest is live" : "to the fest"}
          </span>
        </div>
        <LockButton />
      </div>
    </div>
  );
}
