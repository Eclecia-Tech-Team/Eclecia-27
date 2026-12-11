import { one, requireArea } from "@/lib/admin/page-guard";
import { can, canExport, eventScope } from "@/lib/admin/access";
import { listPayments } from "@/lib/admin/payments";
import { PageHeader } from "@/components/admin/ui";
import { PaymentsDesk } from "@/components/admin/PaymentsDesk";
import { adminPath } from "@/lib/admin/path";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payments" };

export default async function AdminPaymentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requireArea("payments");
  const raw = await searchParams;
  const f = { eventId: one(raw.event), status: one(raw.status), q: one(raw.q) };
  const scope = eventScope(admin);
  const data = await listPayments({ ...f, scope });
  const qs = new URLSearchParams(Object.entries({ event: f.eventId, status: f.status, q: f.q }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <>
      <PageHeader
        eyebrow="People"
        title="Payments"
        sub="Everything that has to be paid for: solo entries in paid events, and teams (the leader pays once, with their registration ID)."
        actions={
          canExport(admin) && (
          <>
            <a className="adm-btn" href={`${adminPath()}/export/payments?format=xlsx${qs ? `&${qs}` : ""}`}>
              Excel
            </a>
            <a className="adm-btn" href={`${adminPath()}/export/payments?format=csv${qs ? `&${qs}` : ""}`}>
              CSV
            </a>
          </>
          )
        }
      />
      <PaymentsDesk data={data} writable={can(admin, "payments", true) || can(admin, "registrations", true)} />
    </>
  );
}
