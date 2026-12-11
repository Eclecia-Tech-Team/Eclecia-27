import Link from "next/link";
import { requireArea } from "@/lib/admin/page-guard";
import { can, canSeeEventStats, eventScope } from "@/lib/admin/access";
import { listEvents } from "@/lib/admin/queries";
import { Empty, PageHeader } from "@/components/admin/ui";
import { EventsTable } from "@/components/admin/EventsTable";
import { adminPath } from "@/lib/admin/path";

export const dynamic = "force-dynamic";
export const metadata = { title: "Events" };

export default async function AdminEventsPage() {
  const admin = await requireArea("events");
  const scope = eventScope(admin);
  const all = await listEvents();
  const events = scope ? all.filter((e) => scope.includes(e.id)) : all;
  const writable = can(admin, "events", true);
  return (
    <>
      <PageHeader
        eyebrow="The fest"
        title="Events"
        sub={scope ? "The events you look after: details, schedule, rules and how entries are going." : "Everything a participant sees on an event's page: details, schedule, rules, fees and whether registration is open."}
        actions={
          writable && (
            <Link href={adminPath("/events/new")} className="adm-btn" data-variant="primary">
              New event
            </Link>
          )
        }
      />
      {events.length ? <EventsTable events={events} writable={writable} stats={canSeeEventStats(admin)} entriesLink={can(admin, "registrations")} /> : <Empty title={scope ? "No events assigned" : "No events yet"}>{scope ? "Ask an admin to assign you your events." : "Create one, or run `bun run seed:events` to load the line-up."}</Empty>}
    </>
  );
}
