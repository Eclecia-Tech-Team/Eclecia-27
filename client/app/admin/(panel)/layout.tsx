import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/admin/session";
import { can, canSeeEventStats, canSeeOverview, canSeeStats } from "@/lib/admin/access";
import { readPulse } from "@/lib/admin/pulse";
import { navCounts } from "@/lib/admin/queries";
import { AdminShell } from "@/components/admin/AdminShell";
import { adminPath } from "@/lib/admin/path";

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const admin = await getAdmin();
  if (!admin) redirect(adminPath("/login"));
  // Counters only for people who can act on them.
  const none = { payments: 0, ambassadors: 0 };
  const [counts, pulse] = await Promise.all([
    canSeeStats(admin) && (can(admin, "payments") || can(admin, "ambassadors")) ? navCounts().catch(() => none) : none,
    canSeeOverview(admin) ? readPulse().catch(() => null) : null,
  ]);
  return (
    <AdminShell admin={admin} counts={counts} pulse={pulse} stats={canSeeEventStats(admin)}>
      {children}
    </AdminShell>
  );
}
