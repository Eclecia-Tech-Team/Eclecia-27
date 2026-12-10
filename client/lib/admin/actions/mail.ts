"use server";

import mongoose from "mongoose";
import connect from "@/lib/mongoose";
import Event from "@/lib/models/Events";
import Registration from "@/lib/models/Registrations";
import Team from "@/lib/models/Team";
import User from "@/lib/models/User";
import AdminUser from "@/lib/models/AdminUser";
import CampusAmbassador from "@/lib/models/CampusAmbassador";
import MailLog from "@/lib/models/MailLog";
import MailTemplate from "@/lib/models/MailTemplate";
import { getCustomAnnouncementEmailHtml } from "@/components/emails";
import { sendBroadcast } from "@/lib/auth-mail";
import { guard } from "@/lib/admin/session";
import { audit } from "@/lib/admin/audit";
import { fillVars, textToEmailHtml, type MailVars } from "@/lib/admin/mail-body";
import type { ActionResult } from "./events";

export type EventScope = "all" | "confirmed" | "unconfirmed" | "checkedin" | "absent" | "leaders";

/** Who gets the mail. */
export type Audience =
  | { kind: "everyone" }
  | { kind: "incomplete" }
  | { kind: "unregistered" }
  | { kind: "event"; eventId: string; scope: EventScope }
  | { kind: "ambassadors"; status: "" | "active" | "pending" | "suspended" }
  | { kind: "admins" }
  /** Hand-picked from a list: "person:ID", "team:ID", "reg:ID", "amb:ID". */
  | { kind: "picked"; refs: string[] }
  | { kind: "emails"; emails: string };

/** One send is capped so a slip can't email the whole database twice over. */
const MAX_RECIPIENTS = 5000;
const isId = (s: string) => /^[a-f\d]{24}$/i.test(s);

export type Recipient = MailVars & { email: string };
type Person = { _id: mongoose.Types.ObjectId; email: string; fullName?: string; username?: string; college?: string };
type Reg = {
  participant: Person | null;
  registrationCode?: string;
  eventId?: { eventName: string } | null;
  teamId?: { teamName?: string; teamCode?: string } | null;
};
const PERSON = "email fullName username college";
const nameOf = (u: Pick<Person, "fullName" | "username">) => u.fullName || u.username || "there";
const person = (u: Person): Recipient => ({ email: u.email, name: nameOf(u), college: u.college ?? "" });
const fromReg = (r: Reg): Recipient => ({
  ...person(r.participant!),
  event: r.eventId?.eventName ?? "",
  regId: r.registrationCode ?? "",
  team: r.teamId?.teamName ?? "",
  teamCode: r.teamId?.teamCode ?? "",
});

async function ambassadors(filter: Record<string, unknown>): Promise<Recipient[]> {
  const rows = await CampusAmbassador.find(filter)
    .populate("userId", PERSON)
    .lean<{ name: string; college: string; ambassadorCode: string; userId: Person | null }[]>();
  const counts = await Registration.aggregate<{ _id: string; n: number }>([
    { $match: { referredByCode: { $in: rows.map((r) => r.ambassadorCode) } } },
    { $group: { _id: "$referredByCode", n: { $sum: 1 } } },
  ]);
  const n = new Map(counts.map((c) => [c._id, c.n]));
  return rows
    .filter((a) => a.userId?.email)
    .map((a) => ({ email: a.userId!.email, name: a.name || nameOf(a.userId!), college: a.college, code: a.ambassadorCode, referrals: String(n.get(a.ambassadorCode) ?? 0) }));
}

const regsOf = (filter: Record<string, unknown>) =>
  Registration.find(filter).populate("participant", PERSON).populate("eventId", "eventName").populate("teamId", "teamName teamCode").lean<Reg[]>();

async function resolve(audience: Audience): Promise<Recipient[] | string> {
  await connect();
  switch (audience.kind) {
    case "everyone":
    case "incomplete":
    case "unregistered": {
      const filter =
        audience.kind === "incomplete" ? { isProfileComplete: { $ne: true } } : audience.kind === "unregistered" ? { _id: { $nin: await Registration.distinct("participant") } } : {};
      const users = await User.find(filter).select(PERSON).limit(MAX_RECIPIENTS + 1).lean<Person[]>();
      return users.map(person);
    }
    case "event": {
      if (!isId(audience.eventId)) return "Pick an event.";
      if (!(await Event.exists({ _id: audience.eventId }))) return "Event not found.";
      const filter: Record<string, unknown> = { eventId: audience.eventId };
      if (audience.scope === "confirmed") filter.verified = true;
      if (audience.scope === "unconfirmed") filter.verified = false;
      if (audience.scope === "checkedin") filter.checkedIn = true;
      if (audience.scope === "absent") Object.assign(filter, { verified: true, checkedIn: false });
      if (audience.scope === "leaders") {
        const leaders = await Team.find({ eventId: audience.eventId }).select("teamLeader").lean<{ teamLeader: mongoose.Types.ObjectId }[]>();
        filter.participant = { $in: leaders.map((t) => t.teamLeader) };
      }
      return (await regsOf(filter)).filter((r) => r.participant?.email).map(fromReg);
    }
    case "ambassadors":
      return ambassadors(audience.status ? { status: audience.status } : {});
    case "admins": {
      const admins = await AdminUser.find().select("email").lean<{ email: string }[]>();
      return admins.map((a) => ({ email: a.email, name: a.email.split("@")[0] }));
    }
    case "picked": {
      const ids = (prefix: string) =>
        (audience.refs ?? [])
          .filter((r) => typeof r === "string" && r.startsWith(`${prefix}:`))
          .map((r) => r.slice(prefix.length + 1))
          .filter(isId);
      const [people, regs, teamRegs, ambs] = await Promise.all([
        ids("person").length ? User.find({ _id: { $in: ids("person") } }).select(PERSON).lean<Person[]>() : [],
        ids("reg").length ? regsOf({ _id: { $in: ids("reg") } }) : [],
        ids("team").length ? regsOf({ teamId: { $in: ids("team") } }) : [],
        ids("amb").length ? ambassadors({ _id: { $in: ids("amb") } }) : [],
      ]);
      // Most specific first: de-duplication keeps the first row for an address.
      return [...[...regs, ...teamRegs].filter((r) => r.participant?.email).map(fromReg), ...ambs, ...people.map(person)];
    }
    case "emails": {
      const emails = Array.from(
        new Set(
          String(audience.emails ?? "")
            .split(/[\s,;]+/)
            .map((e) => e.trim().toLowerCase())
            .filter(Boolean),
        ),
      );
      const bad = emails.find((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
      if (bad) return `"${bad}" isn't an email address.`;
      const known = await User.find({ email: { $in: emails } }).select(PERSON).lean<Person[]>();
      const byEmail = new Map(known.map((u) => [u.email, u]));
      return emails.map((email) => {
        const u = byEmail.get(email);
        return u ? person(u) : { email, name: "there" };
      });
    }
    default:
      return "Pick who gets this.";
  }
}

const dedupe = (list: Recipient[]) => Array.from(new Map(list.map((r) => [r.email, r])).values());

/** How many people an audience reaches, plus a few real recipients to preview the message as. */
export async function countAudience(audience: Audience): Promise<ActionResult<{ count: number; samples: Recipient[] }>> {
  const g = await guard("mail");
  if (!g.ok) return g;
  const list = await resolve(audience);
  if (typeof list === "string") return { ok: false, error: list };
  const unique = dedupe(list);
  return { ok: true, count: unique.length, samples: unique.slice(0, 12) };
}

const describe = (a: Audience) =>
  a.kind === "event" ? `event registrants (${a.scope})` : a.kind === "ambassadors" ? `ambassadors${a.status ? ` (${a.status})` : ""}` : a.kind === "picked" ? "hand-picked" : a.kind === "emails" ? "typed addresses" : a.kind;

const render = (subject: string, body: string, r: MailVars) => {
  const s = fillVars(subject, r);
  return { subject: s, html: getCustomAnnouncementEmailHtml({ headline: s, badge: "ECLECIA'27 DISPATCH", messageHtml: textToEmailHtml(fillVars(body, r)) }) };
};

/** sendBroadcast throws when email isn't configured in production: say so instead of a blank failure. */
async function deliver(messages: Parameters<typeof sendBroadcast>[0]): Promise<{ sent: number; error?: string }> {
  try {
    return await sendBroadcast(messages);
  } catch (e) {
    console.error("[admin mail]", e);
    return { sent: 0, error: process.env.RESEND_API_KEY ? "the mail service could not be reached" : "email sending isn't set up on this server (RESEND_API_KEY is missing)" };
  }
}

function check(input: { subject: string; body: string }): string | { subject: string; body: string } {
  const subject = String(input.subject ?? "").trim();
  const body = String(input.body ?? "").trim();
  if (!subject || subject.length > 150) return "Subject: 1–150 characters.";
  if (!body || body.length > 20000) return "Write the message.";
  return { subject, body };
}

export async function sendMail(input: { audience: Audience; subject: string; body: string }): Promise<ActionResult<{ sent: number }>> {
  const g = await guard("mail", true);
  if (!g.ok) return g;
  const msg = check(input);
  if (typeof msg === "string") return { ok: false, error: msg };

  const list = await resolve(input.audience);
  if (typeof list === "string") return { ok: false, error: list };
  const unique = dedupe(list);
  if (!unique.length) return { ok: false, error: "Nobody matches that audience." };
  if (unique.length > MAX_RECIPIENTS) return { ok: false, error: `That's over ${MAX_RECIPIENTS} people. Narrow the audience.` };

  const messages = unique.map((r) => ({ to: r.email, ...render(msg.subject, msg.body, r) }));
  const { sent, error } = await deliver(messages);
  const who = describe(input.audience);
  await Promise.all([
    MailLog.create({ by: g.admin.email, subject: msg.subject, audience: who, total: messages.length, sent, error: error ?? "" }),
    audit(g.admin, "sent mail", msg.subject, `${sent} of ${messages.length} delivered · audience: ${who}${error ? ` · stopped: ${error}` : ""}`),
  ]);
  if (error && !sent) return { ok: false, error: `Nothing was sent: ${error}.` };
  if (error) return { ok: false, error: `Stopped after ${sent} of ${messages.length}: ${error}. The first ${sent} already got it; don't resend to everyone.` };
  return { ok: true, sent };
}

/** Send the message to yourself first, filled in as one recipient would see it. */
export async function sendTestMail(input: { subject: string; body: string; as: MailVars }): Promise<ActionResult<{ to: string }>> {
  const g = await guard("mail", true);
  if (!g.ok) return g;
  const msg = check(input);
  if (typeof msg === "string") return { ok: false, error: msg };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g.admin.email)) return { ok: false, error: "Sign in with your own admin account to send yourself a test." };
  const vars: MailVars = { name: String(input.as?.name ?? "there").slice(0, 120) };
  for (const k of ["event", "team", "teamCode", "college", "regId", "code", "referrals"] as const) if (typeof input.as?.[k] === "string") vars[k] = input.as[k]!.slice(0, 160);
  const one = render(msg.subject, msg.body, vars);
  const { error } = await deliver([{ to: g.admin.email, subject: `[Test] ${one.subject}`, html: one.html }]);
  if (error) return { ok: false, error };
  return { ok: true, to: g.admin.email };
}

/* ---------- Templates ---------- */

export interface TemplateRow {
  id: string;
  name: string;
  subject: string;
  body: string;
}

/** Save the current message under a name; the same name overwrites. */
export async function saveTemplate(input: { name: string; subject: string; body: string }): Promise<ActionResult<{ template: TemplateRow }>> {
  const g = await guard("mail", true);
  if (!g.ok) return g;
  const name = String(input.name ?? "").trim();
  if (!name || name.length > 80) return { ok: false, error: "Template name: 1–80 characters." };
  const msg = check(input);
  if (typeof msg === "string") return { ok: false, error: msg };
  await connect();
  const doc = await MailTemplate.findOneAndUpdate({ name }, { $set: { ...msg, createdBy: g.admin.email } }, { upsert: true, new: true }).lean<{ _id: mongoose.Types.ObjectId }>();
  await audit(g.admin, "saved mail template", name);
  return { ok: true, template: { id: doc!._id.toString(), name, ...msg } };
}

export async function deleteTemplate(id: string): Promise<ActionResult> {
  const g = await guard("mail", true);
  if (!g.ok) return g;
  if (!isId(id)) return { ok: false, error: "Template not found." };
  await connect();
  const gone = await MailTemplate.findByIdAndDelete(id).lean<{ name: string }>();
  if (gone) await audit(g.admin, "deleted mail template", gone.name);
  return { ok: true };
}
