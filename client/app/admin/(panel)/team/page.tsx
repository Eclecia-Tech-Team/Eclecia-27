import { requireArea } from "@/lib/admin/page-guard";
import { eventOptions, listAdmins } from "@/lib/admin/queries";
import { PageHeader } from "@/components/admin/ui";
import { AdminsManager } from "@/components/admin/AdminsManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admins" };

export default async function AdminTeamPage() {
  const me = await requireArea("admins");
  const [admins, events] = await Promise.all([listAdmins(), eventOptions()]);
  return (
    <>
      <PageHeader eyebrow="House" title="Admins" sub="Who can open the control room, and what each person can touch." />
      <AdminsManager admins={admins} meId={me.id} events={events} />
    </>
  );
}
