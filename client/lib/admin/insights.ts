import mongoose from "mongoose";
import connect from "@/lib/mongoose";
import Event from "@/lib/models/Events";
import Registration from "@/lib/models/Registrations";
import Team from "@/lib/models/Team";
import User from "@/lib/models/User";
import CampusAmbassador from "@/lib/models/CampusAmbassador";
import AdminAction from "@/lib/models/AdminAction";

const DAYS = 30;
const istDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
const byDay = (field = "$createdAt") => ({ $dateToString: { format: "%Y-%m-%d", date: field, timezone: "Asia/Kolkata" } });

type Id = mongoose.Types.ObjectId;

/** Everything the overview shows, in one round of queries. */
export async function getDashboard() {
  await connect();
  const since = new Date(Date.now() - DAYS * 86_400_000);

  const [
    users, complete, emailVerified, regs, verified, checkedIn, teams, ambassadors, activeAmbassadors, referred,
    events, perEvent, paidTeams, signups, regDays, providers, recentRegs, activity,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ isProfileComplete: true }),
    User.countDocuments({ verified: true }),
    Registration.countDocuments(),
    Registration.countDocuments({ verified: true }),
    Registration.countDocuments({ checkedIn: true }),
    Team.countDocuments(),
    CampusAmbassador.countDocuments(),
    CampusAmbassador.countDocuments({ status: "active" }),
    Registration.countDocuments({ referredByCode: { $exists: true, $nin: [null, ""] } }),
    Event.find()
      .select("eventName category isActive isTeamEvent isPaidEvent fees isFoodProvided teamLimit")
      .lean<{ _id: Id; eventName: string; category: string; isActive: boolean; isTeamEvent: boolean; isPaidEvent: boolean; fees?: number; isFoodProvided?: boolean; teamLimit?: number }[]>(),
    Registration.aggregate<{ _id: Id; total: number; verified: number; checkedIn: number; solo: number; soloVerified: number }>([
      {
        $group: {
          _id: "$eventId",
          total: { $sum: 1 },
          verified: { $sum: { $cond: ["$verified", 1, 0] } },
          checkedIn: { $sum: { $cond: ["$checkedIn", 1, 0] } },
          solo: { $sum: { $cond: ["$isInTeam", 0, 1] } },
          soloVerified: { $sum: { $cond: [{ $and: ["$verified", { $not: "$isInTeam" }] }, 1, 0] } },
        },
      },
    ]),
    Team.aggregate<{ _id: { e: Id; s: string | null }; n: number }>([{ $group: { _id: { e: "$eventId", s: "$paymentStatus" }, n: { $sum: 1 } } }]),
    User.aggregate<{ _id: string; n: number }>([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: byDay(), n: { $sum: 1 } } }]),
    Registration.aggregate<{ _id: string; n: number }>([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: byDay(), n: { $sum: 1 } } }]),
    User.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$provider", n: { $sum: 1 } } }]),
    Registration.find()
      .sort({ createdAt: -1 })
      .limit(8)
      .populate("participant", "fullName username")
      .populate("eventId", "eventName")
      .lean<{ _id: Id; participant: { fullName?: string; username: string } | null; eventId: { eventName: string } | null; verified: boolean; createdAt: Date }[]>(),
    AdminAction.find().sort({ createdAt: -1 }).limit(8).lean<{ _id: Id; by: string; action: string; target: string; createdAt: Date }[]>(),
  ]);

  const stat = new Map(perEvent.map((r) => [String(r._id), r]));
  const teamStat = new Map<string, { total: number; paid: number; pending: number }>();
  for (const t of paidTeams) {
    const k = String(t._id.e);
    const cur = teamStat.get(k) ?? { total: 0, paid: 0, pending: 0 };
    cur.total += t.n;
    if (t._id.s === "completed") cur.paid += t.n;
    if (t._id.s === "pending" || t._id.s === "failed") cur.pending += t.n;
    teamStat.set(k, cur);
  }

  // Money: a solo entry pays the fee once verified; a team pays once, when its payment is completed.
  let collected = 0;
  let pending = 0;
  let awaiting = 0;
  const eventRows = events.map((e) => {
    const s = stat.get(String(e._id));
    const t = teamStat.get(String(e._id));
    const fee = e.isPaidEvent ? (e.fees ?? 0) : 0;
    const paidUnits = e.isTeamEvent ? (t?.paid ?? 0) : (s?.soloVerified ?? 0);
    const dueUnits = e.isTeamEvent ? (t?.pending ?? 0) : (s?.solo ?? 0) - (s?.soloVerified ?? 0);
    // Counted for every paid event, even one whose fee hasn't been entered yet, so this matches the payments desk.
    if (e.isPaidEvent) awaiting += dueUnits;
    collected += paidUnits * fee;
    pending += dueUnits * fee;
    return {
      id: String(e._id),
      name: e.eventName,
      world: e.category,
      isActive: e.isActive,
      isTeamEvent: e.isTeamEvent,
      fee,
      total: s?.total ?? 0,
      verified: s?.verified ?? 0,
      checkedIn: s?.checkedIn ?? 0,
      entries: e.isTeamEvent ? (t?.total ?? 0) : (s?.solo ?? 0),
      cap: e.teamLimit ?? null,
    };
  });

  const su = new Map(signups.map((d) => [d._id, d.n]));
  const rd = new Map(regDays.map((d) => [d._id, d.n]));
  const days = Array.from({ length: DAYS }, (_, i) => istDay(new Date(Date.now() - (DAYS - 1 - i) * 86_400_000))).map((date) => ({
    date,
    signups: su.get(date) ?? 0,
    registrations: rd.get(date) ?? 0,
  }));

  const worlds = new Map<string, { events: number; registrations: number }>();
  for (const e of eventRows) {
    const w = worlds.get(e.world) ?? { events: 0, registrations: 0 };
    w.events += 1;
    w.registrations += e.total;
    worlds.set(e.world, w);
  }

  return {
    users,
    complete,
    emailVerified,
    regs,
    verified,
    checkedIn,
    teams,
    inTeams: eventRows.filter((e) => e.isTeamEvent).reduce((n, e) => n + e.total, 0),
    events: events.length,
    open: events.filter((e) => e.isActive).length,
    paidEvents: events.filter((e) => e.isPaidEvent).length,
    teamEvents: events.filter((e) => e.isTeamEvent).length,
    ambassadors,
    activeAmbassadors,
    referred,
    collected,
    pending,
    awaiting,
    days,
    today: days[days.length - 1],
    week: days.slice(-7).reduce((a, d) => ({ signups: a.signups + d.signups, registrations: a.registrations + d.registrations }), { signups: 0, registrations: 0 }),
    eventRows: eventRows.sort((a, b) => b.total - a.total),
    worlds: Array.from(worlds, ([name, v]) => ({ name, ...v })).sort((a, b) => b.registrations - a.registrations),
    providers: providers.map((p) => ({ name: p._id === "google" ? "Google" : "Email + password", n: p.n })),
    recentRegs: recentRegs.map((r) => ({
      id: String(r._id),
      who: r.participant?.fullName || r.participant?.username || "(deleted user)",
      event: r.eventId?.eventName ?? "(deleted event)",
      verified: r.verified,
      at: r.createdAt.toISOString(),
    })),
    activity: activity.map((a) => ({ id: String(a._id), by: a.by, action: a.action, target: a.target, at: a.createdAt.toISOString() })),
  };
}
export type Dashboard = Awaited<ReturnType<typeof getDashboard>>;
