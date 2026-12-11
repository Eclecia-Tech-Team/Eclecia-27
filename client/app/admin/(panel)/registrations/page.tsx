import { one, requireArea } from "@/lib/admin/page-guard";
import { can, canExport, eventScope } from "@/lib/admin/access";
import { eventOptions, listEntries } from "@/lib/admin/queries";
import { PageHeader } from "@/components/admin/ui";
import { RegistrationsDesk } from "@/components/admin/RegistrationsDesk";
import { adminPath } from "@/lib/admin/path";

export const dynamic = "force-dynamic";
export const metadata = { title: "Registrations" };

type SP = Record<string, string | string[] | undefined>;

export default async function AdminRegistrationsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const admin = await requireArea("registrations");
  const raw = await searchParams;
  const sp = { event: one(raw.event), status: one(raw.status), kind: one(raw.kind), q: one(raw.q), ref: one(raw.ref), page: one(raw.page) };
  // Event POCs see only their own events' entries; the server enforces it in each query.
  const scope = eventScope(admin);
  const allEvents = await eventOptions();
  const mine = scope ? allEvents.filter((e) => scope.includes(e.id)) : allEvents;
  // Only the tabs that can hold anything: an Event POC with only team events never sees an empty Solo tab.
  const tabs = scope ? (["solo", "team"] as const).filter((k) => mine.some((e) => e.isTeamEvent === (k === "team"))) : (["solo", "team"] as const);
  const kind: "solo" | "team" = tabs.length === 1 ? tabs[0] : sp.kind === "team" ? "team" : "solo";
  const events = mine.filter((e) => e.isTeamEvent === (kind === "team"));
  const data = await listEntries({ eventId: sp.event, scope, kind, status: sp.status, q: sp.q, ref: sp.ref, page: Number(sp.page) || 1 });
  // The download is one line per person (phone numbers and all), filtered the same way.
  const exportQs = new URLSearchParams(Object.entries({ event: sp.event, status: sp.status, kind, q: sp.q, ref: sp.ref }).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <>
      <PageHeader
        eyebrow="People"
        title="Registrations"
        sub={scope ? "Everyone registered for your events: solo entries, and teams with their members." : "Solo entries, and teams with their members. Open anyone to confirm, check in, fix or cancel."}
        actions={
          canExport(admin, "registrations") && (
          <>
            <a className="adm-btn" href={`${adminPath()}/export/registrations?format=xlsx${exportQs ? `&${exportQs}` : ""}`}>
              Excel
            </a>
            <a className="adm-btn" href={`${adminPath()}/export/registrations?format=csv${exportQs ? `&${exportQs}` : ""}`}>
              CSV
            </a>
          </>
          )
        }
      />
      <RegistrationsDesk
        data={data}
        tab={kind}
        tabs={[...tabs]}
        events={events}
        initialPerson={one(raw.person)}
        initialTeam={one(raw.team)}
        perms={{
          manage: can(admin, "registrations", true),
          verify: can(admin, "registrations", true) || can(admin, "payments", true),
          checkin: can(admin, "checkin", true),
          editPeople: can(admin, "participants", true),
          mail: can(admin, "mail", true),
        }}
      />
    </>
  );
}
