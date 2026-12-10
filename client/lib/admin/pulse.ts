import connect from "@/lib/mongoose";
import Registration from "@/lib/models/Registrations";
import User from "@/lib/models/User";
import { navCounts } from "@/lib/admin/queries";
import { getSettings } from "@/lib/settings";

/** The handful of live figures the status bar keeps on screen. Cheap: counts only. */
export async function readPulse() {
  await connect();
  const startOfDay = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date())}T00:00:00+05:30`);
  const [regs, today, confirmed, checkedIn, accounts, last, counts, settings] = await Promise.all([
    Registration.countDocuments(),
    Registration.countDocuments({ createdAt: { $gte: startOfDay } }),
    Registration.countDocuments({ verified: true }),
    Registration.countDocuments({ checkedIn: true }),
    User.countDocuments(),
    Registration.findOne().sort({ createdAt: -1 }).select("createdAt").lean<{ createdAt: Date }>(),
    navCounts(),
    getSettings(),
  ]);
  return {
    regs,
    today,
    confirmed,
    checkedIn,
    accounts,
    due: counts.payments,
    lastReg: last?.createdAt.toISOString() ?? null,
    open: settings.registrationsOpen,
    at: new Date().toISOString(),
  };
}
export type Pulse = Awaited<ReturnType<typeof readPulse>>;
