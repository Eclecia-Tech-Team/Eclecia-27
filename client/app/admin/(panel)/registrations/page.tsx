import { one, requireArea } from "@/lib/admin/page-guard";
import { can } from "@/lib/admin/access";
import { eventOptions, listRegistrations } from "@/lib/admin/queries";
import { listTeams } from "@/lib/admin/teams";
import { PageHeader } from "@/components/admin/ui";
import { RegistrationsDesk } from "@/components/admin/RegistrationsDesk";
import { ap } from "@/lib/admin/path";

export const dynamic = "force-dynamic";
export const metadata = { title: "Registrations" };

type SP = Record<string, string | string[] | undefined>;

export default async function AdminRegistrationsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const admin = await requireArea("registrations");
  const raw = await searchParams;
  const sp = { view: one(raw.view), event: one(raw.event), status: one(raw.status), kind: one(raw.kind), q: one(raw.q), qin: one(raw.qin), ref: one(raw.ref), page: one(raw.page), state: one(raw.state) };
  const teamsView = sp.view === "teams";
  const [events, data, teams] = await Promise.all([
    eventOptions(),
    teamsView ? null : listRegistrations({ eventId: sp.event, status: sp.status, kind: sp.kind, q: sp.q, qin: sp.qin, ref: sp.ref, page: Number(sp.page) || 1 }),
    teamsView ? listTeams({ eventId: sp.event, state: sp.state, q: sp.q }) : null,
  ]);
  const exportQs = new URLSearchParams(Object.entries({ event: sp.event, status: sp.status, kind: sp.kind, q: sp.q, qin: sp.qin, ref: sp.ref }).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <>
      <PageHeader
        eyebrow="People"
        title="Registrations"
        sub="Every entry, by person or by team. Open anyone to confirm, check in, fix or cancel."
        actions={
          <>
            <a className="adm-btn" href={ap(`/api/admin/export/registrations?format=xlsx${exportQs ? `&${exportQs}` : ""}`)}>
              Excel
            </a>
            <a className="adm-btn" href={ap(`/api/admin/export/registrations?format=csv${exportQs ? `&${exportQs}` : ""}`)}>
              CSV
            </a>
          </>
        }
      />
      <RegistrationsDesk
        data={data}
        teams={teams}
        events={events}
        initialPerson={one(raw.person)}
        initialTeam={one(raw.team)}
        perms={{
          manage: can(admin, "registrations", true),
          verify: can(admin, "registrations", true) || can(admin, "payments", true),
          checkin: can(admin, "checkin", true),
          editPeople: can(admin, "participants", true),
          mail: can(admin, "mail"),
        }}
      />
    </>
  );
}
