import { notFound, redirect } from "next/navigation";
import { getAdmin } from "@/lib/admin/session";
import { can, canManageAdmins, canSeeActivity, canSeeOverview, homeFor, inScope, type AdminArea, type AdminIdentity } from "@/lib/admin/access";
import { adminPath } from "@/lib/admin/path";

export type PageGate = AdminArea | "admins" | "activity" | "overview";

export const allowedGate = (admin: AdminIdentity, gate: PageGate, write = false) =>
  gate === "overview" ? canSeeOverview(admin) : gate === "admins" ? canManageAdmins(admin) : gate === "activity" ? canSeeActivity(admin) : can(admin, gate, write);

/** For panel pages: the admin, or off to sign-in / their home if this area isn't theirs. */
export async function requireArea(area: PageGate, write = false): Promise<AdminIdentity> {
  const admin = await getAdmin();
  if (!admin) redirect(adminPath("/login"));
  if (!allowedGate(admin, area, write)) redirect(adminPath(homeFor(admin)));
  return admin;
}

/** For a page about one event: 404 unless this person may see that event (Event POCs see only theirs). */
export function requireEvent(admin: AdminIdentity, eventId: string) {
  if (!inScope(admin, eventId)) notFound();
}

/** First value of a search param that may arrive repeated (?q=a&q=b). */
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
