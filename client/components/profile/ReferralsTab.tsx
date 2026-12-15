"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Users, User, GraduationCap, CalendarDays } from "lucide-react";
import { TransitionLink } from "@/components/common/TransitionLink";
import { ART, Medallion } from "@/components/schedule/bits";
import type { AmbassadorReferral } from "@/lib/referrals";
import CopyCode from "./CopyCode";
import TabHeading from "./TabHeading";
import "@/styles/schedule.css";

type Filter = "all" | "confirmed" | "pending";

const STATUS: Record<AmbassadorReferral["payment"], { label: string; tone: "ok" | "wait" | "bad" }> = {
  verified: { label: "Confirmed", tone: "ok" },
  free: { label: "Confirmed", tone: "ok" },
  pending: { label: "Awaiting payment", tone: "wait" },
  failed: { label: "Payment failed", tone: "bad" },
};
const isConfirmed = (r: AmbassadorReferral) => r.payment === "verified" || r.payment === "free";
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/**
 * Profile → Referrals (campus ambassadors only): every solo registration and team brought in with
 * their code. A team counts once, through its leader.
 */
export default function ReferralsTab() {
  const [data, setData] = useState<{ code: string; referrals: AmbassadorReferral[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/cam/referrals", { cache: "no-store" });
      if (!res.ok) throw new Error();
      setData(await res.json());
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Async load on mount; setState happens after the fetch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const list = useMemo(() => data?.referrals ?? [], [data]);
  const counts = useMemo(() => {
    const confirmed = list.filter(isConfirmed).length;
    const teams = list.filter((r) => r.kind === "team").length;
    return { all: list.length, confirmed, pending: list.length - confirmed, teams, solo: list.length - teams };
  }, [list]);
  const shown = filter === "all" ? list : list.filter((r) => (filter === "confirmed" ? isConfirmed(r) : !isConfirmed(r)));

  // The switch's gold indicator slides under the selected option.
  const tabs = useRef<Partial<Record<Filter, HTMLButtonElement | null>>>({});
  const [line, setLine] = useState({ left: 0, width: 0 });
  useLayoutEffect(() => {
    const b = tabs.current[filter];
    if (!b) return;
    const sync = () => setLine({ left: b.offsetLeft, width: b.offsetWidth });
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(b);
    if (b.parentElement) ro.observe(b.parentElement);
    return () => ro.disconnect();
  }, [filter, list.length]);

  return (
    <div className="rf">
      <div className="rf-top">
        <TabHeading kicker="Campus ambassador" count={loading && !data ? undefined : counts.all} title="Your referrals" />
        {data && (
          <div className="rf-code">
            <CopyCode code={data.code} label="Your code" />
          </div>
        )}
      </div>

      {loading && !data ? (
        <div className="pf-list mt-6" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="pf-row">
              <div className="pf-row-art animate-pulse rounded-full bg-parchment/5" />
              <div className="space-y-2">
                <div className="h-5 w-40 animate-pulse bg-parchment/10" />
                <div className="h-3 w-56 max-w-full animate-pulse bg-parchment/5" />
              </div>
            </div>
          ))}
        </div>
      ) : failed && !data ? (
        <p className="rf-empty">
          Couldn&apos;t load your referrals.{" "}
          <button type="button" className="rf-link" onClick={load}>
            Try again
          </button>
        </p>
      ) : (
        <>
          {/* The tally: total, confirmed and awaiting payment. */}
          <div className="rf-tally">
            <div className="rf-figures">
              <p>
                <strong>{counts.all}</strong>
                <span>{counts.all === 1 ? "Referral" : "Referrals"}</span>
              </p>
              <p data-tone="ok">
                <strong>{counts.confirmed}</strong>
                <span>Confirmed</span>
              </p>
              <p data-tone="wait">
                <strong>{counts.pending}</strong>
                <span>Awaiting payment</span>
              </p>
            </div>
            <p className="rf-note">
              {counts.teams} {counts.teams === 1 ? "team" : "teams"} · {counts.solo} solo. A team counts as one referral,
              through the code its leader entered.
            </p>
          </div>

          {list.length === 0 ? (
            <p className="rf-empty">
              No referrals yet. Share your code with students at your college: they enter it under &ldquo;Have a
              referral code?&rdquo; when they register. For a team, whoever creates it enters the code.
            </p>
          ) : (
            <>
              <div role="tablist" aria-label="Show" className="rf-switch">
                {(
                  [
                    ["all", "All", counts.all],
                    ["confirmed", "Confirmed", counts.confirmed],
                    ["pending", "Awaiting payment", counts.pending],
                  ] as const
                ).map(([key, label, n]) => (
                  <button
                    key={key}
                    ref={(el) => {
                      tabs.current[key] = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={filter === key}
                    onClick={() => setFilter(key)}
                  >
                    {label}
                    <span>{n}</span>
                  </button>
                ))}
                <span aria-hidden className="rf-switch-line" data-ready={line.width > 0} style={{ width: line.width, translate: `${line.left}px 0` }} />
              </div>

              {/* Keyed by filter: switching re-plays a soft, staggered fade of the rows. */}
              <ul key={filter} className="pf-list rf-list">
                {shown.map((r, i) => {
                  const st = STATUS[r.payment];
                  const href = r.eventSlug ? `/events/${r.eventSlug}` : "";
                  return (
                    <li key={r.id} className="pf-row" style={{ "--i": i } as CSSProperties}>
                      <span className="pf-row-art" aria-hidden>
                        <Medallion art={r.eventArt || ART.planet} className="h-full w-full" />
                      </span>
                      <div className="min-w-0">
                        <div className="pf-row-title">
                          {href ? (
                            <TransitionLink href={href} className="pf-row-name">
                              {r.event}
                            </TransitionLink>
                          ) : (
                            <span className="pf-row-name">{r.event}</span>
                          )}
                          <span className="pf-seal" data-place="title" data-tone={st.tone}>
                            {st.label}
                          </span>
                        </div>
                        <p className="pf-row-meta">
                          <span className="pf-meta-item">
                            {r.kind === "team" ? <Users aria-hidden /> : <User aria-hidden />}
                            <span className="rf-who">{r.kind === "team" ? `Team ${r.title}` : r.title}</span>
                          </span>
                          {/* Phones only: the date sits beside the name, so a long college wraps below them. */}
                          <span className="pf-meta-item rf-date-meta">
                            <CalendarDays aria-hidden />
                            {day(r.registeredAt)}
                          </span>
                          {r.kind === "team" ? (
                            <span className="pf-meta-item">
                              <span>
                                {r.subtitle} · {r.members} {r.members === 1 ? "member" : "members"}
                              </span>
                            </span>
                          ) : (
                            r.subtitle && (
                              <span className="pf-meta-item">
                                <GraduationCap aria-hidden />
                                <span>{r.subtitle}</span>
                              </span>
                            )
                          )}
                        </p>
                      </div>
                      <div className="pf-row-side">
                        <span className="pf-seal" data-place="side" data-tone={st.tone}>
                          {st.label}
                        </span>
                        <span className="rf-date">{day(r.registeredAt)}</span>
                      </div>
                    </li>
                  );
                })}
                {shown.length === 0 && (
                  <li className="rf-none">{filter === "confirmed" ? "Nothing confirmed yet." : "Nothing awaiting payment."}</li>
                )}
              </ul>
            </>
          )}

          <p className="rf-foot">Paid entries are confirmed once the organisers verify the fee.</p>
        </>
      )}
    </div>
  );
}
