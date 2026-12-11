import Link from "next/link";
import { requireArea } from "@/lib/admin/page-guard";
import { can } from "@/lib/admin/access";
import { listEvents } from "@/lib/admin/queries";
import { Empty, PageHeader } from "@/components/admin/ui";
import { EventsTable } from "@/components/admin/EventsTable";
import { ap } from "@/lib/admin/path";

export const dynamic = "force-dynamic";
export const metadata = { title: "Events" };

export default async function AdminEventsPage() {
  const admin = await requireArea("events");
  const events = await listEvents();
  const writable = can(admin, "events", true);
  return (
    <>
      <PageHeader
        eyebrow="The fest"
        title="Events"
        sub="Everything a participant sees on an event's page: details, schedule, rules, fees and whether registration is open."
        actions={
          writable && (
            <Link href={ap("/admin/events/new")} className="adm-btn" data-variant="primary">
              New event
            </Link>
          )
        }
      />
      {events.length ? <EventsTable events={events} writable={writable} /> : <Empty title="No events yet">Create one, or run `bun run seed:events` to load the line-up.</Empty>}
    </>
  );
}
