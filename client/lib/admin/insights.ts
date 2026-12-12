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
    events, perEvent, paidTeams, signups, regDays, providers, recentRegs, activity, heatRows, collegeRows, refRows, registrants,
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
      .select("eventName kind category isActive isTeamEvent isPaidEvent fees isFoodProvided teamLimit")
      .lean<{ _id: Id; eventName: string; kind?: string; category: string; isActive: boolean; isTeamEvent: boolean; isPaidEvent: boolean; fees?: number; isFoodProvided?: boolean; teamLimit?: number }[]>(),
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
      .limit(14)
      .populate("participant", "fullName username college")
      .populate("eventId", "eventName kind")
      .lean<{ _id: Id; participant: { fullName?: string; username: string; college?: string } | null; eventId: { eventName: string; kind?: string } | null; verified: boolean; registrationCode?: string; createdAt: Date }[]>(),
    AdminAction.find().sort({ createdAt: -1 }).limit(14).lean<{ _id: Id; by: string; action: string; target: string; createdAt: Date }[]>(),
    // When people register: weekday (1 = Monday) by hour, India time.
    Registration.aggregate<{ _id: { d: number; h: number }; n: number }>([
      { $group: { _id: { d: { $isoDayOfWeek: { date: "$createdAt", timezone: "Asia/Kolkata" } }, h: { $hour: { date: "$createdAt", timezone: "Asia/Kolkata" } } }, n: { $sum: 1 } } },
    ]),
    Registration.aggregate<{ _id: string | null; n: number; people: number }>([
      { $lookup: { from: User.collection.name, localField: "participant", foreignField: "_id", as: "u" } },
      { $unwind: "$u" },
      { $group: { _id: "$u.college", n: { $sum: 1 }, people: { $addToSet: "$participant" } } },
      { $project: { n: 1, people: { $size: "$people" } } },
      { $sort: { n: -1 } },
      { $limit: 40 },
    ]),
    Registration.aggregate<{ _id: string; n: number }>([
      { $match: { referredByCode: { $exists: true, $nin: [null, ""] } } },
      { $group: { _id: "$referredByCode", n: { $sum: 1 } } },
      { $sort: { n: -1 } },
      { $limit: 6 },
    ]),
    Registration.distinct("participant"),
  ]);
  const refNames = refRows.length
    ? await CampusAmbassador.find({ ambassadorCode: { $in: refRows.map((r) => r._id) } }).select("name college ambassadorCode").lean<{ name: string; college: string; ambassadorCode: string }[]>()
    : [];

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
  // A team counts as confirmed once every member's entry is confirmed (for paid events, once the team has paid).
  const teamsConfirmed = new Map(
    (
      await Registration.aggregate<{ _id: Id; n: number }>([
        { $match: { teamId: { $ne: null } } },
        { $group: { _id: "$teamId", e: { $first: "$eventId" }, all: { $min: { $cond: ["$verified", 1, 0] } } } },
        { $group: { _id: "$e", n: { $sum: "$all" } } },
      ])
    ).map((r) => [String(r._id), r.n]),
  );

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
    const teamsN = t?.total ?? 0;
    return {
      id: String(e._id),
      name: e.eventName,
      kind: e.kind ?? "",
      world: e.category,
      isActive: e.isActive,
      isTeamEvent: e.isTeamEvent,
      fee,
      total: s?.total ?? 0,
      verified: s?.verified ?? 0,
      checkedIn: s?.checkedIn ?? 0,
      entries: e.isTeamEvent ? (t?.total ?? 0) : (s?.solo ?? 0),
      /** What the event's bar counts: teams for a team event (one team, one entry), people otherwise. */
      units: e.isTeamEvent ? teamsN : (s?.total ?? 0),
      unitsConfirmed: e.isTeamEvent ? (teamsConfirmed.get(String(e._id)) ?? 0) : (s?.verified ?? 0),
      isPaidEvent: e.isPaidEvent,
      teams: teamsN,
      collected: paidUnits * fee,
      due: dueUnits * fee,
      dueUnits: e.isPaidEvent ? dueUnits : 0,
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

  // 7 rows (Mon..Sun) of 24 hours.
  const heat = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const r of heatRows) if (r._id.d >= 1 && r._id.d <= 7 && r._id.h >= 0 && r._id.h < 24) heat[r._id.d - 1][r._id.h] = r.n;
  // Colleges are typed by hand, so fold case and spacing before counting.
  const colleges = new Map<string, { name: string; n: number; people: number }>();
  for (const c of collegeRows) {
    const name = (c._id ?? "").trim().replace(/\s+/g, " ");
    const key = name.toLowerCase() || "—";
    const cur = colleges.get(key) ?? { name: name || "No college on file", n: 0, people: 0 };
    cur.n += c.n;
    cur.people += c.people;
    colleges.set(key, cur);
  }
  const refByCode = new Map(refNames.map((a) => [a.ambassadorCode, a]));

  return {
    registrants: registrants.length,
    heat,
    colleges: Array.from(colleges.values()).sort((a, b) => b.n - a.n).slice(0, 9),
    collegeCount: colleges.size,
    topRefs: refRows.map((r) => ({ code: r._id, n: r.n, name: refByCode.get(r._id)?.name ?? "Unknown code", college: refByCode.get(r._id)?.college ?? "" })),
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
      eventKind: r.eventId?.kind ?? "",
      college: r.participant?.college ?? "",
      code: r.registrationCode ?? "",
      verified: r.verified,
      at: r.createdAt.toISOString(),
    })),
    activity: activity.map((a) => ({ id: String(a._id), by: a.by, action: a.action, target: a.target, at: a.createdAt.toISOString() })),
  };
}
export type Dashboard = Awaited<ReturnType<typeof getDashboard>>;
