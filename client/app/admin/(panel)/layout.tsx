import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/admin/session";
import { can } from "@/lib/admin/access";
import { navCounts } from "@/lib/admin/queries";
import { AdminShell } from "@/components/admin/AdminShell";

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  // Counters only for people who can act on them.
  const counts = can(admin, "payments") || can(admin, "ambassadors") ? await navCounts().catch(() => ({ payments: 0, ambassadors: 0 })) : { payments: 0, ambassadors: 0 };
  return (
    <AdminShell admin={admin} counts={counts}>
      {children}
    </AdminShell>
  );
}
