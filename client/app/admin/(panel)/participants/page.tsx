import { one, requireArea } from "@/lib/admin/page-guard";
import { can, canExport } from "@/lib/admin/access";
import { listParticipants, participantTotals } from "@/lib/admin/queries";
import { PageHeader } from "@/components/admin/ui";
import { ParticipantsDesk } from "@/components/admin/ParticipantsDesk";
import { adminPath } from "@/lib/admin/path";

export const dynamic = "force-dynamic";
export const metadata = { title: "Participants" };

export default async function AdminParticipantsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requireArea("participants");
  const sp = await searchParams;
  const filter = one(sp.filter);
  const [data, totals] = await Promise.all([listParticipants({ q: one(sp.q), qin: one(sp.qin), filter, page: Number(one(sp.page)) || 1 }), participantTotals()]);
  return (
    <>
      <PageHeader
        eyebrow="People"
        title="Participants"
        sub="Everyone with an account. Open a person to see their registrations, fix their details, or contact them."
        actions={
          canExport(admin) && (
          <>
            <a className="adm-btn" href={`${adminPath()}/export/participants?format=xlsx${filter ? `&filter=${filter}` : ""}`}>
              Excel
            </a>
            <a className="adm-btn" href={`${adminPath()}/export/participants?format=csv${filter ? `&filter=${filter}` : ""}`}>
              CSV
            </a>
          </>
          )
        }
      />
      <ParticipantsDesk
        data={data}
        totals={totals}
        initialPerson={one(sp.person)}
        perms={{
          editPeople: can(admin, "participants", true),
          manageRegs: can(admin, "registrations", true),
          verify: can(admin, "registrations", true) || can(admin, "payments", true),
          checkin: can(admin, "checkin", true),
          mail: can(admin, "mail", true),
        }}
      />
    </>
  );
}
