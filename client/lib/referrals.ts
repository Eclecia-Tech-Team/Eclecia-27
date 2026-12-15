import connect from "@/lib/mongoose";
import CampusAmbassador from "@/lib/models/CampusAmbassador";
import Registration from "@/lib/models/Registrations";
import { atlasArt } from "@/constants/events";
import { getAtlasCategories } from "@/lib/events";

/**
 * A referral code a registration may carry: it must belong to an active
 * ambassador, and nobody refers themselves. Anything else is dropped quietly
 * (the field is optional on the form).
 */
export async function resolveReferral(rawCode: unknown, userId: unknown): Promise<string | undefined> {
  const code = typeof rawCode === "string" ? rawCode.trim().toUpperCase() : "";
  if (!code) return undefined;
  const ambassador = await CampusAmbassador.findOne({ ambassadorCode: code }).select("userId status").lean<{ userId: unknown; status: string }>();
  if (!ambassador || ambassador.status !== "active") return undefined;
  if (String(ambassador.userId) === String(userId)) return undefined;
  return code;
}

/**
 * Entries carrying a code: a solo registration is one, a team is one however many members it has.
 */
export async function countReferralEntries(code: string) {
  const [row] = await Registration.aggregate<{ n: number }>([
    { $match: { referredByCode: code } },
    { $group: { _id: { $ifNull: ["$teamId", "$_id"] } } },
    { $count: "n" },
  ]);
  return row?.n ?? 0;
}

/**
 * Sets each ambassador's referralCount to the number of entries (solo registrations + teams) that
 * actually carry their code. Called after anything that adds or removes a registration, so the
 * stored number can't drift from the truth.
 */
export async function syncReferralCounts(codes: (string | null | undefined)[]) {
  const unique = Array.from(new Set(codes.filter((c): c is string => Boolean(c))));
  if (!unique.length) return;
  try {
    await connect();
    await Promise.all(
      unique.map(async (code) => {
        const count = await countReferralEntries(code);
        await CampusAmbassador.updateOne({ ambassadorCode: code }, { $set: { referralCount: count } });
      }),
    );
  } catch (err) {
    console.error("[referrals] sync failed", err);
  }
}

/** Codes carried by the registrations matching a filter: read these before deleting, sync after. */
export async function referralCodesOf(filter: Record<string, unknown>): Promise<string[]> {
  const codes = await Registration.distinct("referredByCode", { ...filter, referredByCode: { $exists: true, $nin: [null, ""] } });
  return codes as string[];
}

/**
 * One entry made with an ambassador's code, as the ambassador sees it (no contact details):
 * a solo registration, or a whole team (one referral, credited through its leader).
 */
export type AmbassadorReferral = {
  id: string;
  kind: "solo" | "team";
  /** Solo: the participant. Team: the team's name. */
  title: string;
  /** Solo: their college. Team: "led by <leader>". */
  subtitle: string;
  /** Team members registered so far (1 for solo). */
  members: number;
  event: string;
  eventSlug: string;
  eventArt: string;
  /** "free": no fee · "verified": fee confirmed · "failed": payment failed · "pending": not paid / not verified yet. */
  payment: "free" | "verified" | "failed" | "pending";
  registeredAt: string;
};

type Person = { fullName?: string; username?: string; college?: string } | null;
type RefDoc = {
  _id: { toString(): string };
  verified?: boolean;
  createdAt: Date;
  participant?: Person;
  eventId?: { eventName?: string; slug?: string; isPaidEvent?: boolean; category?: string; banner?: string } | null;
  teamId?: { _id: { toString(): string }; teamName?: string; paymentStatus?: string; team?: unknown[]; teamLeader?: Person } | null;
};

const nameOf = (p: Person) => p?.fullName || p?.username || "A participant";

/** Everything registered with this code, one entry per solo registration or team, newest first. */
export async function getAmbassadorReferrals(code: string): Promise<AmbassadorReferral[]> {
  await connect();
  const [docs, categories] = await Promise.all([
    Registration.find({ referredByCode: code })
      .sort({ createdAt: 1 })
      .select("participant eventId teamId verified createdAt")
      .populate("participant", "fullName username college")
      .populate("eventId", "eventName slug isPaidEvent category banner")
      .populate({ path: "teamId", select: "teamName paymentStatus team teamLeader", populate: { path: "teamLeader", select: "fullName username college" } })
      .lean<RefDoc[]>(),
    getAtlasCategories().catch(() => []),
  ]);
  const artOf = (ev: RefDoc["eventId"]) => {
    if (!ev?.slug) return "";
    const cat = categories.find((c) => c.name === ev.category);
    return cat ? atlasArt.event(cat.id, ev.slug, ev.banner || undefined) : ev.banner || "";
  };

  const entries = new Map<string, AmbassadorReferral>();
  for (const d of docs) {
    const team = d.teamId;
    const key = team ? `t:${team._id.toString()}` : `r:${d._id.toString()}`;
    if (entries.has(key)) continue; // a team's first registration stands for it
    const paid = Boolean(d.eventId?.isPaidEvent);
    const payment: AmbassadorReferral["payment"] = !paid
      ? "free"
      : team
        ? team.paymentStatus === "completed"
          ? "verified"
          : team.paymentStatus === "failed"
            ? "failed"
            : "pending"
        : d.verified
          ? "verified"
          : "pending";
    entries.set(key, {
      id: key,
      kind: team ? "team" : "solo",
      title: team ? team.teamName || "Unnamed team" : nameOf(d.participant ?? null),
      subtitle: team ? `led by ${nameOf(team.teamLeader ?? null)}` : d.participant?.college || "",
      members: team ? Math.max(1, team.team?.length ?? 1) : 1,
      event: d.eventId?.eventName || "An event",
      eventSlug: d.eventId?.slug || "",
      eventArt: artOf(d.eventId),
      payment,
      registeredAt: new Date(d.createdAt).toISOString(),
    });
  }
  return [...entries.values()].reverse();
}
