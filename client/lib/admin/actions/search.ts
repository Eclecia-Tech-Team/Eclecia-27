"use server";

import connect from "@/lib/mongoose";
import Event from "@/lib/models/Events";
import Registration from "@/lib/models/Registrations";
import Team from "@/lib/models/Team";
import User from "@/lib/models/User";
import CampusAmbassador from "@/lib/models/CampusAmbassador";
import { getAdmin } from "@/lib/admin/session";
import { can, eventScope } from "@/lib/admin/access";
import { adminPath } from "@/lib/admin/path";

export interface SearchHit {
  kind: "event" | "person" | "team" | "registration" | "ambassador";
  id: string;
  title: string;
  sub: string;
  /** Where to go, or which panel to open. */
  href: string;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** ⌘K search across everything the signed-in admin may read. */
export async function globalSearch(input: string): Promise<SearchHit[]> {
  const admin = await getAdmin();
  const q = String(input ?? "").trim();
  if (!admin || q.length < 2) return [];
  await connect();
  const re = new RegExp(escapeRe(q), "i");
  const hits: SearchHit[] = [];

  const jobs: Promise<void>[] = [];
  if (can(admin, "events")) {
    const scope = eventScope(admin);
    jobs.push(
      Event.find({ $or: [{ eventName: re }, { slug: re }, { kind: re }], ...(scope ? { _id: { $in: scope } } : {}) })
        .select("eventName category")
        .limit(5)
        .lean<{ _id: unknown; eventName: string; category: string }[]>()
        .then((rows) => void rows.forEach((e) => hits.push({ kind: "event", id: String(e._id), title: e.eventName, sub: e.category, href: `${adminPath()}/events/${e._id}` }))),
    );
  }
  const scope = eventScope(admin);
  // Event POCs find only people and entries in their own events.
  const inEvents = scope ? { eventId: { $in: scope } } : {};
  const scopedPeople = scope ? { _id: { $in: await Registration.distinct("participant", inEvents) } } : {};
  if (can(admin, "participants") || can(admin, "registrations")) {
    jobs.push(
      User.find({ ...scopedPeople, $or: [{ fullName: re }, { username: re }, { email: re }, { phoneNumber: re }] })
        .select("fullName username email")
        .limit(6)
        .lean<{ _id: unknown; fullName?: string; username: string; email: string }[]>()
        .then((rows) => void rows.forEach((u) => hits.push({ kind: "person", id: String(u._id), title: u.fullName || u.username, sub: u.email, href: scope ? `${adminPath()}/registrations?person=${u._id}` : `${adminPath()}/participants?person=${u._id}` }))),
    );
  }
  if (can(admin, "registrations") || can(admin, "payments")) {
    jobs.push(
      Team.find({ ...inEvents, $or: [{ teamName: re }, { teamCode: re }] })
        .select("teamName teamCode")
        .limit(5)
        .lean<{ _id: unknown; teamName?: string; teamCode: string }[]>()
        .then((rows) => void rows.forEach((t) => hits.push({ kind: "team", id: String(t._id), title: t.teamName || t.teamCode, sub: t.teamCode, href: `${adminPath()}/registrations?view=teams&team=${t._id}` }))),
      Registration.find({ ...inEvents, registrationCode: re })
        .select("registrationCode participant eventId")
        .populate("participant", "fullName username")
        .populate("eventId", "eventName")
        .limit(5)
        .lean<{ _id: unknown; registrationCode: string; participant: { fullName?: string; username: string } | null; eventId: { eventName: string } | null }[]>()
        .then((rows) =>
          void rows.forEach((r) =>
            hits.push({
              kind: "registration",
              id: String(r._id),
              title: r.registrationCode,
              sub: `${r.participant?.fullName || r.participant?.username || "?"} · ${r.eventId?.eventName ?? "?"}`,
              href: `${adminPath()}/registrations?q=${encodeURIComponent(r.registrationCode)}`,
            }),
          ),
        ),
    );
  }
  if (can(admin, "ambassadors")) {
    jobs.push(
      CampusAmbassador.find({ $or: [{ name: re }, { ambassadorCode: re }, { college: re }] })
        .select("name ambassadorCode college")
        .limit(5)
        .lean<{ _id: unknown; name: string; ambassadorCode: string; college: string }[]>()
        .then((rows) => void rows.forEach((a) => hits.push({ kind: "ambassador", id: String(a._id), title: a.name, sub: `${a.ambassadorCode} · ${a.college}`, href: `${adminPath()}/ambassadors?q=${encodeURIComponent(a.ambassadorCode)}` }))),
    );
  }
  await Promise.all(jobs);
  const order = ["event", "person", "team", "registration", "ambassador"];
  return hits.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}
