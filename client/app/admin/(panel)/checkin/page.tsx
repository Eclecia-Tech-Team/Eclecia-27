import { one, requireArea } from "@/lib/admin/page-guard";
import { eventOptions, listEvents } from "@/lib/admin/queries";
import { Board, Cell, Reading, Readings } from "@/components/admin/board";
import { PageHeader } from "@/components/admin/ui";
import { CheckInDesk } from "@/components/admin/CheckInDesk";
import { adminPath } from "@/lib/admin/path";

export const dynamic = "force-dynamic";
export const metadata = { title: "Check-in" };

export default async function CheckInPage({ searchParams }: { searchParams: Promise<{ event?: string | string[] }> }) {
  await requireArea("checkin");
  // Gate figures are for everyone at the desk, volunteers included: they are check-in numbers only.
  const stats = true;
  const [events, rows, { event }] = await Promise.all([eventOptions(), listEvents(), searchParams]);
  const gate = rows.filter((e) => e.verified > 0).sort((a, b) => b.verified - a.verified);
  const confirmed = rows.reduce((n, e) => n + e.verified, 0);
  const inside = rows.reduce((n, e) => n + e.checkedIn, 0);
  return (
    <>
      <PageHeader eyebrow="On the day" title="Check-in" sub="Scan the pass QR from the participant's profile. Works on any phone; add this page to the home screen for a full-screen desk." />
      <CheckInDesk
        events={events}
        initialEventId={events.some((e) => e.id === one(event)) ? one(event) : ""}
        gate={
        stats && (
        <Board className="adm-ci-gate !mb-0">
          <Readings>
            <Reading label="Checked in" value={inside.toLocaleString("en-IN")} note={`of ${confirmed.toLocaleString("en-IN")} confirmed`} tone="gold" />
            <Reading label="Still to arrive" value={Math.max(0, confirmed - inside).toLocaleString("en-IN")} note="confirmed, not in" />
            <Reading label="Through the gate" value={confirmed ? `${Math.round((inside / confirmed) * 100)}%` : "0%"} note="all events" />
            <Reading label="Events with entries" value={String(gate.length)} note={`of ${rows.length}`} />
          </Readings>
          <Cell span={12} pad={false} title="Gate, event by event" meta="as of page load">
            {gate.length ? (
              <div className="overflow-x-auto">
                <table className="adm-table adm-matrix">
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Type</th>
                      <th className="w-[30%]">In / confirmed</th>
                      <th className="r">Left</th>
                      <th>Venue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {gate.map((e) => (
                      <tr key={e.id}>
                        <td className="whitespace-nowrap">
                          <a href={`${adminPath()}/checkin?event=${e.id}`} className="font-medium text-parchment hover:text-[#ffd875]">
                            {e.name}
                          </a>
                        </td>
                        <td className="max-w-[160px] truncate text-parchment/60">{e.kind || e.category}</td>
                        <td>
                          <div className="adm-bar">
                            <u>
                              <s style={{ width: "100%" }} />
                              <s style={{ width: `${(e.checkedIn / e.verified) * 100}%` }} />
                            </u>
                            <span className="w-[52px] text-right text-parchment/85">
                              {e.checkedIn}
                              <span className="text-parchment/40"> / {e.verified}</span>
                            </span>
                          </div>
                        </td>
                        <td className="r">{e.verified - e.checkedIn}</td>
                        <td className="max-w-[160px] truncate text-parchment/60">{e.venue || <span className="adm-zero">not set</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="adm-cell-body text-[12.5px] text-parchment/50">No confirmed entries yet, so nobody to let in.</p>
            )}
          </Cell>
        </Board>
        )
        }
      />
    </>
  );
}
