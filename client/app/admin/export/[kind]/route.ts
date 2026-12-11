import connect from "@/lib/mongoose";
import User from "@/lib/models/User";
import { getAdmin } from "@/lib/admin/session";
import { can, canExport, eventScope, type AdminArea } from "@/lib/admin/access";
import { exportRegistrations } from "@/lib/admin/queries";
import { listTeams } from "@/lib/admin/teams";
import { listPayments } from "@/lib/admin/payments";
import { listAmbassadors } from "@/lib/admin/ambassadors";
import { audit } from "@/lib/admin/audit";
import { toCsv, toXlsx, type Sheet } from "@/lib/admin/sheets";

const AREA: Record<string, AdminArea> = { registrations: "registrations", teams: "registrations", payments: "payments", participants: "participants", ambassadors: "ambassadors" };

/**
 * GET /<ADMIN_PATH>/export/<kind> (served from app/admin via proxy.ts)?format=csv|xlsx&…filters
 * The current filtered view of a list, as a spreadsheet. Excel exports of
 * registrations get one tab per event when they span several.
 */
export async function GET(request: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const admin = await getAdmin();
  const area = AREA[kind];
  if (!admin || !area || !can(admin, area) || !canExport(admin, area)) return new Response("Unauthorized", { status: 401 });
  // Event POCs only ever get their own events' rows.
  const scope = eventScope(admin);

  const sp = new URL(request.url).searchParams;
  const get = (k: string) => sp.get(k) ?? "";
  const format = get("format") === "xlsx" ? "xlsx" : "csv";
  let sheets: Sheet[];

  if (kind === "registrations") {
    const rows = await exportRegistrations({ eventId: get("event"), scope, status: get("status"), kind: get("kind"), q: get("q"), qin: get("qin"), ref: get("ref") });
    const header = ["Registration ID", "Event", "Name", "Username", "Email", "Phone", "College", "Stream", "Team", "Team code", "Leader", "Team payment", "Confirmed", "Checked in", "Checked in at", "Food packets", "Referred by", "Registered at"];
    const line = (r: (typeof rows)[number]) => [
      r.code, r.eventName, r.participant.name, r.participant.username, r.participant.email, r.participant.phone, r.participant.college, r.participant.stream,
      r.team?.name ?? "", r.team?.code ?? "", r.team ? r.team.isLeader : "", r.team?.payment ?? "", r.verified, r.checkedIn, r.checkedInAt ?? "", r.food, r.referredBy, r.createdAt,
    ];
    const byEvent = new Map<string, typeof rows>();
    for (const r of rows) byEvent.set(r.eventName, [...(byEvent.get(r.eventName) ?? []), r]);
    sheets = format === "xlsx" && byEvent.size > 1
      ? [{ name: "All", header, rows: rows.map(line) }, ...Array.from(byEvent, ([name, list]) => ({ name, header, rows: list.map(line) }))]
      : [{ name: "Registrations", header, rows: rows.map(line) }];
  } else if (kind === "teams") {
    const rows = await listTeams({ eventId: get("event"), scope, state: get("state"), q: get("q") });
    sheets = [{
      name: "Teams",
      header: ["Team", "Join code", "Event", "Leader", "Leader email", "Members", "Minimum", "Maximum", "Paid event", "Fee", "Payment", "Leader's registration ID", "Confirmed members", "Checked in", "Created at"],
      rows: rows.map((t) => [t.name, t.code, t.eventName, t.leader, t.leaderEmail, t.size, t.min, t.max, t.paid, t.fee, t.payment ?? "", t.payCode, t.verified, t.checkedIn, t.createdAt]),
    }];
  } else if (kind === "payments") {
    const { rows } = await listPayments({ eventId: get("event"), scope, status: get("status"), q: get("q") });
    sheets = [{
      name: "Payments",
      header: ["Registration ID", "Payer", "Email", "Phone", "Event", "Team", "Members", "Amount", "Status", "Registered at"],
      rows: rows.map((p) => [p.code, p.payer, p.email, p.phone, p.eventName, p.team, p.members, p.amount, p.status, p.createdAt]),
    }];
  } else if (kind === "ambassadors") {
    const rows = await listAmbassadors({ q: get("q"), status: get("status") });
    sheets = [{
      name: "Ambassadors",
      header: ["Rank", "Name", "Code", "College", "Graduation year", "Email", "Phone", "Status", "Confirmed referrals", "All referrals", "People brought in", "Note", "Joined at"],
      rows: rows.map((a, i) => [i + 1, a.name, a.code, a.college, a.year, a.email, a.phone, a.status, a.confirmed, a.referrals, a.people, a.note, a.joined]),
    }];
  } else {
    await connect();
    const filter = get("filter");
    const users = await User.find(filter === "complete" ? { isProfileComplete: true } : filter === "incomplete" ? { isProfileComplete: { $ne: true } } : {})
      .select("username email fullName phoneNumber college stream provider verified isProfileComplete createdAt")
      .sort({ createdAt: -1 })
      .limit(50000)
      .lean<{ username: string; email: string; fullName?: string; phoneNumber?: string; college?: string; stream?: string; provider?: string; verified?: boolean; isProfileComplete?: boolean; createdAt: Date }[]>();
    sheets = [{
      name: "Participants",
      header: ["Name", "Username", "Email", "Phone", "College", "Stream", "Sign-in", "Email verified", "Profile complete", "Joined at"],
      rows: users.map((u) => [u.fullName ?? "", u.username, u.email, u.phoneNumber ?? "", u.college ?? "", u.stream ?? "", u.provider ?? "credentials", Boolean(u.verified), Boolean(u.isProfileComplete), u.createdAt.toISOString()]),
    }];
  }

  // Exports carry phone numbers and emails: leave a trace of who took what.
  await audit(admin, `exported ${kind}`, `${sheets[0].rows.length} rows`, format);
  const stamp = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const filename = `eclecia-${kind}-${stamp}.${format}`;
  const headers = { "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" };
  if (format === "xlsx") {
    return new Response(toXlsx(sheets) as unknown as BodyInit, { headers: { ...headers, "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } });
  }
  return new Response(toCsv(sheets[0]), { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" } });
}
