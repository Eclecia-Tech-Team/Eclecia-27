import mongoose from "mongoose";
import connect from "@/lib/mongoose";
import Event from "@/lib/models/Events";
import Registration from "@/lib/models/Registrations";
import User from "@/lib/models/User";
import { listTeams } from "@/lib/admin/teams";

type Id = mongoose.Types.ObjectId;
const isId = (id: unknown): id is string => typeof id === "string" && /^[a-f\d]{24}$/i.test(id);
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * One thing that has to be paid for: a solo entry in a paid event, or a whole
 * team (paid once, by the leader, with the leader's registration ID).
 */
export interface PaymentRow {
  key: string;
  kind: "solo" | "team";
  /** Registration id (solo) or team id (team): what the mark-paid action takes. */
  id: string;
  code: string;
  payer: string;
  email: string;
  phone: string;
  eventId: string;
  eventName: string;
  eventKind: string;
  team: string;
  members: number;
  min: number;
  amount: number;
  status: "paid" | "pending" | "failed";
  createdAt: string;
}

export async function listPayments(f: { eventId?: string; status?: string; q?: string; /** Event POC: only these events. */ scope?: string[] | null }) {
  await connect();
  const paidEvents = await Event.find({ isPaidEvent: true, ...(f.scope ? { _id: { $in: f.scope.filter(isId) } } : {}) }).select("eventName kind fees isTeamEvent").lean<{ _id: Id; eventName: string; kind?: string; fees?: number; isTeamEvent: boolean }[]>();
  const eventById = new Map(paidEvents.map((e) => [String(e._id), e]));
  const soloEventIds = paidEvents.filter((e) => !e.isTeamEvent && (!isId(f.eventId) || String(e._id) === f.eventId)).map((e) => e._id);

  const q = f.q?.trim();
  const soloQuery: Record<string, unknown> = { eventId: { $in: soloEventIds }, isInTeam: false };
  if (q) {
    const re = new RegExp(escapeRe(q), "i");
    const users = await User.find({ $or: [{ fullName: re }, { username: re }, { email: re }, { phoneNumber: re }] }).select("_id").limit(2000).lean<{ _id: Id }[]>();
    soloQuery.$or = [{ registrationCode: re }, { participant: { $in: users.map((u) => u._id) } }];
  }

  const [solos, teams] = await Promise.all([
    Registration.find(soloQuery)
      .populate("participant", "fullName username email phoneNumber")
      .sort({ createdAt: -1 })
      .limit(5000)
      .lean<{ _id: Id; eventId: Id; participant: { fullName?: string; username: string; email: string; phoneNumber?: string } | null; verified: boolean; registrationCode?: string; createdAt: Date }[]>(),
    listTeams({ eventId: f.eventId, q, scope: f.scope }),
  ]);

  let rows: PaymentRow[] = [
    ...solos.map((r) => {
      const e = eventById.get(String(r.eventId));
      return {
        key: `s:${r._id}`,
        kind: "solo" as const,
        id: String(r._id),
        code: r.registrationCode ?? "",
        payer: r.participant?.fullName || r.participant?.username || "(deleted user)",
        email: r.participant?.email ?? "",
        phone: r.participant?.phoneNumber ?? "",
        eventId: String(r.eventId),
        eventName: e?.eventName ?? "",
        eventKind: e?.kind ?? "",
        team: "",
        members: 1,
        min: 1,
        amount: e?.fees ?? 0,
        status: r.verified ? ("paid" as const) : ("pending" as const),
        createdAt: r.createdAt.toISOString(),
      };
    }),
    ...teams
      .filter((t) => t.paid)
      .map((t) => ({
        key: `t:${t.id}`,
        kind: "team" as const,
        id: t.id,
        code: t.payCode,
        payer: t.leader,
        email: t.leaderEmail,
        phone: "",
        eventId: t.eventId,
        eventName: t.eventName,
        eventKind: t.eventKind,
        team: t.name || t.code,
        members: t.size,
        min: t.min,
        amount: t.fee,
        status: t.payment === "completed" ? ("paid" as const) : t.payment === "failed" ? ("failed" as const) : ("pending" as const),
        createdAt: t.createdAt,
      })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const totals = {
    collected: rows.filter((r) => r.status === "paid").reduce((n, r) => n + r.amount, 0),
    outstanding: rows.filter((r) => r.status !== "paid").reduce((n, r) => n + r.amount, 0),
    paid: rows.filter((r) => r.status === "paid").length,
    pending: rows.filter((r) => r.status === "pending").length,
    failed: rows.filter((r) => r.status === "failed").length,
  };
  if (f.status === "paid" || f.status === "pending" || f.status === "failed") rows = rows.filter((r) => r.status === f.status);
  return { rows, totals, events: paidEvents.map((e) => ({ id: String(e._id), name: e.eventName, kind: e.kind ?? "" })).sort((a, b) => a.name.localeCompare(b.name)) };
}
