import { one, requireArea } from "@/lib/admin/page-guard";
import { can, canExport } from "@/lib/admin/access";
import { listAmbassadors } from "@/lib/admin/ambassadors";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/admin/ui";
import { AmbassadorsDesk } from "@/components/admin/AmbassadorsDesk";
import { adminPath } from "@/lib/admin/path";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ambassadors" };

export default async function AdminAmbassadorsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requireArea("ambassadors");
  const sp = await searchParams;
  const f = { q: one(sp.q), status: one(sp.status) };
  const [all, settings] = await Promise.all([listAmbassadors(), getSettings()]);
  const q = f.q.trim().toLowerCase();
  // Rank comes from the full board, so a filtered row still shows its real position.
  const ranked = all.map((a, i) => ({ ...a, rank: i + 1 }));
  const rows = ranked.filter((a) => (!f.status || a.status === f.status) && (!q || `${a.name} ${a.college} ${a.code} ${a.email}`.toLowerCase().includes(q)));
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <>
      <PageHeader
        eyebrow="People"
        title="Ambassadors"
        sub="The campus ambassador programme: who's in, whose code is bringing people, and who has earned what was promised."
        actions={
          canExport(admin) && (
          <>
            <a className="adm-btn" href={`${adminPath()}/export/ambassadors?format=xlsx${qs ? `&${qs}` : ""}`}>
              Excel
            </a>
            <a className="adm-btn" href={`${adminPath()}/export/ambassadors?format=csv${qs ? `&${qs}` : ""}`}>
              CSV
            </a>
          </>
          )
        }
      />
      <AmbassadorsDesk
        rows={rows}
        totals={{
          all: all.length,
          active: all.filter((a) => a.status === "active").length,
          pending: all.filter((a) => a.status === "pending").length,
          suspended: all.filter((a) => a.status === "suspended").length,
          referrals: all.reduce((n, a) => n + a.referrals, 0),
          confirmed: all.reduce((n, a) => n + a.confirmed, 0),
          colleges: new Set(all.map((a) => a.college.trim().toLowerCase())).size,
        }}
        programOpen={settings.ambassadorProgramOpen}
        autoApprove={settings.ambassadorAutoApprove}
        writable={can(admin, "ambassadors", true)}
        canMail={can(admin, "mail", true)}
        canSeeRegs={can(admin, "registrations")}
      />
    </>
  );
}
