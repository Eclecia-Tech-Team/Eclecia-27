import mongoose from "mongoose";
import connect from "@/lib/mongoose";
import Registration from "@/lib/models/Registrations";
import Team from "@/lib/models/Team";
import User from "@/lib/models/User";
import CampusAmbassador from "@/lib/models/CampusAmbassador";

type Id = mongoose.Types.ObjectId;
const isId = (id: unknown): id is string => typeof id === "string" && /^[a-f\d]{24}$/i.test(id);
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface TeamRow {
  id: string;
  name: string;
  code: string;
  eventId: string;
  eventName: string;
  eventKind: string;
  paid: boolean;
  fee: number;
  payment: "pending" | "completed" | "failed" | null;
  size: number;
  min: number;
  max: number;
  verified: number;
  checkedIn: number;
  leader: string;
  leaderEmail: string;
  payCode: string;
  createdAt: string;
}

type TeamDoc = {
  _id: Id;
  teamName?: string;
  teamCode: string;
  paymentStatus?: TeamRow["payment"];
  teamLeader: { _id: Id; fullName?: string; username: string; email: string } | null;
  team: Id[];
  eventId: { _id: Id; eventName: string; kind?: string; isPaidEvent: boolean; fees?: number; minMembersPerTeam?: number; maxMembersPerTeam?: number } | null;
  createdAt: Date;
};

/** Teams, newest first. Filter by event, completeness or payment; search name, code or leader. */
export async function listTeams(f: { eventId?: string; state?: string; q?: string; ids?: string[]; /** Event POC: only these events. */ scope?: string[] | null }): Promise<TeamRow[]> {
  await connect();
  const query: Record<string, unknown> = {};
  if (f.ids) query._id = { $in: f.ids.filter(isId).map((i) => new mongoose.Types.ObjectId(i)) };
  if (isId(f.eventId)) query.eventId = new mongoose.Types.ObjectId(f.eventId);
  if (f.scope) {
    const scope = f.scope.filter(isId);
    if (!isId(f.eventId)) query.eventId = { $in: scope.map((i) => new mongoose.Types.ObjectId(i)) };
    else if (!scope.includes(f.eventId)) query.eventId = { $in: [] };
  }
  if (f.state === "pending" || f.state === "completed" || f.state === "failed") query.paymentStatus = f.state;
  const q = f.q?.trim();
  if (q) {
    const re = new RegExp(escapeRe(q), "i");
    const leaders = await User.find({ $or: [{ fullName: re }, { username: re }, { email: re }] }).select("_id").limit(500).lean<{ _id: Id }[]>();
    query.$or = [{ teamName: re }, { teamCode: re }, { teamLeader: { $in: leaders.map((l) => l._id) } }];
  }
  const teams = await Team.find(query)
    .populate("teamLeader", "fullName username email")
    .populate("eventId", "eventName kind isPaidEvent fees minMembersPerTeam maxMembersPerTeam")
    .sort({ createdAt: -1 })
    .limit(1000)
    .lean<TeamDoc[]>();

  // Both read the same teams, so they go together.
  const [stats, leaderRegs] = await Promise.all([
    Registration.aggregate<{ _id: Id; verified: number; checkedIn: number }>([
      { $match: { teamId: { $in: teams.map((t) => t._id) } } },
      { $group: { _id: "$teamId", verified: { $sum: { $cond: ["$verified", 1, 0] } }, checkedIn: { $sum: { $cond: ["$checkedIn", 1, 0] } } } },
    ]),
    Registration.find({ teamId: { $in: teams.map((t) => t._id) }, participant: { $in: teams.map((t) => t.teamLeader?._id).filter(Boolean) } })
      .select("teamId participant registrationCode")
      .lean<{ teamId: Id; participant: Id; registrationCode?: string }[]>(),
  ]);
  const stat = new Map(stats.map((s) => [String(s._id), s]));
  const payCode = new Map(leaderRegs.map((r) => [`${r.teamId}:${r.participant}`, r.registrationCode ?? ""]));

  const rows = teams.map((t) => {
    const s = stat.get(String(t._id));
    const min = t.eventId?.minMembersPerTeam ?? 1;
    return {
      id: String(t._id),
      name: t.teamName ?? "",
      code: t.teamCode,
      eventId: t.eventId ? String(t.eventId._id) : "",
      eventName: t.eventId?.eventName ?? "(deleted event)",
      eventKind: t.eventId?.kind ?? "",
      paid: Boolean(t.eventId?.isPaidEvent),
      fee: t.eventId?.fees ?? 0,
      payment: t.paymentStatus ?? null,
      size: t.team?.length ?? 0,
      min,
      max: t.eventId?.maxMembersPerTeam ?? min,
      verified: s?.verified ?? 0,
      checkedIn: s?.checkedIn ?? 0,
      leader: t.teamLeader?.fullName || t.teamLeader?.username || "(no leader)",
      leaderEmail: t.teamLeader?.email ?? "",
      payCode: t.teamLeader ? (payCode.get(`${t._id}:${t.teamLeader._id}`) ?? "") : "",
      createdAt: t.createdAt.toISOString(),
    };
  });
  if (f.state === "incomplete") return rows.filter((r) => r.size < r.min);
  if (f.state === "complete") return rows.filter((r) => r.size >= r.min);
  return rows;
}

export interface TeamDetail extends TeamRow {
  members: {
    regId: string;
    userId: string;
    name: string;
    username: string;
    email: string;
    phone: string;
    college: string;
    avatar: number | null;
    isLeader: boolean;
    verified: boolean;
    checkedIn: boolean;
    regCode: string;
    referredBy: string;
  }[];
}

export type TeamMember = TeamDetail["members"][number];

/** Every member of these teams, leader first, in one query. */
export async function membersOf(rows: TeamRow[]): Promise<Map<string, TeamMember[]>> {
  const out = new Map<string, TeamMember[]>(rows.map((t) => [t.id, []]));
  if (!rows.length) return out;
  await connect();
  const ids = rows.map((t) => new mongoose.Types.ObjectId(t.id));
  const [regs, leaders] = await Promise.all([
    Registration.find({ teamId: { $in: ids } })
      .populate("participant", "fullName username email phoneNumber college avatar")
      .sort({ createdAt: 1 })
      .lean<
        {
          _id: Id;
          teamId: Id;
          participant: { _id: Id; fullName?: string; username: string; email: string; phoneNumber?: string; college?: string; avatar?: number } | null;
          verified: boolean;
          checkedIn: boolean;
          registrationCode?: string;
          referredByCode?: string;
        }[]
      >(),
    Team.find({ _id: { $in: ids } }).select("teamLeader").lean<{ _id: Id; teamLeader: Id }[]>(),
  ]);
  const leaderOf = new Map(leaders.map((t) => [String(t._id), String(t.teamLeader)]));
  for (const r of regs) {
    if (!r.participant) continue;
    const p = r.participant;
    out.get(String(r.teamId))?.push({
      regId: String(r._id),
      userId: String(p._id),
      name: p.fullName || p.username,
      username: p.username,
      email: p.email,
      phone: p.phoneNumber ?? "",
      college: p.college ?? "",
      avatar: p.avatar ?? null,
      isLeader: leaderOf.get(String(r.teamId)) === String(p._id),
      verified: r.verified,
      checkedIn: r.checkedIn,
      regCode: r.registrationCode ?? "",
      referredBy: r.referredByCode ?? "",
    });
  }
  for (const list of out.values()) list.sort((a, b) => Number(b.isLeader) - Number(a.isLeader));
  return out;
}

export async function getTeamDetail(id: string): Promise<TeamDetail | null> {
  if (!isId(id)) return null;
  await connect();
  const [row] = await listTeams({ ids: [id] });
  if (!row) return null;
  return { ...row, members: (await membersOf([row])).get(row.id) ?? [] };
}

/* ---------- One person, everything about them ---------- */

export async function getPersonDetail(id: string) {
  if (!isId(id)) return null;
  await connect();
  const user = await User.findById(id)
    .select("username email fullName phoneNumber college stream provider verified isProfileComplete avatar createdAt")
    .lean<{
      _id: Id;
      username: string;
      email: string;
      fullName?: string;
      phoneNumber?: string;
      college?: string;
      stream?: string;
      provider?: string;
      verified?: boolean;
      isProfileComplete?: boolean;
      avatar?: number;
      createdAt: Date;
    }>();
  if (!user) return null;
  const [regs, ambassador] = await Promise.all([
    Registration.find({ participant: id })
      .populate("eventId", "eventName kind isPaidEvent fees")
      .populate("teamId", "teamName teamCode teamLeader paymentStatus")
      .sort({ createdAt: -1 })
      .lean<
        {
          _id: Id;
          eventId: { _id: Id; eventName: string; kind?: string; isPaidEvent: boolean; fees?: number } | null;
          teamId: { _id: Id; teamName?: string; teamCode: string; teamLeader: Id; paymentStatus?: string } | null;
          verified: boolean;
          checkedIn: boolean;
          checkedInAt?: Date;
          foodServedCount?: number;
          registrationCode?: string;
          referredByCode?: string;
          createdAt: Date;
        }[]
      >(),
    CampusAmbassador.findOne({ userId: id }).select("ambassadorCode status referralCount").lean<{ _id: Id; ambassadorCode: string; status: string; referralCount: number }>(),
  ]);
  return {
    id: String(user._id),
    username: user.username,
    email: user.email,
    fullName: user.fullName ?? "",
    phone: user.phoneNumber ?? "",
    college: user.college ?? "",
    stream: user.stream ?? "",
    provider: user.provider ?? "credentials",
    verified: Boolean(user.verified),
    complete: Boolean(user.isProfileComplete),
    avatar: user.avatar ?? null,
    joined: user.createdAt.toISOString(),
    ambassador: ambassador ? { id: String(ambassador._id), code: ambassador.ambassadorCode, status: ambassador.status, referrals: ambassador.referralCount } : null,
    registrations: regs.map((r) => ({
      id: String(r._id),
      eventId: r.eventId ? String(r.eventId._id) : "",
      event: r.eventId?.eventName ?? "(deleted event)",
      eventKind: r.eventId?.kind ?? "",
      paid: Boolean(r.eventId?.isPaidEvent),
      fee: r.eventId?.fees ?? 0,
      team: r.teamId ? { id: String(r.teamId._id), name: r.teamId.teamName || r.teamId.teamCode, code: r.teamId.teamCode, isLeader: String(r.teamId.teamLeader) === String(user._id), payment: r.teamId.paymentStatus ?? null } : null,
      verified: r.verified,
      checkedIn: r.checkedIn,
      checkedInAt: r.checkedInAt ? r.checkedInAt.toISOString() : null,
      food: r.foodServedCount ?? 0,
      code: r.registrationCode ?? "",
      referredBy: r.referredByCode ?? "",
      at: r.createdAt.toISOString(),
    })),
  };
}
export type PersonDetail = NonNullable<Awaited<ReturnType<typeof getPersonDetail>>>;
