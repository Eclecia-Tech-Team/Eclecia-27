import { requireArea } from "@/lib/admin/page-guard";
import { can } from "@/lib/admin/access";
import { listCrew } from "@/lib/crew";
import { TEAM_GROUPS } from "@/constants/team";
import { PageHeader } from "@/components/admin/ui";
import { CrewManager } from "@/components/admin/CrewManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Team page" };

export default async function AdminCrewPage() {
  const admin = await requireArea("crew");
  const teams = await listCrew();
  const builtIn = { teams: TEAM_GROUPS.length, people: TEAM_GROUPS.reduce((n, g) => n + g.heads.length + g.leads.length + g.members.length, 0) };
  return (
    <>
      <PageHeader
        eyebrow="The fest"
        title="Team page"
        sub="Everyone on the public team page. Changes show on the site as soon as you save."
        actions={
          <a className="adm-btn" href="/team" target="_blank" rel="noopener">
            See the page
          </a>
        }
      />
      <CrewManager teams={teams} builtIn={builtIn} writable={can(admin, "crew", true)} />
    </>
  );
}
