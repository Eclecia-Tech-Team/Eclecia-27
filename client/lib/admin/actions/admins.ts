"use server";

import connect from "@/lib/mongoose";
import AdminUser from "@/lib/models/AdminUser";
import { sendAdminInviteEmail } from "@/lib/auth-mail";
import { after } from "next/server";
import { guard } from "@/lib/admin/session";
import { audit } from "@/lib/admin/audit";
import { ROLE_ACCESS, ROLE_INFO, isAdminRole, type AdminRole } from "@/lib/admin/access";
import Event from "@/lib/models/Events";
import { adminPath } from "@/lib/admin/path";
import type { ActionResult } from "./events";

const isId = (id: unknown): id is string => typeof id === "string" && /^[a-f\d]{24}$/i.test(id);

/** A role and, for an Event POC, the events they look after (which must exist). */
async function checkRole(role: unknown, events: unknown): Promise<{ role: AdminRole; events: string[] } | string> {
  if (!isAdminRole(role)) return "Pick a role.";
  if (role !== "event_poc") return { role, events: [] };
  const ids = Array.isArray(events) ? [...new Set(events.filter(isId))] : [];
  if (!ids.length) return "Pick at least one event for this Event POC.";
  await connect();
  const found = await Event.find({ _id: { $in: ids } }).select("_id").lean<{ _id: unknown }[]>();
  if (found.length !== ids.length) return "One of those events no longer exists.";
  return { role, events: ids };
}
const describe = (r: { role: AdminRole; events: string[] }) => (r.role === "event_poc" ? `${ROLE_INFO[r.role].label} (${r.events.length} event${r.events.length === 1 ? "" : "s"})` : ROLE_INFO[r.role].label);

export async function inviteAdmin(input: { email: string; role: string; events: string[] }): Promise<ActionResult> {
  const g = await guard("admins");
  if (!g.ok) return g;
  const email = String(input.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid email." };
  const r = await checkRole(input.role, input.events);
  if (typeof r === "string") return { ok: false, error: r };

  await connect();
  if (await AdminUser.exists({ email })) return { ok: false, error: "They're already on the list." };
  await AdminUser.create({ email, ...r, invitedBy: g.admin.email });
  await audit(g.admin, "invited admin", email, describe(r));

  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.eclecia-hitk.in").replace(/\/+$/, "");
  const eventNames = r.events.length
    ? (await Event.find({ _id: { $in: r.events } }).select("eventName").sort({ eventName: 1 }).lean<{ eventName: string }[]>()).map((e) => e.eventName)
    : [];
  // `after`: the invite still goes out even though the action returns first.
  after(() =>
    sendAdminInviteEmail(email, {
    role: ROLE_INFO[r.role].label,
    can: ROLE_ACCESS[r.role].can,
    events: eventNames,
    invitedBy: g.admin.id === "master" ? "Super Admin" : g.admin.email,
    loginUrl: `${site}${adminPath("/login")}`,
    }).catch((err) => console.error("[admin] invite mail failed", err)),
  );
  return { ok: true };
}

export async function updateAdmin(id: string, input: { role: string; events: string[] }): Promise<ActionResult> {
  const g = await guard("admins");
  if (!g.ok) return g;
  if (!isId(id)) return { ok: false, error: "Admin not found." };
  if (id === g.admin.id) return { ok: false, error: "You can't change your own role." };
  const r = await checkRole(input.role, input.events);
  if (typeof r === "string") return { ok: false, error: r };
  await connect();
  const target = await AdminUser.findById(id).select("email role").lean<{ email: string; role: string }>();
  if (!target) return { ok: false, error: "Admin not found." };
  if (target.role === "admin" && r.role !== "admin" && (await AdminUser.countDocuments({ role: "admin" })) <= 1) {
    return { ok: false, error: "That's the last admin. Make someone else admin first." };
  }
  await AdminUser.updateOne({ _id: id }, { $set: { ...r, areas: [] } });
  await audit(g.admin, "changed role", target.email, `${target.role} → ${describe(r)}`);
  return { ok: true };
}

export async function removeAdmin(id: string): Promise<ActionResult> {
  const g = await guard("admins");
  if (!g.ok) return g;
  if (!isId(id)) return { ok: false, error: "Admin not found." };
  if (id === g.admin.id) return { ok: false, error: "You can't remove yourself." };
  await connect();
  const target = await AdminUser.findById(id).select("email role").lean<{ email: string; role: string }>();
  if (!target) return { ok: false, error: "Admin not found." };
  if (target.role === "admin" && (await AdminUser.countDocuments({ role: "admin" })) <= 1) {
    return { ok: false, error: "That's the last admin. Make someone else admin first." };
  }
  await AdminUser.deleteOne({ _id: id });
  await audit(g.admin, "removed admin", target.email, target.role);
  return { ok: true };
}

/** Forgotten or leaked password: signs them out everywhere; they choose a new one at next sign-in (code-confirmed). */
export async function resetAdminPassword(id: string): Promise<ActionResult> {
  const g = await guard("admins");
  if (!g.ok) return g;
  if (!isId(id)) return { ok: false, error: "Admin not found." };
  await connect();
  const target = await AdminUser.findOneAndUpdate(
    { _id: id },
    { $set: { passwordHash: null, passwordSetAt: null }, $inc: { sessionVersion: 1 } },
  ).select("email");
  if (!target) return { ok: false, error: "Admin not found." };
  await audit(g.admin, "reset password", target.email);
  return { ok: true };
}
