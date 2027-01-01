import { one, requireArea } from "@/lib/admin/page-guard";
import { can, canExport, eventScope } from "@/lib/admin/access";
import { eventOptions, listEntries, type EntriesData } from "@/lib/admin/queries";
import { PageHeader } from "@/components/admin/ui";
import { ExportLinks, RegistrationsDesk } from "@/components/admin/RegistrationsDesk";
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
  // Both tabs load together, so switching between them needs no trip to the server.
  // The tab you're on gets your filters; the other loads as switching would leave it
  // (search and ambassador kept, event, status and page cleared).
  const other = tabs.find((k) => k !== kind);
  const [current, second] = await Promise.all([
    listEntries({ eventId: sp.event, scope, kind, status: sp.status, q: sp.q, ref: sp.ref, page: Number(sp.page) || 1, group: one(raw.group) }),
    other ? listEntries({ scope, kind: other, q: sp.q, ref: sp.ref }) : Promise.resolve(null),
  ]);
  const data = { [kind]: current, ...(other && second ? { [other]: second } : {}) } as Partial<Record<"solo" | "team", EntriesData>>;
  const events = { solo: mine.filter((e) => !e.isTeamEvent), team: mine.filter((e) => e.isTeamEvent) };

  return (
    <>
      <PageHeader
        eyebrow="People"
        title="Registrations"
        sub={scope ? "Everyone registered for your events: solo entries, and teams with their members." : "Solo entries, and teams with their members. Open anyone to confirm, check in, fix or cancel."}
        actions={canExport(admin, "registrations") && <ExportLinks base={`${adminPath()}/export/registrations`} fallbackKind={kind} />}
      />
      <RegistrationsDesk
        data={data}
        tab={kind}
        filtered={Boolean(sp.event || sp.status || (Number(sp.page) || 1) > 1 || one(raw.group))}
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
