import Link from "next/link";
import type { ReactNode } from "react";
import { categoryLabel } from "@/constants/event-categories";
import { requireArea } from "@/lib/admin/page-guard";
import { can, canManageAdmins } from "@/lib/admin/access";
import { getDashboard } from "@/lib/admin/insights";
import { getSettings } from "@/lib/settings";
import { TrendChart } from "@/components/admin/charts";
import { Cell, Fact, Rank, Reading, Split } from "@/components/admin/board";
import { PageHeader } from "@/components/admin/ui";
import { num, pct, rupees } from "@/lib/admin/format";
import { ap } from "@/lib/admin/path";

export const dynamic = "force-dynamic";
export const metadata = { title: "Overview" };

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const IST = "Asia/Kolkata";
const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: IST }).format(d);
/** "14:05" for today, "09 Dec" for anything older. India time. */
function stamp(iso: string) {
  const d = new Date(iso);
  return dayKey(d) === dayKey(new Date())
    ? new Intl.DateTimeFormat("en-GB", { timeZone: IST, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d)
    : new Intl.DateTimeFormat("en-GB", { timeZone: IST, day: "2-digit", month: "short" }).format(d);
}
const zero = (n: number, text = num(n)) => (n ? text : <span className="adm-zero">{text}</span>);

export default async function OverviewPage() {
  const admin = await requireArea("overview");
  const [d, settings] = await Promise.all([getDashboard(), getSettings()]);
  const maxEvent = Math.max(1, ...d.eventRows.map((e) => e.total));
  const maxHeat = Math.max(1, ...d.heat.flat());
  const peak = d.heat.flatMap((row, w) => row.map((n, h) => ({ n, w, h }))).sort((a, b) => b.n - a.n)[0];
  const last14 = d.days.slice(-14);
  const worldTotal = d.worlds.reduce((n, w) => n + w.registrations, 0);
  const signIns = d.providers.reduce((n, p) => n + p.n, 0);
  const maxCollege = Math.max(1, ...d.colleges.map((c) => c.n));
  const maxRef = Math.max(1, ...d.topRefs.map((r) => r.n));
  const best = d.days.reduce((a, b) => (b.registrations > a.registrations ? b : a), d.days[0]);
  const totals = d.eventRows.reduce((t, e) => ({ teams: t.teams + e.teams, collected: t.collected + e.collected, due: t.due + e.due }), { teams: 0, collected: 0, due: 0 });

  return (
    <>
      <PageHeader
        title="Overview"
        sub={
          <>
            {num(d.today.registrations)} registration{d.today.registrations === 1 ? "" : "s"} and {num(d.today.signups)} new account{d.today.signups === 1 ? "" : "s"} today.{" "}
            {settings.registrationsOpen ? `${d.open} of ${d.events} events are open for registration.` : "Registration is switched off for the whole site."}
          </>
        }
        actions={
          <>
            <a className="adm-btn" data-size="sm" href={ap(`/api/admin/export/registrations?format=${"xlsx"}`)}>
              Export registrations
            </a>
            {!settings.registrationsOpen && (
              <Link href={ap("/admin/settings")} className="adm-btn" data-size="sm" data-variant="primary">
                Open settings
              </Link>
            )}
          </>
        }
      />

      <div className="adm-board">
        <section data-span="12" className="adm-readings">
          <Reading label="Registrations" value={num(d.regs)} tone="gold" note={`+${num(d.today.registrations)} today`} spark={last14.map((x) => x.registrations)} />
          <Reading label="Last 7 days" value={num(d.week.registrations)} note={`best day ${num(best.registrations)}`} />
          <Reading label="Accounts" value={num(d.users)} note={`+${num(d.today.signups)} today`} spark={last14.map((x) => x.signups)} />
          <Reading label="Confirmed" value={num(d.verified)} note={`${pct(d.verified, d.regs)} of entries`} />
          <Reading label="Collected" value={rupees(d.collected)} note={`${num(d.paidEvents)} paid events`} />
          <Reading label="Still due" value={rupees(d.pending)} tone={d.awaiting ? "gold" : undefined} note={`${num(d.awaiting)} waiting`} />
          <Reading label="Checked in" value={num(d.checkedIn)} note={`${pct(d.checkedIn, d.verified)} of confirmed`} />
          <Reading label="Teams" value={num(d.teams)} note={`${num(d.inTeams)} people in teams`} />
        </section>

        <Cell span={7} title="Registrations and new accounts, last 30 days" meta={`${num(d.days.reduce((n, x) => n + x.registrations, 0))} entries · ${num(d.days.reduce((n, x) => n + x.signups, 0))} accounts`}>
          <TrendChart days={d.days} a="Accounts" b="Registrations" height={200} />
        </Cell>

        <Cell span={5} title="When people register" meta={peak?.n ? `busiest ${WEEKDAYS[peak.w]} ${String(peak.h).padStart(2, "0")}:00 · ${num(peak.n)}` : "no entries yet"}>
          <div className="adm-heat" role="img" aria-label="Registrations by weekday and hour of day, India time">
            {d.heat.map((row, w) => (
              <Row key={w} label={WEEKDAYS[w]}>
                {row.map((n, h) => (
                  <i
                    key={h}
                    data-n={n || undefined}
                    title={`${WEEKDAYS[w]} ${String(h).padStart(2, "0")}:00 · ${n} registration${n === 1 ? "" : "s"}`}
                    style={n ? { background: `rgba(227, 176, 75, ${(0.18 + 0.82 * (n / maxHeat)).toFixed(2)})` } : undefined}
                  />
                ))}
              </Row>
            ))}
            <span />
            {Array.from({ length: 24 }, (_, h) => (
              <em key={h}>{h % 3 === 0 ? String(h).padStart(2, "0") : ""}</em>
            ))}
          </div>
          <p className="mt-3 text-[12px] text-parchment/50">Each square is one hour of one weekday, India time. Brighter means more registrations. Useful for timing a reminder mail.</p>
        </Cell>

        <Cell span={8} pad={false} title={`All ${num(d.events)} events`} link={can(admin, "events") ? { href: ap("/admin/events"), label: "Edit events" } : undefined}>
          <div className="overflow-x-auto">
            <table className="adm-table adm-matrix min-w-[700px]">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Type</th>
                  <th>Entry</th>
                  <th className="w-[11%]">Entries / confirmed</th>
                  <th className="r">In</th>
                  <th className="r">Teams</th>
                  <th className="r">Collected</th>
                  <th className="r">Due</th>
                </tr>
              </thead>
              <tbody>
                {d.eventRows.map((e) => (
                  <tr key={e.id} data-closed={!e.isActive}>
                    <td className="whitespace-nowrap">
                      <i className={`adm-dot ${e.isActive ? "text-[var(--a-ok)]" : "text-parchment/25"}`} title={e.isActive ? "Open for registration" : "Closed"} />
                      <Link href={ap(`/admin/registrations?event=${e.id}`)} className="font-medium text-parchment hover:text-[#ffd875]">
                        {e.name}
                      </Link>
                    </td>
                    <td className="max-w-[150px] truncate text-parchment/60" title={categoryLabel(e.world)}>
                      {e.kind || e.world}
                    </td>
                    <td className="whitespace-nowrap text-parchment/60">
                      {e.isTeamEvent ? "Team" : "Solo"} · {e.isPaidEvent ? (e.fee ? rupees(e.fee) : "fee not set") : "free"}
                    </td>
                    <td>
                      <div className="adm-bar">
                        <u>
                          <s style={{ width: `${(e.total / maxEvent) * 100}%` }} />
                          <s style={{ width: `${(e.verified / maxEvent) * 100}%` }} />
                        </u>
                        <span className="w-[52px] text-right text-parchment/85">
                          {zero(e.total)}
                          <span className="text-parchment/40"> / {num(e.verified)}</span>
                        </span>
                      </div>
                    </td>
                    <td className="r">{zero(e.checkedIn)}</td>
                    <td className="r">{e.isTeamEvent ? zero(e.teams) : <span className="adm-zero">·</span>}</td>
                    <td className="r">{zero(e.collected, rupees(e.collected))}</td>
                    <td className="r">{e.due ? <span className="text-[#ffd875]">{rupees(e.due)}</span> : e.dueUnits ? <span className="text-[#ffd875]">{num(e.dueUnits)} unpaid</span> : <span className="adm-zero">₹0</span>}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3}>
                    {num(d.events)} events · {num(d.open)} open · {num(d.teamEvents)} team · {num(d.paidEvents)} paid
                  </td>
                  <td className="r">
                    {num(d.regs)} / {num(d.verified)}
                  </td>
                  <td className="r">{num(d.checkedIn)}</td>
                  <td className="r">{num(totals.teams)}</td>
                  <td className="r">{rupees(totals.collected)}</td>
                  <td className="r">{rupees(totals.due)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Cell>

        <div data-span="4" className="flex flex-col divide-y divide-[var(--a-line-2)]">
          <Cell title="Needs attention">
            <Attention href={ap("/admin/payments?status=pending")} n={d.awaiting} label="Payments waiting to be confirmed" show={can(admin, "payments")} />
            <Attention href={ap("/admin/participants?filter=incomplete")} n={d.users - d.complete} label="Accounts with an incomplete profile" show={can(admin, "participants")} />
            <Attention href={ap("/admin/participants?filter=unregistered")} n={d.users - d.registrants} label="Accounts not registered for anything" show={can(admin, "participants")} />
            <Attention href={ap("/admin/events?show=closed")} n={d.events - d.open} label="Events closed for registration" show={can(admin, "events")} />
            <Attention href={ap("/admin/ambassadors?status=pending")} n={d.ambassadors - d.activeAmbassadors} label="Ambassadors not active yet" show={can(admin, "ambassadors")} />
          </Cell>

          <Cell title="From account to gate" meta="people, then entries">
            <Rank label="Accounts created" n={d.users} of={d.users} />
            <Rank label="Email verified" n={d.emailVerified} of={d.users} />
            <Rank label="Profile complete" n={d.complete} of={d.users} />
            <Rank label="Registered for an event" n={d.registrants} of={d.users} />
            <div className="h-3" />
            <Rank label="Entries made" n={d.regs} of={d.regs} tone="info" />
            <Rank label="Entries confirmed" n={d.verified} of={d.regs} tone="info" />
            <Rank label="Checked in at the gate" n={d.checkedIn} of={d.regs} tone="info" />
          </Cell>

          <Cell title="Entries by category" meta={`${num(worldTotal)} entries`}>
            <Split parts={d.worlds.map((w) => ({ name: categoryLabel(w.name), n: w.registrations }))} />
          </Cell>

          <Cell title="How people sign in" meta={`${num(signIns)} accounts`}>
            <Split parts={d.providers} />
          </Cell>
        </div>

        <Cell span={4} title="Colleges by entries" meta={`${num(d.collegeCount)} colleges`}>
          {d.colleges.map((c) => (
            <Rank key={c.name} label={c.name} n={c.n} of={maxCollege} note={`${num(c.people)} ${c.people === 1 ? "person" : "people"}`} bar />
          ))}
          {!d.colleges.length && <p className="text-[12.5px] text-parchment/50">No registrations yet.</p>}
        </Cell>

        <Cell span={4} title="Ambassadors bringing people in" meta={`${num(d.referred)} referred entries`} link={can(admin, "ambassadors") ? { href: ap("/admin/ambassadors"), label: "All" } : undefined}>
          {d.topRefs.map((r) => (
            <Rank key={r.code} label={`${r.name}${r.college ? ` · ${r.college}` : ""}`} n={r.n} of={maxRef} note={r.code} bar />
          ))}
          {!d.topRefs.length && <p className="text-[12.5px] text-parchment/50">Nobody has registered with an ambassador code yet.</p>}
          <dl className="mt-3 grid grid-cols-3 gap-3 border-t border-[var(--a-line)] pt-3 text-[12px] text-parchment/55">
            <Fact k="Signed up" v={num(d.ambassadors)} />
            <Fact k="Active" v={num(d.activeAmbassadors)} />
            <Fact k="Share of entries" v={pct(d.referred, d.regs)} />
          </dl>
        </Cell>

        <Cell span={4} title="Fest at a glance">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-[12px] text-parchment/55">
            <Fact k="Events" v={num(d.events)} />
            <Fact k="Open now" v={num(d.open)} />
            <Fact k="Team events" v={num(d.teamEvents)} />
            <Fact k="Paid events" v={num(d.paidEvents)} />
            <Fact k="People registered" v={num(d.registrants)} />
            <Fact k="Entries per person" v={d.registrants ? (d.regs / d.registrants).toFixed(2) : "0"} />
            <Fact k="Average per event" v={d.events ? (d.regs / d.events).toFixed(1) : "0"} />
            <Fact k="Events with no entries" v={num(d.eventRows.filter((e) => !e.total).length)} />
            <Fact k="Registration" v={settings.registrationsOpen ? "Open" : "Off"} />
            <Fact k="Results page" v={settings.resultsPublic ? "Public" : "Hidden"} />
          </dl>
        </Cell>

        <Cell span={6} pad={false} title="Latest registrations" link={{ href: ap("/admin/registrations"), label: "All registrations" }}>
          <ul className="adm-feed">
            {d.recentRegs.map((r) => (
              <li key={r.id}>
                <time dateTime={r.at}>{stamp(r.at)}</time>
                <p>
                  {r.who} <span>→ {r.event}{r.eventKind ? ` (${r.eventKind})` : ""}{r.college ? ` · ${r.college}` : ""}</span>
                </p>
                <b className={r.verified ? "text-[var(--a-ok)]" : "text-[var(--a-warn)]"}>{r.verified ? "confirmed" : "payment due"}</b>
              </li>
            ))}
            {!d.recentRegs.length && <li className="!block text-parchment/50">Nobody has registered yet.</li>}
          </ul>
        </Cell>

        <Cell span={6} pad={false} title="What admins did" link={canManageAdmins(admin) ? { href: ap("/admin/activity"), label: "Full log" } : undefined}>
          <ul className="adm-feed">
            {d.activity.map((a) => (
              <li key={a.id}>
                <time dateTime={a.at}>{stamp(a.at)}</time>
                <p>
                  {a.action}
                  {a.target && <span> · {a.target}</span>}
                </p>
                <b className="text-parchment/45">{a.by.split("@")[0]}</b>
              </li>
            ))}
            {!d.activity.length && <li className="!block text-parchment/50">Nothing yet. Payments, check-in fixes and edits show up here.</li>}
          </ul>
        </Cell>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <span>{label}</span>
      {children}
    </>
  );
}

function Attention({ href, n, label, show }: { href: string; n: number; label: string; show: boolean }) {
  if (!show) return null;
  const count = Math.max(0, n);
  return (
    <Link href={href} className="group flex items-baseline gap-3 border-b border-[var(--a-line)] py-[7px] text-[12.5px] last:border-b-0">
      <span className={`w-9 shrink-0 text-right font-semibold ${count ? "text-[#ffd875]" : "text-parchment/30"}`}>{num(count)}</span>
      <span className="flex-1 text-parchment/75 group-hover:text-parchment">{label}</span>
      <span aria-hidden className="text-parchment/30 group-hover:text-gold">→</span>
    </Link>
  );
}
