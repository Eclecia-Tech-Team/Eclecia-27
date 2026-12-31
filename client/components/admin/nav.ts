import { CalendarDays, ClipboardList, Drama, Handshake, History, IndianRupee, LayoutDashboard, Mail, Megaphone, ScanLine, Settings, ShieldCheck, Trophy, Users, type LucideIcon } from "lucide-react";
import { can, canManageAdmins, canSeeActivity, canSeeOverview, type AdminArea, type AdminIdentity } from "@/lib/admin/access";

export type Gate = AdminArea | "admins" | "activity" | "overview";
/** `href` is a panel route ("" is the overview); prefix it with useAdminHref() to link to it. */
export type NavItem = { href: string; label: string; gate: Gate; icon: LucideIcon; count?: "payments" | "ambassadors" };

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  { label: "", items: [{ href: "", icon: LayoutDashboard, label: "Overview", gate: "overview" }] },
  {
    label: "The fest",
    items: [
      { href: "/events", icon: CalendarDays, label: "Events", gate: "events" },
      { href: "/notices", icon: Megaphone, label: "Notices", gate: "notices" },
      { href: "/results", icon: Trophy, label: "Results", gate: "results" },
      { href: "/crew", icon: Drama, label: "Team page", gate: "crew" },
    ],
  },
  {
    label: "People",
    items: [
      { href: "/registrations", icon: ClipboardList, label: "Registrations", gate: "registrations" },
      { href: "/payments", icon: IndianRupee, label: "Payments", gate: "payments", count: "payments" },
      { href: "/participants", icon: Users, label: "Participants", gate: "participants" },
      { href: "/ambassadors", icon: Handshake, label: "Ambassadors", gate: "ambassadors", count: "ambassadors" },
    ],
  },
  {
    label: "On the day",
    items: [
      { href: "/checkin", icon: ScanLine, label: "Check-in", gate: "checkin" },
      { href: "/mail", icon: Mail, label: "Mail", gate: "mail" },
    ],
  },
  {
    label: "House",
    items: [
      { href: "/team", icon: ShieldCheck, label: "Admins", gate: "admins" },
      { href: "/activity", icon: History, label: "Activity", gate: "activity" },
      { href: "/settings", icon: Settings, label: "Settings", gate: "admins" },
    ],
  },
];

export const allowed = (admin: Pick<AdminIdentity, "role">, gate: Gate) =>
  gate === "overview" ? canSeeOverview(admin) : gate === "admins" ? canManageAdmins(admin) : gate === "activity" ? canSeeActivity(admin) : can(admin, gate);

/** The nav group a panel route belongs to ("" for the overview), from the part of the path after the base. */
export function groupOf(route: string): string {
  if (!route || route === "/") return "Control room";
  const seg = `/${route.split("/").filter(Boolean)[0] ?? ""}`;
  return NAV_GROUPS.find((g) => g.items.some((n) => n.href === seg))?.label || "Control room";
}

/** The screen's name in the nav for a panel route ("Registrations"), or "" when it isn't one. */
export function labelOf(route: string): string {
  if (!route || route === "/") return "Overview";
  const seg = `/${route.split("/").filter(Boolean)[0] ?? ""}`;
  return NAV_GROUPS.flatMap((g) => g.items).find((n) => n.href === seg)?.label ?? "";
}
