"use server";

import { getAdmin } from "@/lib/admin/session";
import { canSeeOverview } from "@/lib/admin/access";
import { readPulse, type Pulse } from "@/lib/admin/pulse";

/** Fresh figures for the status bar. Only for people who can see the overview. */
export async function getPulse(): Promise<Pulse | null> {
  const admin = await getAdmin();
  if (!admin || !canSeeOverview(admin)) return null;
  return readPulse().catch(() => null);
}
