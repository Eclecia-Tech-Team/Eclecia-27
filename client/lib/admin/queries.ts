import mongoose from "mongoose";
import { whenText } from "@/constants/schedule";
import connect from "@/lib/mongoose";
import Event from "@/lib/models/Events";
import EventNotice from "@/lib/models/EventNotice";
import EventResult, { type IResultEntry } from "@/lib/models/EventResult";
import Registration from "@/lib/models/Registrations";
import Team from "@/lib/models/Team";
import User from "@/lib/models/User";
import AdminUser from "@/lib/models/AdminUser";
import AdminAction from "@/lib/models/AdminAction";
import MailTemplate from "@/lib/models/MailTemplate";
import MailLog from "@/lib/models/MailLog";
import CampusAmbassador from "@/lib/models/CampusAmbassador";
import type { EventInput } from "@/lib/admin/event-input";
import { normalizeRole } from "@/lib/admin/access";
import { listTeams, membersOf, type TeamMember, type TeamRow } from "@/lib/admin/teams";

const oid = (id: string) => new mongoose.Types.ObjectId(id);
const isId = (id: unknown): id is string => typeof id === "string" && /^[a-f\d]{24}$/i.test(id);
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const iso = (d?: Date | null) => (d ? new Date(d).toISOString() : null);

export const PAGE_SIZE = 50;

/* ---------- Overview ---------- */

export async function getOverview() {
  await connect();
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
  const [users, complete, regs, verified, checkedIn, teams, events, open, byEvent, signups, regDays] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ isProfileComplete: true }),
    Registration.countDocuments(),
    Registration.countDocuments({ verified: true }),
    Registration.countDocuments({ checkedIn: true }),
    Team.countDocuments(),
    Event.countDocuments(),
    Event.countDocuments({ isActive: true }),
    Registration.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
      { $group: { _id: "$eventId", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    User.aggregate<{ _id: string; count: number }>([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Kolkata" } }, count: { $sum: 1 } } },
    ]),
    Registration.aggregate<{ _id: string; count: number }>([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Kolkata" } }, count: { $sum: 1 } } },
    ]),
  ]);

  const names = await Event.find().select("eventName category").lean<{ _id: mongoose.Types.ObjectId; eventName: string; category: string }[]>();
  const nameById = new Map(names.map((e) => [e._id.toString(), e]));
  const counted = new Set(byEvent.map((r) => r._id?.toString()));

  // Last 14 days, oldest first, zero-filled.
  const day = (offset: number) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() - offset * 86400000));
  const su = new Map(signups.map((d) => [d._id, d.count]));
  const rd = new Map(regDays.map((d) => [d._id, d.count]));
  const days = Array.from({ length: 14 }, (_, i) => day(13 - i)).map((date) => ({ date, signups: su.get(date) ?? 0, registrations: rd.get(date) ?? 0 }));

  return {
    users,
    complete,
    regs,
    verified,
    checkedIn,
    teams,
    events,
    open,
    days,
    byEvent: [
      ...byEvent
        .filter((r) => nameById.has(r._id?.toString()))
        .map((r) => ({ id: r._id.toString(), name: nameById.get(r._id.toString())!.eventName, count: r.count })),
      ...names.filter((e) => !counted.has(e._id.toString())).map((e) => ({ id: e._id.toString(), name: e.eventName, count: 0 })),
    ],
  };
}

/* ---------- Events ---------- */

export interface EventRow {
  id: string;
  slug: string;
  name: string;
  category: string;
  kind: string;
  isActive: boolean;
  isTeamEvent: boolean;
  isPaidEvent: boolean;
  fees: number;
  registrations: number;
  teams: number;
  rules: number;
  /** Day and start time, sortable ("2027-01-16 14:30"); "" when not scheduled. */
  when: string;
  whenLabel: string;
  venue: string;
  /** Seats: teams for team events, people for solo ones. cap is null when unlimited. */
  entries: number;
  cap: number | null;
  verified: number;
  checkedIn: number;
}

export async function listEvents(): Promise<EventRow[]> {
  await connect();
  const [events, regCounts, teamCounts] = await Promise.all([
    Event.find()
      .select("slug eventName category kind isActive isTeamEvent isPaidEvent fees rules scheduleDate startTime endTime venue teamLimit")
      .sort({ category: 1, eventName: 1 })
      .lean<
        {
          _id: mongoose.Types.ObjectId;
          slug: string;
          eventName: string;
          category: string;
          kind?: string;
          isActive: boolean;
          isTeamEvent: boolean;
          isPaidEvent: boolean;
          fees?: number;
          rules?: string[];
          scheduleDate?: string | null;
          startTime?: string | null;
          endTime?: string | null;
          venue?: string;
          teamLimit?: number;
        }[]
      >(),
    Registration.aggregate<{ _id: mongoose.Types.ObjectId; n: number; verified: number; checkedIn: number; solo: number }>([
      {
        $group: {
          _id: "$eventId",
          n: { $sum: 1 },
          verified: { $sum: { $cond: ["$verified", 1, 0] } },
          checkedIn: { $sum: { $cond: ["$checkedIn", 1, 0] } },
          solo: { $sum: { $cond: ["$isInTeam", 0, 1] } },
        },
      },
    ]),
    Team.aggregate<{ _id: mongoose.Types.ObjectId; n: number }>([{ $group: { _id: "$eventId", n: { $sum: 1 } } }]),
  ]);
  const regs = new Map(regCounts.map((r) => [r._id.toString(), r.n]));
  const regStat = new Map(regCounts.map((r) => [r._id.toString(), r]));
  const teams = new Map(teamCounts.map((r) => [r._id.toString(), r.n]));
  return events.map((e) => ({
    when: e.scheduleDate ? `${e.scheduleDate} ${e.startTime ?? ""}`.trim() : "",
    whenLabel: [whenText(e).date, whenText(e).time].filter(Boolean).join(", "),
    venue: e.venue && e.venue !== "TBA" ? e.venue : "",
    entries: e.isTeamEvent ? (teams.get(e._id.toString()) ?? 0) : (regStat.get(e._id.toString())?.solo ?? 0),
    cap: e.teamLimit ?? null,
    verified: regStat.get(e._id.toString())?.verified ?? 0,
    checkedIn: regStat.get(e._id.toString())?.checkedIn ?? 0,
    id: e._id.toString(),
    slug: e.slug,
    name: e.eventName,
    category: e.category,
    kind: e.kind ?? "",
    isActive: e.isActive,
    isTeamEvent: e.isTeamEvent,
    isPaidEvent: e.isPaidEvent,
    fees: e.fees ?? 0,
    registrations: regs.get(e._id.toString()) ?? 0,
    teams: teams.get(e._id.toString()) ?? 0,
    rules: e.rules?.length ?? 0,
  }));
}

/** Light list for pickers (filters, notices, check-in, mail). */
export async function eventOptions() {
  await connect();
  const events = await Event.find()
    .select("eventName kind category isTeamEvent isFoodProvided")
    .sort({ eventName: 1 })
    .lean<{ _id: mongoose.Types.ObjectId; eventName: string; kind?: string; category: string; isTeamEvent: boolean; isFoodProvided?: boolean }[]>();
  return events.map((e) => ({
    id: e._id.toString(),
    name: e.eventName,
    /** What the event is in plain words ("Western Band Competition"). */
    kind: e.kind ?? "",
    category: e.category,
    isTeamEvent: e.isTeamEvent,
    isFoodProvided: Boolean(e.isFoodProvided),
  }));
}
export type EventOption = Awaited<ReturnType<typeof eventOptions>>[number];

export async function getEventForEdit(id: string): Promise<(EventInput & { id: string; registrations: number }) | null> {
  if (!isId(id)) return null;
  await connect();
  const e = await Event.findById(id).lean<Record<string, unknown> & { _id: mongoose.Types.ObjectId }>();
  if (!e) return null;
  const str = (k: string) => (typeof e[k] === "string" ? (e[k] as string) : "");
  const num = (k: string, d: number) => (typeof e[k] === "number" ? (e[k] as number) : d);
  return {
    id: e._id.toString(),
    registrations: await Registration.countDocuments({ eventId: e._id }),
    eventName: str("eventName"),
    slug: str("slug"),
    category: e.category as EventInput["category"],
    kind: str("kind"),
    description: str("description"),
    duration: str("duration"),
    venue: str("venue"),
    scheduleDate: str("scheduleDate"),
    startTime: str("startTime"),
    endTime: str("endTime"),
    banner: str("banner"),
    doc: str("doc"),
    rules: (e.rules as string[]) ?? [],
    clubs: (e.clubs as string[]) ?? [],
    pocs: ((e.pocs as { name: string; mobile: string }[]) ?? []).map((p) => ({ name: p.name, mobile: p.mobile })),
    isTeamEvent: Boolean(e.isTeamEvent),
    minMembersPerTeam: num("minMembersPerTeam", 1),
    maxMembersPerTeam: num("maxMembersPerTeam", 1),
    teamLimit: typeof e.teamLimit === "number" ? e.teamLimit : null,
    isPaidEvent: Boolean(e.isPaidEvent),
    fees: num("fees", 0),
    prizePool: str("prizePool"),
    isActive: Boolean(e.isActive),
    isFoodProvided: Boolean(e.isFoodProvided),
    maxFoodServingsPerParticipant: num("maxFoodServingsPerParticipant", 1),
  };
}

/* ---------- Notices ---------- */

export interface NoticeRow {
  id: string;
  eventId: string | null;
  eventName: string | null;
  title: string;
  body: string;
  tone: "info" | "update" | "important";
  pinned: boolean;
  expiresOn: string;
  expired: boolean;
  createdAt: string;
}

export async function listNotices(eventId?: string): Promise<NoticeRow[]> {
  await connect();
  const filter = eventId === "all" ? { eventId: null } : isId(eventId) ? { eventId: oid(eventId) } : {};
  const notices = await EventNotice.find(filter)
    .populate("eventId", "eventName")
    .sort({ pinned: -1, createdAt: -1 })
    .limit(300)
    .lean<
      {
        _id: mongoose.Types.ObjectId;
        eventId: { _id: mongoose.Types.ObjectId; eventName: string } | null;
        title: string;
        body: string;
        tone: NoticeRow["tone"];
        pinned: boolean;
        expiresAt?: Date;
        createdAt: Date;
      }[]
    >();
  return notices.map((n) => ({
    id: n._id.toString(),
    eventId: n.eventId?._id.toString() ?? null,
    eventName: n.eventId?.eventName ?? null,
    title: n.title,
    body: n.body,
    tone: n.tone,
    pinned: n.pinned,
    expiresOn: n.expiresAt ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(n.expiresAt) : "",
    expired: Boolean(n.expiresAt && n.expiresAt.getTime() < Date.now()),
    createdAt: n.createdAt.toISOString(),
  }));
}

/* ---------- Registrations ---------- */

export interface RegistrationFilter {
  eventId?: string;
  /** Event POC: only these events, whatever else is asked for. */
  scope?: string[] | null;
  status?: string;
  q?: string;
  /** Search only this: "name" | "email" | "phone" | "college" | "regid" | "team". */
  qin?: string;
  page?: number;
  /** "solo" | "team" */
  kind?: string;
  /** An ambassador code: only registrations that came through it. */
  ref?: string;
}

export interface RegistrationRow {
  id: string;
  code: string;
  eventId: string;
  eventName: string;
  /** What the event is in plain words ("Street Play"). */
  eventKind: string;
  participant: { id: string; name: string; username: string; email: string; phone: string; college: string; stream: string };
  team: { id: string; name: string; code: string; payment: string | null; size: number; min: number; isLeader: boolean } | null;
  verified: boolean;
  checkedIn: boolean;
  checkedInAt: string | null;
  food: number;
  createdAt: string;
  /** Ambassador code this registration came through, if any. */
  referredBy: string;
  paidEvent: boolean;
  fee: number;
}

async function registrationQuery(f: RegistrationFilter) {
  const query: Record<string, unknown> = {};
  if (isId(f.eventId)) query.eventId = oid(f.eventId);
  const scope = f.scope ? f.scope.filter(isId) : null;
  if (scope) {
    if (!isId(f.eventId)) query.eventId = { $in: scope.map(oid) };
    else if (!scope.includes(f.eventId)) query.eventId = { $in: [] };
  }
  if (f.status === "verified") query.verified = true;
  if (f.status === "unverified") query.verified = false;
  if (f.status === "checked-in") query.checkedIn = true;
  if (f.status === "not-checked-in") query.checkedIn = false;
  if (f.status === "referred") query.referredByCode = { $exists: true, $nin: [null, ""] };
  if (f.kind === "solo") query.isInTeam = false;
  if (f.kind === "team") query.isInTeam = true;
  if (f.ref?.trim()) query.referredByCode = f.ref.trim().toUpperCase();
  const q = f.q?.trim();
  if (q) {
    const re = new RegExp(escapeRe(q), "i");
    // Within one event, search only its registrants so common names never get cut off.
    const usersIn = isId(f.eventId) || scope ? { _id: { $in: await Registration.distinct("participant", { eventId: query.eventId }) } } : {};
    // `qin` narrows the search to one thing ("Search email for: …"); without it, everything is searched.
    const USER_FIELDS: Record<string, string[]> = { name: ["fullName", "username"], email: ["email"], phone: ["phoneNumber"], college: ["college"] };
    const userFields = f.qin ? (USER_FIELDS[f.qin] ?? []) : ["email", "username", "fullName", "phoneNumber"];
    const inTeams = !f.qin || f.qin === "team";
    const [users, teams] = await Promise.all([
      userFields.length
        ? User.find({ ...usersIn, $or: userFields.map((k) => ({ [k]: re })) }).select("_id").limit(5000).lean<{ _id: mongoose.Types.ObjectId }[]>()
        : [],
      inTeams
        ? Team.find({ ...(query.eventId ? { eventId: query.eventId } : {}), $or: [{ teamCode: re }, { teamName: re }] }).select("_id").limit(2000).lean<{ _id: mongoose.Types.ObjectId }[]>()
        : [],
    ]);
    const any: Record<string, unknown>[] = [];
    if (!f.qin || f.qin === "regid") any.push({ registrationCode: re });
    if (userFields.length) any.push({ participant: { $in: users.map((u) => u._id) } });
    if (inTeams) any.push({ teamId: { $in: teams.map((t) => t._id) } });
    query.$or = any;
  }
  return query;
}

type PopulatedReg = {
  _id: mongoose.Types.ObjectId;
  registrationCode?: string;
  eventId: { _id: mongoose.Types.ObjectId; eventName: string; kind?: string; minMembersPerTeam?: number; isPaidEvent?: boolean; fees?: number } | null;
  referredByCode?: string;
  participant: { _id: mongoose.Types.ObjectId; fullName?: string; username: string; email: string; phoneNumber?: string; college?: string; stream?: string } | null;
  teamId: { _id: mongoose.Types.ObjectId; teamName?: string; teamCode: string; paymentStatus?: string; teamLeader: mongoose.Types.ObjectId; team: mongoose.Types.ObjectId[] } | null;
  verified: boolean;
  checkedIn: boolean;
  checkedInAt?: Date;
  foodServedCount?: number;
  createdAt: Date;
};

function toRow(r: PopulatedReg): RegistrationRow {
  const p = r.participant;
  return {
    id: r._id.toString(),
    code: r.registrationCode ?? "",
    eventId: r.eventId?._id.toString() ?? "",
    eventName: r.eventId?.eventName ?? "(deleted event)",
    eventKind: r.eventId?.kind ?? "",
    participant: {
      id: p?._id.toString() ?? "",
      name: p?.fullName || p?.username || "(deleted user)",
      username: p?.username ?? "",
      email: p?.email ?? "",
      phone: p?.phoneNumber ?? "",
      college: p?.college ?? "",
      stream: p?.stream ?? "",
    },
    team: r.teamId
      ? {
          id: r.teamId._id.toString(),
          name: r.teamId.teamName ?? "",
          code: r.teamId.teamCode,
          payment: r.teamId.paymentStatus ?? null,
          size: r.teamId.team?.length ?? 0,
          min: r.eventId?.minMembersPerTeam ?? 1,
          isLeader: Boolean(p && r.teamId.teamLeader?.toString() === p._id.toString()),
        }
      : null,
    verified: r.verified,
    checkedIn: r.checkedIn,
    checkedInAt: iso(r.checkedInAt),
    food: r.foodServedCount ?? 0,
    createdAt: r.createdAt.toISOString(),
    referredBy: r.referredByCode ?? "",
    paidEvent: Boolean(r.eventId?.isPaidEvent),
    fee: r.eventId?.fees ?? 0,
  };
}

const populateReg = <T,>(q: T) =>
  (q as unknown as mongoose.Query<unknown, unknown>)
    .populate("eventId", "eventName kind minMembersPerTeam isPaidEvent fees")
    .populate("participant", "fullName username email phoneNumber college stream")
    .populate("teamId", "teamName teamCode paymentStatus teamLeader team");

export async function listRegistrations(f: RegistrationFilter) {
  await connect();
  const query = await registrationQuery(f);
  const page = Math.max(1, f.page ?? 1);
  const [total, rows] = await Promise.all([
    Registration.countDocuments(query),
    populateReg(Registration.find(query).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE)).lean<PopulatedReg[]>(),
  ]);
  const startOfDay = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date())}T00:00:00+05:30`);
  type Count = { _id: string | null; n: number };
  const [verified, checkedIn, facets] = await Promise.all([
    Registration.countDocuments({ ...query, verified: true }),
    Registration.countDocuments({ ...query, checkedIn: true }),
    // Everything the summary above the list needs, for the whole filtered set (not just this page).
    Registration.aggregate<{ kind: { _id: boolean; n: number }[]; referred: { n: number }[]; today: { n: number }[]; people: { n: number }[]; events: Count[]; colleges: Count[] }>([
      { $match: query },
      {
        $facet: {
          kind: [{ $group: { _id: "$isInTeam", n: { $sum: 1 } } }],
          referred: [{ $match: { referredByCode: { $exists: true, $nin: [null, ""] } } }, { $count: "n" }],
          today: [{ $match: { createdAt: { $gte: startOfDay } } }, { $count: "n" }],
          people: [{ $group: { _id: "$participant" } }, { $count: "n" }],
          events: [
            { $group: { _id: "$eventId", n: { $sum: 1 } } },
            { $sort: { n: -1 } },
            { $limit: 30 },
            { $lookup: { from: Event.collection.name, localField: "_id", foreignField: "_id", as: "e" } },
            { $project: { n: 1, _id: { $concat: [{ $ifNull: [{ $first: "$e.eventName" }, "(deleted event)"] }, { $cond: [{ $gt: [{ $strLenCP: { $ifNull: [{ $first: "$e.kind" }, ""] } }, 0] }, { $concat: [" (", { $first: "$e.kind" }, ")"] }, ""] }] } } },
          ],
          colleges: [
            { $lookup: { from: User.collection.name, localField: "participant", foreignField: "_id", as: "u" } },
            { $group: { _id: { $toLower: { $trim: { input: { $ifNull: [{ $first: "$u.college" }, ""] } } } }, name: { $first: { $first: "$u.college" } }, n: { $sum: 1 } } },
            { $sort: { n: -1 } },
            { $limit: 30 },
            { $project: { n: 1, _id: { $ifNull: ["$name", ""] } } },
          ],
        },
      },
    ]),
  ]);
  const f0 = facets[0];
  const named = (rows: Count[] | undefined, blank: string) => (rows ?? []).map((r) => ({ name: (r._id ?? "").trim() || blank, n: r.n }));
  const breakdown = {
    solo: f0?.kind.find((k) => !k._id)?.n ?? 0,
    team: f0?.kind.find((k) => k._id)?.n ?? 0,
    referred: f0?.referred[0]?.n ?? 0,
    today: f0?.today[0]?.n ?? 0,
    people: f0?.people[0]?.n ?? 0,
    events: named(f0?.events, "(deleted event)"),
    colleges: named(f0?.colleges, "No college on file"),
  };
  return { total, verified, checkedIn, breakdown, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), rows: rows.map(toRow) };
}

/* ---------- Entries: one row per solo entry, one per team ---------- */

export type EntryRow = { kind: "solo"; reg: RegistrationRow } | { kind: "team"; team: TeamRow; members: TeamMember[] };

/** A team is confirmed once every member's entry is (for a paid event, once the team has paid). */
export const teamConfirmed = (t: TeamRow) => t.size > 0 && t.verified >= t.size;

/**
 * The registrations list as people think of it: a solo entry is one row, a team
 * is one row (its members open under it). Filters: event, solo/team,
 * confirmed or not, ambassador code, search. Newest first.
 */
export async function listEntries(f: { eventId?: string; scope?: string[] | null; kind?: string; status?: string; q?: string; ref?: string; page?: number; group?: string }) {
  await connect();
  const status = f.status === "verified" || f.status === "unverified" ? f.status : undefined;
  const wantSolo = f.kind !== "team";
  const wantTeams = f.kind !== "solo";

  const [solos, allTeams] = await Promise.all([
    wantSolo
      ? registrationQuery({ eventId: f.eventId, scope: f.scope, kind: "solo", status, q: f.q, ref: f.ref }).then((query) =>
          Registration.find(query).select("_id eventId createdAt verified checkedIn referredByCode").sort({ createdAt: -1 }).lean<{ _id: mongoose.Types.ObjectId; eventId: mongoose.Types.ObjectId; createdAt: Date; verified: boolean; checkedIn: boolean; referredByCode?: string }[]>(),
        )
      : Promise.resolve([]),
    wantTeams ? listTeams({ eventId: f.eventId, scope: f.scope, q: f.q }) : Promise.resolve([] as TeamRow[]),
  ]);

  let teams = allTeams;
  if (status) teams = teams.filter((t) => teamConfirmed(t) === (status === "verified"));
  const referredLookup = teams.length
    ? Registration.distinct("teamId", { teamId: { $in: teams.map((t) => oid(t.id)) }, referredByCode: f.ref?.trim() ? f.ref.trim().toUpperCase() : { $exists: true, $nin: [null, ""] } }).then((ids) => new Set(ids.map(String)))
    : Promise.resolve(new Set<string>());
  // Filtering by ambassador needs the answer before paging; otherwise it runs alongside the rest.
  if (f.ref?.trim()) {
    const referred = await referredLookup;
    teams = teams.filter((t) => referred.has(t.id));
  }

  const items = [
    ...solos.map((r) => ({ kind: "solo" as const, id: String(r._id), event: String(r.eventId), at: r.createdAt.getTime() })),
    ...teams.map((t) => ({ kind: "team" as const, id: t.id, event: t.eventId, at: new Date(t.createdAt).getTime() })),
  ].sort((a, b) => b.at - a.at);

  const total = items.length;
  const pageList = f.group === "event" ? pagesByEvent(items) : chunk(items, PAGE_SIZE);
  const page = Math.min(Math.max(1, f.page ?? 1), Math.max(1, pageList.length));
  const slice = pageList[page - 1] ?? [];
  const soloIds = slice.filter((i) => i.kind === "solo").map((i) => oid(i.id));
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const [regs, members, referredTeams] = await Promise.all([
    soloIds.length ? populateReg(Registration.find({ _id: { $in: soloIds } })).lean<PopulatedReg[]>().then((r) => r.map(toRow)) : Promise.resolve([]),
    membersOf(slice.filter((i) => i.kind === "team").map((i) => teamById.get(i.id)!).filter(Boolean)),
    referredLookup,
  ]);
  const regById = new Map(regs.map((r) => [r.id, r]));
  const rows: EntryRow[] = slice.flatMap((i): EntryRow[] => {
    if (i.kind === "solo") {
      const reg = regById.get(i.id);
      return reg ? [{ kind: "solo", reg }] : [];
    }
    const team = teamById.get(i.id);
    return team ? [{ kind: "team", team, members: members.get(team.id) ?? [] }] : [];
  });

  const stats = {
    solo: solos.length,
    teams: teams.length,
    members: teams.reduce((n, t) => n + t.size, 0),
    confirmed: solos.filter((r) => r.verified).length + teams.filter(teamConfirmed).length,
    checkedIn: solos.filter((r) => r.checkedIn).length + teams.reduce((n, t) => n + t.checkedIn, 0),
    referred: solos.filter((r) => r.referredByCode).length + teams.filter((t) => referredTeams.has(t.id)).length,
  };
  return { total, page, pages: Math.max(1, pageList.length), rows, stats };
}

const chunk = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/**
 * Pages for the "group by event" view: an event's entries are never split across pages. Events go
 * biggest first (as the table orders its groups), and whole events fill a page up to PAGE_SIZE; an
 * event bigger than that gets a page to itself.
 */
function pagesByEvent<T extends { event: string }>(items: T[]) {
  const byEvent = new Map<string, T[]>();
  for (const i of items) byEvent.set(i.event, [...(byEvent.get(i.event) ?? []), i]);
  const pages: T[][] = [];
  let current: T[] = [];
  for (const list of [...byEvent.values()].sort((a, b) => b.length - a.length)) {
    if (current.length && current.length + list.length > PAGE_SIZE) {
      pages.push(current);
      current = [];
    }
    current = current.concat(list);
  }
  if (current.length) pages.push(current);
  return pages;
}
export type EntriesData = Awaited<ReturnType<typeof listEntries>>;

/** Everything matching the filter, for CSV export. */
export async function exportRegistrations(f: RegistrationFilter) {
  await connect();
  const query = await registrationQuery(f);
  const rows = await populateReg(Registration.find(query).sort({ eventId: 1, teamId: 1, createdAt: 1 }).limit(20000)).lean<PopulatedReg[]>();
  return rows.map(toRow);
}

/* ---------- Participants ---------- */

export interface ParticipantRow {
  id: string;
  username: string;
  email: string;
  fullName: string;
  phoneNumber: string;
  college: string;
  stream: string;
  provider: string;
  verified: boolean;
  isProfileComplete: boolean;
  events: number;
  createdAt: string;
}

export async function listParticipants(f: { q?: string; qin?: string; filter?: string; page?: number }) {
  await connect();
  const query: Record<string, unknown> = {};
  const q = f.q?.trim();
  if (q) {
    const re = new RegExp(escapeRe(q), "i");
    const FIELDS: Record<string, string[]> = { name: ["fullName", "username"], email: ["email"], phone: ["phoneNumber"], college: ["college"] };
    query.$or = (FIELDS[f.qin ?? ""] ?? ["email", "username", "fullName", "phoneNumber", "college"]).map((k) => ({ [k]: re }));
  }
  if (f.filter === "complete") query.isProfileComplete = true;
  if (f.filter === "incomplete") query.isProfileComplete = { $ne: true };
  if (f.filter === "unverified") query.verified = { $ne: true };
  if (f.filter === "google") query.provider = "google";
  if (f.filter === "unregistered") query._id = { $nin: await Registration.distinct("participant") };
  const page = Math.max(1, f.page ?? 1);
  const [total, users] = await Promise.all([
    User.countDocuments(query),
    User.find(query)
      .select("username email fullName phoneNumber college stream provider verified isProfileComplete createdAt")
      .sort({ createdAt: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean<(Omit<ParticipantRow, "id" | "events" | "createdAt"> & { _id: mongoose.Types.ObjectId; createdAt: Date })[]>(),
  ]);
  const counts = await Registration.aggregate<{ _id: mongoose.Types.ObjectId; n: number }>([
    { $match: { participant: { $in: users.map((u) => u._id) } } },
    { $group: { _id: "$participant", n: { $sum: 1 } } },
  ]);
  const n = new Map(counts.map((c) => [c._id.toString(), c.n]));
  return {
    total,
    page,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    rows: users.map((u) => ({
      id: u._id.toString(),
      username: u.username,
      email: u.email,
      fullName: u.fullName ?? "",
      phoneNumber: u.phoneNumber ?? "",
      college: u.college ?? "",
      stream: u.stream ?? "",
      provider: u.provider ?? "credentials",
      verified: Boolean(u.verified),
      isProfileComplete: Boolean(u.isProfileComplete),
      events: n.get(u._id.toString()) ?? 0,
      createdAt: u.createdAt.toISOString(),
    })),
  };
}

/* ---------- Results ---------- */

export async function listResults() {
  await connect();
  const [events, results] = await Promise.all([
    Event.find().select("eventName kind category isTeamEvent").sort({ category: 1, eventName: 1 }).lean<{ _id: mongoose.Types.ObjectId; eventName: string; kind?: string; category: string; isTeamEvent: boolean }[]>(),
    EventResult.find().select("eventId isPublished entries updatedAt").lean<{ eventId: mongoose.Types.ObjectId; isPublished: boolean; entries: IResultEntry[]; updatedAt: Date }[]>(),
  ]);
  const byEvent = new Map(results.map((r) => [r.eventId.toString(), r]));
  return events.map((e) => {
    const r = byEvent.get(e._id.toString());
    return {
      id: e._id.toString(),
      name: e.eventName,
      kind: e.kind ?? "",
      category: e.category,
      isTeamEvent: e.isTeamEvent,
      state: !r ? ("none" as const) : r.isPublished ? ("published" as const) : ("draft" as const),
      winners: r?.entries.length ?? 0,
      headline: r?.entries[0] ? r.entries[0].teamName || (r.entries[0].names ?? []).join(", ") : "",
      updatedAt: r ? r.updatedAt.toISOString() : null,
    };
  });
}

export async function getResultEditor(eventId: string) {
  if (!isId(eventId)) return null;
  await connect();
  const event = await Event.findById(eventId).select("eventName slug isTeamEvent").lean<{ _id: mongoose.Types.ObjectId; eventName: string; slug: string; isTeamEvent: boolean }>();
  if (!event) return null;
  const [result, teams, solos] = await Promise.all([
    EventResult.findOne({ eventId }).lean<{ entries: IResultEntry[]; isPublished: boolean }>(),
    event.isTeamEvent
      ? Team.find({ eventId }).populate("team", "fullName username").sort({ teamName: 1 }).lean<{ _id: mongoose.Types.ObjectId; teamName?: string; teamCode: string; team: { fullName?: string; username: string }[] }[]>()
      : [],
    event.isTeamEvent
      ? []
      : Registration.find({ eventId }).populate("participant", "fullName username").lean<{ participant: { fullName?: string; username: string } | null }[]>(),
  ]);
  return {
    event: { id: event._id.toString(), name: event.eventName, slug: event.slug, isTeamEvent: event.isTeamEvent },
    isPublished: result?.isPublished ?? false,
    entries: (result?.entries ?? []).map((e) => ({
      place: e.place,
      teamName: e.teamName ?? "",
      teamId: e.teamId?.toString() ?? null,
      names: e.names ?? [],
      note: e.note ?? "",
      label: e.label ?? "",
    })),
    teams: teams.map((t) => ({
      id: t._id.toString(),
      name: t.teamName || t.teamCode,
      code: t.teamCode,
      members: (t.team ?? []).map((m) => m.fullName || m.username),
    })),
    people: solos.filter((r) => r.participant).map((r) => r.participant!.fullName || r.participant!.username).sort(),
  };
}

/* ---------- Admins ---------- */

export async function listAdmins() {
  await connect();
  const admins = await AdminUser.find()
    .select("email role events invitedBy passwordSetAt lastLoginAt createdAt")
    .sort({ createdAt: 1 })
    .lean<{ _id: mongoose.Types.ObjectId; email: string; role: string; events?: string[]; invitedBy: string; passwordSetAt?: Date | null; lastLoginAt?: Date | null }[]>();
  return admins.map((a) => {
    const role = normalizeRole(a.role) ?? "fest_poc";
    return {
      id: a._id.toString(),
      email: a.email,
      role,
      /** Still stored under a retired role; shown so someone re-picks it. */
      legacy: role !== a.role,
      events: role === "event_poc" ? (a.events ?? []) : [],
      invitedBy: a.invitedBy,
      joined: Boolean(a.passwordSetAt),
      lastLoginAt: iso(a.lastLoginAt),
    };
  });
}
export type AdminRow = Awaited<ReturnType<typeof listAdmins>>[number];

/* ---------- Activity ---------- */

/** The activity log, newest first. Filter by who, or search what and whom. */
export async function listActivity(f: { q?: string; by?: string; page?: number; limit?: number } = {}) {
  await connect();
  const query: Record<string, unknown> = {};
  if (f.by?.trim()) query.by = f.by.trim().toLowerCase();
  const q = f.q?.trim();
  if (q) {
    const re = new RegExp(escapeRe(q), "i");
    query.$or = [{ action: re }, { target: re }, { detail: re }];
  }
  const size = f.limit ?? PAGE_SIZE;
  const page = Math.max(1, f.page ?? 1);
  const [total, rows, people] = await Promise.all([
    AdminAction.countDocuments(query),
    AdminAction.find(query).sort({ createdAt: -1 }).skip((page - 1) * size).limit(size).lean<{ _id: mongoose.Types.ObjectId; by: string; action: string; target: string; detail: string; createdAt: Date }[]>(),
    AdminAction.distinct("by") as Promise<string[]>,
  ]);
  return {
    total,
    page,
    pages: Math.max(1, Math.ceil(total / size)),
    people: people.sort(),
    rows: rows.map((r) => ({ id: r._id.toString(), by: r.by, action: r.action, target: r.target, detail: r.detail, at: r.createdAt.toISOString() })),
  };
}
/**
 * Venue names already typed on events, for the editor's suggestions while
 * there is no fixed venue list. Spellings that differ only in case or spacing
 * count as one; the most used spelling wins.
 */
export async function venueSuggestions(): Promise<string[]> {
  await connect();
  const rows = await Event.aggregate<{ _id: string; n: number }>([
    { $match: { venue: { $exists: true, $nin: ["", "TBA"] } } },
    { $group: { _id: { $trim: { input: "$venue" } }, n: { $sum: 1 } } },
  ]);
  const groups = new Map<string, { name: string; top: number }>();
  for (const r of rows) {
    if (!r._id || r._id.toUpperCase() === "TBA") continue;
    const key = r._id.toLowerCase().replace(/\s+/g, " ");
    const seen = groups.get(key);
    if (!seen || r.n > seen.top) groups.set(key, { name: r._id, top: r.n });
  }
  return [...groups.values()].map((v) => v.name).sort((a, b) => a.localeCompare(b));
}

/* ---------- Sidebar counters ---------- */

/** Things waiting on someone: shown as small counts beside the nav items. */
export async function navCounts() {
  await connect();
  const paid = await Event.find({ isPaidEvent: true }).select("_id isTeamEvent").lean<{ _id: mongoose.Types.ObjectId; isTeamEvent: boolean }[]>();
  const solo = paid.filter((e) => !e.isTeamEvent).map((e) => e._id);
  const team = paid.filter((e) => e.isTeamEvent).map((e) => e._id);
  const [soloDue, teamsDue, pendingAmbassadors] = await Promise.all([
    solo.length ? Registration.countDocuments({ eventId: { $in: solo }, isInTeam: false, verified: false }) : 0,
    team.length ? Team.countDocuments({ eventId: { $in: team }, paymentStatus: { $in: ["pending", "failed"] } }) : 0,
    CampusAmbassador.countDocuments({ status: "pending" }),
  ]);
  return { payments: soloDue + teamsDue, ambassadors: pendingAmbassadors };
}

/** Headline counts for the participants screen (all accounts, not just the current page). */
export async function participantTotals() {
  await connect();
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const [total, complete, unverified, google, thisWeek, registered] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ isProfileComplete: true }),
    User.countDocuments({ verified: { $ne: true } }),
    User.countDocuments({ provider: "google" }),
    User.countDocuments({ createdAt: { $gte: weekAgo } }),
    Registration.distinct("participant").then((ids) => ids.length),
  ]);
  const since = new Date(Date.now() - 14 * 86_400_000);
  const dayOf = { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Kolkata" } };
  const fold = (field: string) => [
    { $group: { _id: { $toLower: { $trim: { input: { $ifNull: [field, ""] } } } }, name: { $first: field }, n: { $sum: 1 } } },
    { $match: { _id: { $ne: "" } } },
    { $sort: { n: -1 as const } },
    { $limit: 40 },
  ];
  const [collegeRows, streamRows, dayRows] = await Promise.all([
    User.aggregate<{ _id: string; name: string; n: number }>(fold("$college")),
    User.aggregate<{ _id: string; name: string; n: number }>(fold("$stream")),
    User.aggregate<{ _id: string; n: number }>([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: dayOf, n: { $sum: 1 } } }]),
  ]);
  const perDay = new Map(dayRows.map((r) => [r._id, r.n]));
  const days = Array.from({ length: 14 }, (_, i) => perDay.get(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() - (13 - i) * 86_400_000))) ?? 0);
  return {
    total,
    complete,
    unverified,
    google,
    thisWeek,
    registered,
    /** New accounts per day, last 14 days, oldest first. */
    days,
    collegeCount: collegeRows.length,
    colleges: collegeRows.map((c) => ({ name: (c.name ?? "").trim(), n: c.n })),
    streams: streamRows.map((c) => ({ name: (c.name ?? "").trim(), n: c.n })),
  };
}

/* ---------- Mail desk ---------- */

/** Saved templates and the last sends, for the mail desk. */
export async function mailDesk() {
  await connect();
  const [templates, log] = await Promise.all([
    MailTemplate.find().sort({ name: 1 }).lean<{ _id: mongoose.Types.ObjectId; name: string; subject: string; body: string }[]>(),
    MailLog.find().sort({ createdAt: -1 }).limit(15).lean<{ _id: mongoose.Types.ObjectId; by: string; subject: string; audience: string; total: number; sent: number; error?: string; createdAt: Date }[]>(),
  ]);
  return {
    templates: templates.map((t) => ({ id: t._id.toString(), name: t.name, subject: t.subject, body: t.body })),
    log: log.map((l) => ({ id: l._id.toString(), by: l.by, subject: l.subject, audience: l.audience, total: l.total, sent: l.sent, error: l.error ?? "", at: l.createdAt.toISOString() })),
  };
}
