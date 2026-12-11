"use server";

import connect from "@/lib/mongoose";
import CampusAmbassador from "@/lib/models/CampusAmbassador";
import Registration from "@/lib/models/Registrations";
import { GRAD_YEAR_MAX, GRAD_YEAR_MIN } from "@/constants/graduation";
import { guard } from "@/lib/admin/session";
import { audit } from "@/lib/admin/audit";
import { getAmbassadorReferrals, type AmbassadorReferral } from "@/lib/admin/ambassadors";
import { syncReferralCounts } from "@/lib/referrals";
import type { ActionResult } from "./events";

const isId = (id: unknown): id is string => typeof id === "string" && /^[a-f\d]{24}$/i.test(id);
const STATUSES = ["active", "pending", "suspended"] as const;
type Status = (typeof STATUSES)[number];

export async function loadReferrals(id: string): Promise<ActionResult<{ referrals: AmbassadorReferral[] }>> {
  const g = await guard("ambassadors");
  if (!g.ok) return g;
  const referrals = await getAmbassadorReferrals(id);
  return referrals ? { ok: true, referrals } : { ok: false, error: "Ambassador not found." };
}

/** Approve, suspend or re-activate. Only active ambassadors' codes count on new registrations. */
export async function setAmbassadorStatus(ids: string[], status: Status): Promise<ActionResult<{ changed: number }>> {
  const g = await guard("ambassadors", true);
  if (!g.ok) return g;
  const clean = (ids ?? []).filter(isId).slice(0, 500);
  if (!clean.length || !STATUSES.includes(status)) return { ok: false, error: "Nothing selected." };
  await connect();
  const before = await CampusAmbassador.find({ _id: { $in: clean } }).select("name ambassadorCode").lean<{ name: string; ambassadorCode: string }[]>();
  const res = await CampusAmbassador.updateMany({ _id: { $in: clean } }, { $set: { status } });
  await audit(g.admin, `ambassador ${status}`, before.length === 1 ? `${before[0].name} (${before[0].ambassadorCode})` : `${before.length} ambassadors`);
  return { ok: true, changed: res.modifiedCount };
}

export async function updateAmbassador(id: string, input: { name: string; college: string; year: number; note: string }): Promise<ActionResult> {
  const g = await guard("ambassadors", true);
  if (!g.ok) return g;
  if (!isId(id)) return { ok: false, error: "Ambassador not found." };
  const name = String(input.name ?? "").trim();
  const college = String(input.college ?? "").trim();
  const year = Number(input.year);
  const note = String(input.note ?? "").trim().slice(0, 500);
  if (name.length < 2 || name.length > 80) return { ok: false, error: "Name: 2–80 characters." };
  if (college.length < 2 || college.length > 120) return { ok: false, error: "College: 2–120 characters." };
  if (!Number.isInteger(year) || year < GRAD_YEAR_MIN || year > GRAD_YEAR_MAX) return { ok: false, error: `Graduation year: ${GRAD_YEAR_MIN}–${GRAD_YEAR_MAX}.` };
  await connect();
  const res = await CampusAmbassador.updateOne({ _id: id }, { $set: { name, college, graduationYear: year, adminNote: note } });
  if (!res.matchedCount) return { ok: false, error: "Ambassador not found." };
  await audit(g.admin, "edited ambassador", name);
  return { ok: true };
}

/** Removes someone from the programme. Registrations they brought in keep their code for the record. */
export async function removeAmbassador(id: string): Promise<ActionResult> {
  const g = await guard("ambassadors", true);
  if (!g.ok) return g;
  if (!isId(id)) return { ok: false, error: "Ambassador not found." };
  await connect();
  const gone = await CampusAmbassador.findOneAndDelete({ _id: id }).select("name ambassadorCode");
  if (!gone) return { ok: false, error: "Ambassador not found." };
  await audit(g.admin, "removed ambassador", `${gone.name} (${gone.ambassadorCode})`);
  return { ok: true };
}

/** Rewrites every stored referral count from the registrations that actually carry each code. */
export async function recountReferrals(): Promise<ActionResult<{ ambassadors: number }>> {
  const g = await guard("ambassadors", true);
  if (!g.ok) return g;
  await connect();
  const codes = (await CampusAmbassador.distinct("ambassadorCode")) as string[];
  await syncReferralCounts(codes);
  // Registrations pointing at codes that no longer exist stay as they are; they just aren't anyone's.
  const orphaned = await Registration.countDocuments({ referredByCode: { $exists: true, $nin: [null, "", ...codes] } });
  await audit(g.admin, "recounted referrals", `${codes.length} ambassadors`, orphaned ? `${orphaned} registrations carry a code with no ambassador` : "");
  return { ok: true, ambassadors: codes.length };
}
