import Link from "next/link";
import { requireArea } from "@/lib/admin/page-guard";
import { listResults } from "@/lib/admin/queries";
import { getSettings } from "@/lib/settings";
import { Badge, Empty, PageHeader, Stat, StatStrip } from "@/components/admin/ui";
import { ago, num } from "@/lib/admin/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Results" };

export default async function AdminResultsPage() {
  await requireArea("results");
  const [events, settings] = await Promise.all([listResults(), getSettings()]);
  const published = events.filter((e) => e.state === "published").length;
  const drafts = events.filter((e) => e.state === "draft").length;
  return (
    <>
      <PageHeader
        eyebrow="The fest"
        title="Results"
        sub="Published results appear on the event's own page and on the public results page."
        actions={
          <a className="adm-btn" href="/results" target="_blank" rel="noreferrer">
            Public page ↗
          </a>
        }
      />
      <StatStrip className="mb-6">
        <Stat label="Published" value={num(published)} sub={`of ${num(events.length)} events`} tone="gold" />
        <Stat label="Drafts" value={num(drafts)} />
        <Stat label="Not started" value={num(events.length - published - drafts)} />
        <div>
          <div className="adm-label">Public results page</div>
          <div className="mt-2.5">
            <Badge tone={settings.resultsPublic ? "ok" : "bad"}>{settings.resultsPublic ? "Visible to everyone" : "Hidden"}</Badge>
          </div>
          <Link href="/admin/settings" className="adm-link mt-2 inline-block text-[12.5px]">
            Change in settings →
          </Link>
        </div>
      </StatStrip>
      {events.length ? (
        <div className="adm-panel overflow-x-auto">
          <table className="adm-table min-w-[640px]">
            <thead>
              <tr>
                <th>Event</th>
                <th>World</th>
                <th>Winner</th>
                <th>Status</th>
                <th className="r">Edited</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td>
                    <Link href={`/admin/results/${e.id}`} className="font-medium text-parchment hover:text-[#ffd875]">
                      {e.name}
                    </Link>
                    <div className="text-[12px] text-parchment/45">{e.isTeamEvent ? "Team" : "Solo"}</div>
                  </td>
                  <td className="text-parchment/65">{e.category}</td>
                  <td className="max-w-[260px] truncate text-parchment/80">{e.headline || <span className="text-parchment/30">—</span>}</td>
                  <td>
                    {e.state === "published" ? (
                      <Badge tone="ok">Published · {e.winners}</Badge>
                    ) : e.state === "draft" ? (
                      <Badge tone="warn">Draft</Badge>
                    ) : (
                      <Badge tone="mute">Not started</Badge>
                    )}
                  </td>
                  <td className="r whitespace-nowrap text-[12.5px] text-parchment/50">{e.updatedAt ? ago(e.updatedAt) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No events yet">Add events first; their results are entered here.</Empty>
      )}
    </>
  );
}
