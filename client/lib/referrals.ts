import connect from "@/lib/mongoose";
import CampusAmbassador from "@/lib/models/CampusAmbassador";
import Registration from "@/lib/models/Registrations";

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
 * Sets each ambassador's referralCount to the number of registrations that
 * actually carry their code. Called after anything that adds or removes a
 * registration, so the stored number can't drift from the truth.
 */
export async function syncReferralCounts(codes: (string | null | undefined)[]) {
  const unique = Array.from(new Set(codes.filter((c): c is string => Boolean(c))));
  if (!unique.length) return;
  try {
    await connect();
    await Promise.all(
      unique.map(async (code) => {
        const count = await Registration.countDocuments({ referredByCode: code });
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
