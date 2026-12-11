import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/admin/session";
import { can, canSeeOverview } from "@/lib/admin/access";
import { readPulse } from "@/lib/admin/pulse";
import { navCounts } from "@/lib/admin/queries";
import { AdminShell } from "@/components/admin/AdminShell";
import { ap } from "@/lib/admin/path";

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const admin = await getAdmin();
  if (!admin) redirect(ap("/admin/login"));
  // Counters only for people who can act on them.
  const counts = can(admin, "payments") || can(admin, "ambassadors") ? await navCounts().catch(() => ({ payments: 0, ambassadors: 0 })) : { payments: 0, ambassadors: 0 };
  const pulse = canSeeOverview(admin) ? await readPulse().catch(() => null) : null;
  return (
    <AdminShell admin={admin} counts={counts} pulse={pulse}>
      {children}
    </AdminShell>
  );
}
