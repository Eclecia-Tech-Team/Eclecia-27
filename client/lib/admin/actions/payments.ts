"use server";

import connect from "@/lib/mongoose";
import Event from "@/lib/models/Events";
import Registration from "@/lib/models/Registrations";
import Team from "@/lib/models/Team";
import { guardAny } from "@/lib/admin/session";
import { audit } from "@/lib/admin/audit";
import type { ActionResult } from "./events";

const isId = (id: unknown): id is string => typeof id === "string" && /^[a-f\d]{24}$/i.test(id);
type Status = "paid" | "pending" | "failed";

/** Marks one payable (a solo entry or a team). Returns a short reason when it can't. */
async function mark(kind: "solo" | "team", id: string, status: Status): Promise<string | null> {
  if (!isId(id)) return "not found";
  if (kind === "solo") {
    if (status === "failed") status = "pending";
    const reg = await Registration.findOne({ _id: id, isInTeam: false }).select("eventId");
    if (!reg) return "not found";
    const event = await Event.findById(reg.eventId).select("isPaidEvent").lean<{ isPaidEvent: boolean }>();
    if (!event?.isPaidEvent) return "free event";
    await Registration.updateOne({ _id: id }, { $set: { verified: status === "paid" } });
    return null;
  }
  const team = await Team.findById(id).select("eventId team").lean<{ eventId: unknown; team: unknown[] }>();
  if (!team) return "not found";
  const event = await Event.findById(team.eventId).select("isPaidEvent minMembersPerTeam").lean<{ isPaidEvent: boolean; minMembersPerTeam?: number }>();
  if (!event?.isPaidEvent) return "free event";
  const min = event.minMembersPerTeam ?? 1;
  if (status === "paid" && team.team.length < min) return `team has ${team.team.length} of ${min} members`;
  await Team.updateOne({ _id: id }, { $set: { paymentStatus: status === "paid" ? "completed" : status } });
  await Registration.updateMany({ teamId: id }, { $set: { verified: status === "paid" } });
  return null;
}

export async function markPayments(items: { kind: "solo" | "team"; id: string }[], status: Status): Promise<ActionResult<{ changed: number; problems: string[] }>> {
  const g = await guardAny(["payments", "registrations"], true);
  if (!g.ok) return g;
  if (!["paid", "pending", "failed"].includes(status)) return { ok: false, error: "Unknown status." };
  const list = (items ?? []).slice(0, 500);
  if (!list.length) return { ok: false, error: "Nothing selected." };
  await connect();
  let changed = 0;
  const problems: string[] = [];
  for (const item of list) {
    const why = await mark(item.kind === "team" ? "team" : "solo", item.id, status);
    if (why) problems.push(why);
    else changed += 1;
  }
  await audit(g.admin, `payments marked ${status}`, `${changed} of ${list.length}`, problems.slice(0, 5).join("; "));
  return { ok: true, changed, problems };
}

export interface CodeOutcome {
  code: string;
  result: "paid" | "already paid" | "not found" | "not the payer" | "free event" | string;
  who?: string;
  event?: string;
}

/**
 * Paste the registration IDs the payment provider says were paid (any
 * separators, any case). Each is matched to its solo entry or its team (the
 * leader's ID pays for the team) and marked paid. Nothing else is touched.
 */
export async function confirmPaidCodes(text: string): Promise<ActionResult<{ outcomes: CodeOutcome[]; paid: number }>> {
  const g = await guardAny(["payments", "registrations"], true);
  if (!g.ok) return g;
  const codes = Array.from(new Set((String(text ?? "").toUpperCase().match(/REG-[A-Z0-9]{4,12}/g) ?? []))).slice(0, 1000);
  if (!codes.length) return { ok: false, error: "No registration IDs found. They look like REG-AB12CD34." };
  await connect();
  const regs = await Registration.find({ registrationCode: { $in: codes } })
    .populate("participant", "fullName username")
    .populate("eventId", "eventName isPaidEvent")
    .populate("teamId", "teamLeader paymentStatus teamName teamCode")
    .lean<
      {
        _id: unknown;
        registrationCode: string;
        verified: boolean;
        participant: { _id: unknown; fullName?: string; username: string } | null;
        eventId: { eventName: string; isPaidEvent: boolean } | null;
        teamId: { _id: unknown; teamLeader: unknown; paymentStatus?: string; teamName?: string; teamCode: string } | null;
      }[]
    >();
  const byCode = new Map(regs.map((r) => [r.registrationCode, r]));
  const outcomes: CodeOutcome[] = [];
  let paid = 0;
  for (const code of codes) {
    const r = byCode.get(code);
    if (!r) {
      outcomes.push({ code, result: "not found" });
      continue;
    }
    const who = r.teamId ? `${r.teamId.teamName || r.teamId.teamCode} (team)` : r.participant?.fullName || r.participant?.username || "";
    const base = { code, who, event: r.eventId?.eventName ?? "" };
    if (!r.eventId?.isPaidEvent) outcomes.push({ ...base, result: "free event" });
    else if (r.teamId && String(r.teamId.teamLeader) !== String(r.participant?._id)) outcomes.push({ ...base, result: "not the payer" });
    else if (r.teamId ? r.teamId.paymentStatus === "completed" : r.verified) outcomes.push({ ...base, result: "already paid" });
    else {
      const why = await mark(r.teamId ? "team" : "solo", String(r.teamId ? r.teamId._id : r._id), "paid");
      if (why) outcomes.push({ ...base, result: why });
      else {
        paid += 1;
        outcomes.push({ ...base, result: "paid" });
      }
    }
  }
  await audit(g.admin, "confirmed payments from pasted IDs", `${paid} paid of ${codes.length} IDs`);
  return { ok: true, outcomes, paid };
}
