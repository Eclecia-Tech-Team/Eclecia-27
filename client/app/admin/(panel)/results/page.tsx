import Link from "next/link";
import { requireArea } from "@/lib/admin/page-guard";
import { listResults } from "@/lib/admin/queries";
import { getSettings } from "@/lib/settings";
import { categoryLabel } from "@/constants/event-categories";
import { Board, Cell, RankList, Reading, Readings, Split } from "@/components/admin/board";
import { Badge, Empty, PageHeader } from "@/components/admin/ui";
import { ResultsTable } from "@/components/admin/ResultsTable";
import { num } from "@/lib/admin/format";
import { ap } from "@/lib/admin/path";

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
      <Board>
        <Readings>
          <Reading label="Published" value={num(published)} note={`of ${num(events.length)} events`} tone="gold" />
          <Reading label="Drafts" value={num(drafts)} note="saved, not public" />
          <Reading label="Not started" value={num(events.length - published - drafts)} note="no winners entered" />
          <Reading label="Winners named" value={num(events.reduce((n, e) => n + (e.state === "published" ? e.winners : 0), 0))} note="on published results" />
          <Reading label="Team events" value={num(events.filter((e) => e.isTeamEvent).length)} note={`${num(events.filter((e) => e.isTeamEvent && e.state === "published").length)} published`} />
          <Reading label="Solo events" value={num(events.filter((e) => !e.isTeamEvent).length)} note={`${num(events.filter((e) => !e.isTeamEvent && e.state === "published").length)} published`} />
          <div className="flex flex-col gap-1.5">
            <span className="text-[11.5px] text-parchment/58">Public results page</span>
            <Badge tone={settings.resultsPublic ? "ok" : "bad"}>{settings.resultsPublic ? "Visible to everyone" : "Hidden"}</Badge>
            <Link href={ap("/admin/settings")} className="adm-link text-[12px]">
              Change in settings →
            </Link>
          </div>
        </Readings>
        <Cell span={6} title="Progress" meta={`${num(events.length)} events`}>
          <Split
            parts={[
              { name: "Published", n: published },
              { name: "Draft", n: drafts },
              { name: "Not started", n: events.length - published - drafts },
            ]}
          />
        </Cell>
        <Cell span={6} title="Published, by category">
          <RankList rows={events.filter((e) => e.state === "published")} by={(e) => categoryLabel(e.category)} limit={4} empty="Nothing published yet." />
        </Cell>
      </Board>
      {events.length ? (
        <ResultsTable events={events} />
      ) : (
        <Empty title="No events yet">Add events first; their results are entered here.</Empty>
      )}
    </>
  );
}
