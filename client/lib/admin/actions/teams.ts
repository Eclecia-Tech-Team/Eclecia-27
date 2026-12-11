"use server";

import connect from "@/lib/mongoose";
import Event from "@/lib/models/Events";
import Registration from "@/lib/models/Registrations";
import Team from "@/lib/models/Team";
import User from "@/lib/models/User";
import { guard, guardAny } from "@/lib/admin/session";
import { eventScope, inScope } from "@/lib/admin/access";
import { audit } from "@/lib/admin/audit";
import { getPersonDetail, getTeamDetail, type PersonDetail, type TeamDetail } from "@/lib/admin/teams";
import { referralCodesOf, syncReferralCounts } from "@/lib/referrals";
import type { ActionResult } from "./events";

const isId = (id: unknown): id is string => typeof id === "string" && /^[a-f\d]{24}$/i.test(id);

/** Detail panels load through actions so any list can open them without a page change. */
export async function loadTeam(id: string): Promise<ActionResult<{ team: TeamDetail }>> {
  const g = await guardAny(["registrations", "payments", "checkin"]);
  if (!g.ok) return g;
  const team = await getTeamDetail(id);
  // Event POCs open only teams in their own events.
  if (!team || !inScope(g.admin, team.eventId)) return { ok: false, error: "Team not found." };
  return { ok: true, team };
}

export async function loadPerson(id: string): Promise<ActionResult<{ person: PersonDetail }>> {
  const g = await guardAny(["participants", "registrations", "ambassadors"]);
  if (!g.ok) return g;
  const person = await getPersonDetail(id);
  if (!person) return { ok: false, error: "Person not found." };
  const scope = eventScope(g.admin);
  if (scope) {
    // Event POCs see someone only through an entry in one of their events, and only those entries.
    const registrations = person.registrations.filter((r) => scope.includes(r.eventId));
    if (!registrations.length) return { ok: false, error: "Person not found." };
    return { ok: true, person: { ...person, registrations, ambassador: null } };
  }
  return { ok: true, person };
}

export async function renameTeam(teamId: string, name: string): Promise<ActionResult> {
  const g = await guard("registrations", true);
  if (!g.ok) return g;
  const clean = String(name ?? "").trim();
  if (!isId(teamId) || clean.length < 2 || clean.length > 40) return { ok: false, error: "Team names are 2–40 characters." };
  await connect();
  const team = await Team.findOneAndUpdate({ _id: teamId }, { $set: { teamName: clean } }).select("teamName teamCode");
  if (!team) return { ok: false, error: "Team not found." };
  await audit(g.admin, "renamed team", team.teamCode, `${team.teamName ?? ""} → ${clean}`);
  return { ok: true };
}

/** Takes one member out of a team and cancels their registration. The leader can't be removed (disband instead). */
export async function removeTeamMember(teamId: string, userId: string): Promise<ActionResult> {
  const g = await guard("registrations", true);
  if (!g.ok) return g;
  if (!isId(teamId) || !isId(userId)) return { ok: false, error: "Team not found." };
  await connect();
  const team = await Team.findById(teamId).select("teamLeader teamCode teamName");
  if (!team) return { ok: false, error: "Team not found." };
  if (String(team.teamLeader) === userId) return { ok: false, error: "That's the leader. Disband the team instead." };
  const codes = await referralCodesOf({ teamId, participant: userId });
  await Team.updateOne({ _id: teamId }, { $pull: { team: userId } });
  const res = await Registration.deleteOne({ teamId, participant: userId });
  if (!res.deletedCount) return { ok: false, error: "They aren't in this team." };
  await syncReferralCounts(codes);
  const user = await User.findById(userId).select("fullName username").lean<{ fullName?: string; username: string }>();
  await audit(g.admin, "removed team member", team.teamName || team.teamCode, user?.fullName || user?.username || userId);
  return { ok: true };
}

/** Deletes a team and every member's registration for that event. Not undoable. */
export async function disbandTeam(teamId: string): Promise<ActionResult> {
  const g = await guard("registrations", true);
  if (!g.ok) return g;
  if (!isId(teamId)) return { ok: false, error: "Team not found." };
  await connect();
  const team = await Team.findById(teamId).select("eventId teamCode teamName team");
  if (!team) return { ok: false, error: "Team not found." };
  const codes = await referralCodesOf({ teamId });
  await Registration.deleteMany({ teamId });
  await Event.updateOne({ _id: team.eventId }, { $pull: { registrations: team._id } });
  await Team.deleteOne({ _id: teamId });
  await syncReferralCounts(codes);
  await audit(g.admin, "disbanded team", team.teamName || team.teamCode, `${team.team.length} members`);
  return { ok: true };
}

/** Cancels one solo registration (wrong event, duplicate account, asked to withdraw). Team members: use the team panel. */
export async function cancelRegistration(regId: string): Promise<ActionResult> {
  const g = await guard("registrations", true);
  if (!g.ok) return g;
  if (!isId(regId)) return { ok: false, error: "Registration not found." };
  await connect();
  const reg = await Registration.findById(regId).select("eventId participant teamId referredByCode registrationCode");
  if (!reg) return { ok: false, error: "Registration not found." };
  if (reg.teamId) return { ok: false, error: "They're in a team. Remove them from the team panel." };
  await Registration.deleteOne({ _id: regId });
  await Event.updateOne({ _id: reg.eventId }, { $pull: { registrations: reg._id } });
  await syncReferralCounts([reg.referredByCode]);
  const [user, event] = await Promise.all([
    User.findById(reg.participant).select("fullName username").lean<{ fullName?: string; username: string }>(),
    Event.findById(reg.eventId).select("eventName").lean<{ eventName: string }>(),
  ]);
  await audit(g.admin, "cancelled registration", `${user?.fullName || user?.username || "?"} @ ${event?.eventName ?? "?"}`, reg.registrationCode ?? "");
  return { ok: true };
}
