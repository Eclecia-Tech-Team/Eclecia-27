import { one, requireArea } from "@/lib/admin/page-guard";
import { listActivity } from "@/lib/admin/queries";
import { PageHeader } from "@/components/admin/ui";
import { ActivityLog } from "@/components/admin/ActivityLog";

export const dynamic = "force-dynamic";
export const metadata = { title: "Activity" };

export default async function AdminActivityPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireArea("activity");
  const sp = await searchParams;
  const data = await listActivity({ q: one(sp.q), by: one(sp.by), page: Number(one(sp.page)) || 1 });
  return (
    <>
      <PageHeader eyebrow="House" title="Activity" sub="Who did what in the control room: payments, check-in fixes, edits, exports, mail, role changes. Kept for 180 days." />
      <ActivityLog data={data} />
    </>
  );
}
