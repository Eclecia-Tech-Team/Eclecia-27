import mongoose from "mongoose";
import connect from "@/lib/mongoose";
import CampusAmbassador from "@/lib/models/CampusAmbassador";
import Registration from "@/lib/models/Registrations";

type Id = mongoose.Types.ObjectId;
const isId = (id: unknown): id is string => typeof id === "string" && /^[a-f\d]{24}$/i.test(id);
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface AmbassadorRow {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  college: string;
  year: number;
  code: string;
  status: "active" | "pending" | "suspended";
  /** Registrations carrying their code right now (the truth, not the stored counter). */
  referrals: number;
  /** Of those, the ones that are verified (paid or free). */
  confirmed: number;
  /** Different people brought in (one person can register for many events). */
  people: number;
  note: string;
  joined: string;
}

/**
 * Ambassadors with live referral numbers computed from registrations, ranked by
 * confirmed referrals. The stored referralCount is only a cache of `referrals`.
 */
export async function listAmbassadors(f: { q?: string; status?: string } = {}): Promise<AmbassadorRow[]> {
  await connect();
  const query: Record<string, unknown> = {};
  if (f.status === "active" || f.status === "pending" || f.status === "suspended") query.status = f.status;
  const q = f.q?.trim();
  if (q) {
    const re = new RegExp(escapeRe(q), "i");
    query.$or = [{ name: re }, { college: re }, { ambassadorCode: re }];
  }
  const [list, counts] = await Promise.all([
    CampusAmbassador.find(query)
      .populate("userId", "email phoneNumber")
      .lean<
        {
          _id: Id;
          userId: { _id: Id; email: string; phoneNumber?: string } | null;
          name: string;
          college: string;
          graduationYear: number;
          ambassadorCode: string;
          status: AmbassadorRow["status"];
          adminNote?: string;
          createdAt: Date;
        }[]
      >(),
    Registration.aggregate<{ _id: string; referrals: number; confirmed: number; people: Id[] }>([
      { $match: { referredByCode: { $exists: true, $nin: [null, ""] } } },
      { $group: { _id: "$referredByCode", referrals: { $sum: 1 }, confirmed: { $sum: { $cond: ["$verified", 1, 0] } }, people: { $addToSet: "$participant" } } },
    ]),
  ]);
  const byCode = new Map(counts.map((c) => [c._id, c]));
  return list
    .map((a) => {
      const c = byCode.get(a.ambassadorCode);
      return {
        id: String(a._id),
        userId: a.userId ? String(a.userId._id) : "",
        name: a.name,
        email: a.userId?.email ?? "",
        phone: a.userId?.phoneNumber ?? "",
        college: a.college,
        year: a.graduationYear,
        code: a.ambassadorCode,
        status: a.status,
        referrals: c?.referrals ?? 0,
        confirmed: c?.confirmed ?? 0,
        people: c?.people.length ?? 0,
        note: a.adminNote ?? "",
        joined: a.createdAt.toISOString(),
      };
    })
    .sort((a, b) => b.confirmed - a.confirmed || b.referrals - a.referrals || a.name.localeCompare(b.name));
}

/** Who one ambassador brought in. */
export async function getAmbassadorReferrals(id: string) {
  if (!isId(id)) return null;
  await connect();
  const a = await CampusAmbassador.findById(id).select("ambassadorCode").lean<{ ambassadorCode: string }>();
  if (!a) return null;
  const regs = await Registration.find({ referredByCode: a.ambassadorCode })
    .populate("participant", "fullName username email college")
    .populate("eventId", "eventName")
    .sort({ createdAt: -1 })
    .limit(500)
    .lean<
      {
        _id: Id;
        participant: { _id: Id; fullName?: string; username: string; email: string; college?: string } | null;
        eventId: { eventName: string } | null;
        verified: boolean;
        createdAt: Date;
      }[]
    >();
  return regs.map((r) => ({
    id: String(r._id),
    userId: r.participant ? String(r.participant._id) : "",
    name: r.participant?.fullName || r.participant?.username || "(deleted user)",
    email: r.participant?.email ?? "",
    college: r.participant?.college ?? "",
    event: r.eventId?.eventName ?? "(deleted event)",
    verified: r.verified,
    at: r.createdAt.toISOString(),
  }));
}
export type AmbassadorReferral = NonNullable<Awaited<ReturnType<typeof getAmbassadorReferrals>>>[number];
