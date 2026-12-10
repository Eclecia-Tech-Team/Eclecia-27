import Link from "next/link";
import { requireArea } from "@/lib/admin/page-guard";
import { can, canManageAdmins } from "@/lib/admin/access";
import { getDashboard } from "@/lib/admin/insights";
import { getSettings } from "@/lib/settings";
import { Donut, TrendChart } from "@/components/admin/charts";
import { Badge, Meter, PageHeader, Panel, Stat } from "@/components/admin/ui";
import { ago, num, pct, rupees } from "@/lib/admin/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Overview" };

export default async function OverviewPage() {
  const admin = await requireArea("overview");
  const [d, settings] = await Promise.all([getDashboard(), getSettings()]);
  const maxEvent = Math.max(1, ...d.eventRows.map((e) => e.total));
  const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date()));
  const greeting = hour < 5 ? "Late night" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title={`${greeting}.`}
        sub={
          <>
            {num(d.today.registrations)} registration{d.today.registrations === 1 ? "" : "s"} and {num(d.today.signups)} new account{d.today.signups === 1 ? "" : "s"} today.{" "}
            {settings.registrationsOpen ? `${d.open} of ${d.events} events are open.` : "Registration is switched off site-wide."}
          </>
        }
        actions={
          !settings.registrationsOpen && (
            <Link href="/admin/settings" className="adm-btn" data-variant="primary">
              Open settings
            </Link>
          )
        }
      />

      {/* Headline figures */}
      <section className="adm-panel-foil grid grid-cols-2 gap-x-8 gap-y-8 px-6 py-7 md:grid-cols-4">
        <Stat label="Registrations" value={num(d.regs)} sub={`${pct(d.verified, d.regs)} confirmed · ${num(d.week.registrations)} this week`} tone="gold" />
        <Stat label="Accounts" value={num(d.users)} sub={`${pct(d.complete, d.users)} with a complete profile`} />
        <Stat label="Collected" value={rupees(d.collected)} sub={d.awaiting ? `${rupees(d.pending)} still due from ${num(d.awaiting)}` : "Nothing outstanding"} />
        <Stat label="Checked in" value={num(d.checkedIn)} sub={`${pct(d.checkedIn, d.verified)} of confirmed entries`} />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel title="Last 30 days">
          <TrendChart days={d.days} a="Accounts" b="Registrations" />
        </Panel>

        <Panel title="Needs attention">
          <ul className="-my-1 divide-y divide-[var(--a-line)]">
            <Attention href="/admin/payments?status=pending" n={d.awaiting} label="payments waiting to be confirmed" show={can(admin, "payments")} />
            <Attention href="/admin/participants?filter=incomplete" n={d.users - d.complete} label="accounts with an incomplete profile" show={can(admin, "participants")} />
            <Attention href="/admin/events" n={d.events - d.open} label="events not open for registration" show={can(admin, "events")} />
            <Attention href="/admin/ambassadors?status=pending" n={d.ambassadors - d.activeAmbassadors} label="ambassadors not active" show={can(admin, "ambassadors")} />
          </ul>
          <div className="mt-5 grid grid-cols-3 gap-4 border-t border-[var(--a-line)] pt-5">
            <Mini label="Teams" value={num(d.teams)} />
            <Mini label="Ambassadors" value={num(d.activeAmbassadors)} />
            <Mini label="Referred" value={num(d.referred)} />
          </div>
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel
          title="Events by registrations"
          pad={false}
          action={
            <Link href="/admin/events" className="adm-link text-[12.5px]">
              All events →
            </Link>
          }
        >
          {d.eventRows.length ? (
            <div className="max-h-[430px] overflow-y-auto">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Event</th>
                    <th className="w-[34%]">Registered</th>
                    <th className="r">Confirmed</th>
                    <th className="r">In</th>
                  </tr>
                </thead>
                <tbody>
                  {d.eventRows.map((e) => (
                    <tr key={e.id}>
                      <td>
                        <Link href={`/admin/registrations?event=${e.id}`} className="font-medium text-parchment hover:text-[#ffd875]">
                          {e.name}
                        </Link>
                        <div className="text-[12px] text-parchment/45">
                          {e.world}
                          {!e.isActive && " · closed"}
                        </div>
                      </td>
                      <td>
                        <div className="flex items-center gap-3">
                          <div className="flex-1">
                            <Meter value={e.total} max={maxEvent} />
                          </div>
                          <span className="adm-num w-9 text-right text-parchment/80">{num(e.total)}</span>
                        </div>
                      </td>
                      <td className="r adm-num text-parchment/65">{num(e.verified)}</td>
                      <td className="r adm-num text-parchment/65">{num(e.checkedIn)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="p-5 text-parchment/50">No events yet.</p>
          )}
        </Panel>

        <div className="flex flex-col gap-6">
          <Panel title="Registrations by world">
            <Donut label="Registrations by world" parts={d.worlds.map((w) => ({ name: w.name, n: w.registrations }))} />
          </Panel>
          <Panel title="How people sign in">
            <Donut label="Sign-in method" parts={d.providers} />
          </Panel>
        </div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel
          title="Latest registrations"
          pad={false}
          action={
            <Link href="/admin/registrations" className="adm-link text-[12.5px]">
              All →
            </Link>
          }
        >
          <ul className="divide-y divide-[var(--a-line)]">
            {d.recentRegs.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-4 px-5 py-3">
                <div className="min-w-0">
                  <div className="truncate text-[14px] text-parchment">{r.who}</div>
                  <div className="truncate text-[12.5px] text-parchment/50">{r.event}</div>
                </div>
                <div className="flex shrink-0 items-center gap-4">
                  <Badge tone={r.verified ? "ok" : "warn"}>{r.verified ? "Confirmed" : "Payment due"}</Badge>
                  <span className="w-20 text-right text-[12px] text-parchment/40" suppressHydrationWarning>
                    {ago(r.at)}
                  </span>
                </div>
              </li>
            ))}
            {!d.recentRegs.length && <li className="px-5 py-6 text-parchment/50">Nobody has registered yet.</li>}
          </ul>
        </Panel>

        <Panel
          title="Recent activity"
          pad={false}
          action={
            canManageAdmins(admin) ? (
              <Link href="/admin/activity" className="adm-link text-[12.5px]">
                All →
              </Link>
            ) : undefined
          }
        >
          <ul className="divide-y divide-[var(--a-line)]">
            {d.activity.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-4 px-5 py-3">
                <div className="min-w-0">
                  <div className="truncate text-[14px] text-parchment">
                    {a.action}
                    {a.target && <span className="text-gold/90"> · {a.target}</span>}
                  </div>
                  <div className="truncate text-[12.5px] text-parchment/50">{a.by}</div>
                </div>
                <span className="shrink-0 text-[12px] text-parchment/40" suppressHydrationWarning>
                  {ago(a.at)}
                </span>
              </li>
            ))}
            {!d.activity.length && <li className="px-5 py-6 text-parchment/50">Nothing yet. Payments, check-in fixes and edits show up here.</li>}
          </ul>
        </Panel>
      </div>
    </>
  );
}

function Attention({ href, n, label, show }: { href: string; n: number; label: string; show: boolean }) {
  if (!show) return null;
  return (
    <li>
      <Link href={href} className="group flex items-baseline gap-3 py-3">
        <span className={`adm-figure w-14 shrink-0 text-[28px] ${n > 0 ? "text-[#ffd875]" : "text-parchment/30"}`}>{num(Math.max(0, n))}</span>
        <span className="flex-1 text-[13.5px] text-parchment/70 group-hover:text-parchment">{label}</span>
        <span aria-hidden className="text-parchment/30 transition-transform group-hover:translate-x-0.5 group-hover:text-gold">
          →
        </span>
      </Link>
    </li>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="adm-label">{label}</div>
      <div className="adm-figure mt-1.5 text-[24px] text-parchment">{value}</div>
    </div>
  );
}
