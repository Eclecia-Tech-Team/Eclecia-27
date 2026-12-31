/**
 * Who may do what in the control room. No server imports: the panel's client
 * components use this too, to hide what a role can't touch. Every server page
 * and action checks the same functions, so hiding is never the only guard.
 *
 * Super Admin (master key) and Admin: read and change everything, statistics,
 *   exports, mail, the activity log, the team and settings.
 * Fest POC: reads events, registrations, payments, ambassadors and participants;
 *   sees every statistic and can export. Changes nothing; no mail,
 *   notices, results, check-in, team page, activity log, admins or settings.
 * Event Volunteer: runs check-in; reads events, registrations and participants.
 *   No statistics, payments, mail, exports or log.
 * Event POC: only the events assigned to them: details, registrations, teams
 *   and payments for those events, with their figures. Read-only; can download
 *   their events' registration list.
 */

/** Stored role ids. Never rename these (they're in the database); rename the labels below instead. */
export const ADMIN_ROLES = ["admin", "fest_poc", "volunteer", "event_poc"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];
/** Roles from before the current set. Read as their nearest read-only equivalent; re-pick a role to update. */
export const LEGACY_ROLES = { viewer: "fest_poc", custom: "fest_poc" } as const satisfies Record<string, AdminRole>;

export const ADMIN_AREAS = ["events", "notices", "registrations", "payments", "checkin", "participants", "ambassadors", "mail", "results", "crew"] as const;
export type AdminArea = (typeof ADMIN_AREAS)[number];

/**
 * What each role is called in the panel and the invite email. Rename freely:
 * nothing else depends on these words.
 */
export const ROLE_INFO: Record<AdminRole | "master", { label: string; blurb: string }> = {
  master: { label: "Super Admin", blurb: "Signs in with the master key. Everything, including the team." },
  admin: { label: "Admin", blurb: "Everything: every area, statistics, exports, mail, settings and the team." },
  fest_poc: { label: "Fest POC", blurb: "Reads events, registrations, payments, ambassadors and participants, with every statistic, and can export. Changes nothing." },
  volunteer: { label: "Event Volunteer", blurb: "Runs check-in and sees the gate figures; reads people and events. No other statistics, payments, mail or exports." },
  event_poc: { label: "Event POC", blurb: "Sees only the events you assign: their details, who registered, teams and payments, and can download their registration list. Read-only." },
};
/** What a role can do, in plain words: the invite email lists `can`. `cannot` is kept for reference only and never sent. */
export const ROLE_ACCESS: Record<AdminRole, { can: string[]; cannot: string[] }> = {
  admin: {
    can: ["Read and change every area: events, notices, results, registrations, payments, participants, ambassadors, check-in, mail and the public team page", "See every statistic and download spreadsheets", "Invite, re-role and remove team members, and change site settings"],
    cannot: [],
  },
  fest_poc: {
    can: ["Read events, registrations, payments, campus ambassadors and participants", "See every statistic, including the overview and the live figures", "Download spreadsheets"],
    cannot: ["Change anything", "Open mail, notices, results or check-in", "Read the activity log", "Manage the team or site settings"],
  },
  volunteer: {
    can: ["Run the check-in desk: scan passes, hand out food, fix a scan", "See the gate figures: who is in, event by event", "Read events, registrations and participants"],
    cannot: ["See other statistics", "Open payments, mail or the activity log", "Download spreadsheets"],
  },
  event_poc: {
    can: ["Read the events assigned to you: details, schedule, rules and fees", "See who has registered for them, solo and in teams", "See who has paid and who hasn't", "See how entries are going for those events", "Download the registration list for those events, with contact details"],
    cannot: ["See other events or any other area", "Change anything"],
  },
};

/** Display order in pickers. */
export const ROLE_ORDER: AdminRole[] = ["admin", "fest_poc", "event_poc", "volunteer"];

export const AREA_INFO: Record<AdminArea, string> = {
  events: "Events",
  notices: "Notices",
  registrations: "Registrations",
  payments: "Payments",
  checkin: "Check-in",
  participants: "Participants",
  ambassadors: "Ambassadors",
  mail: "Mail",
  results: "Results",
  crew: "Team page",
};

export interface AdminIdentity {
  id: string;
  email: string;
  role: AdminRole | "master";
  /** Event POC: the event ids they look after. Empty for everyone else. */
  events: string[];
}
type Who = Pick<AdminIdentity, "role">;

const ALL = "all" as const;
const READ: Record<AdminRole, readonly AdminArea[] | typeof ALL> = {
  admin: ALL,
  fest_poc: ["events", "registrations", "payments", "ambassadors", "participants"],
  volunteer: ["events", "registrations", "participants", "checkin"],
  event_poc: ["events", "registrations", "payments"],
};
const WRITE: Record<AdminRole, readonly AdminArea[] | typeof ALL> = {
  admin: ALL,
  fest_poc: [],
  volunteer: ["checkin"],
  event_poc: [],
};
const has = (list: readonly AdminArea[] | typeof ALL, area: AdminArea) => list === ALL || list.includes(area);

/** May this person read (or, with write, change) this area? */
export function can(who: Who, area: AdminArea, write = false): boolean {
  if (who.role === "master") return true;
  return has(write ? WRITE[who.role] : READ[who.role], area);
}

const full = (who: Who) => who.role === "master" || who.role === "admin";

/** The overview, the live status strip and every summary on the list screens. */
export const canSeeStats = (who: Who) => full(who) || who.role === "fest_poc";
/** Summaries on the Events screen: Event POCs get them, for their own events. */
export const canSeeEventStats = (who: Who) => canSeeStats(who) || who.role === "event_poc";
/** Fest-wide numbers on the overview. */
export const canSeeOverview = canSeeStats;
/** Excel and CSV downloads (they hold everyone's phone and email). */
/** Spreadsheet downloads. Event POCs may download their own events' registrations (they need the phone numbers). */
export const canExport = (who: Who, area?: string) => full(who) || who.role === "fest_poc" || (who.role === "event_poc" && area === "registrations");
export const canSeeActivity = (who: Who) => full(who);
/** Inviting, re-roling and removing people, and the site-wide settings. */
export const canManageAdmins = (who: Who) => full(who);

/** Event ids this person is limited to, or null for every event. */
export const eventScope = (who: Pick<AdminIdentity, "role" | "events">): string[] | null => (who.role === "event_poc" ? who.events : null);
export const inScope = (who: Pick<AdminIdentity, "role" | "events">, eventId: string) => {
  const scope = eventScope(who);
  return !scope || scope.includes(eventId);
};

/** Where someone lands, as a panel route. */
export function homeFor(who: Who): string {
  if (canSeeOverview(who)) return "/";
  if (who.role === "volunteer") return "/checkin";
  const first = ADMIN_AREAS.find((a) => can(who, a));
  return first ? `/${first}` : "/login";
}

export const isAdminRole = (r: unknown): r is AdminRole => ADMIN_ROLES.includes(r as AdminRole);
/** A stored role, with old ones read as their replacement. */
export const normalizeRole = (r: unknown): AdminRole | null => (isAdminRole(r) ? r : (LEGACY_ROLES as Record<string, AdminRole>)[String(r)] ?? null);
export const roleLabel = (r: AdminRole | "master") => ROLE_INFO[r].label;
