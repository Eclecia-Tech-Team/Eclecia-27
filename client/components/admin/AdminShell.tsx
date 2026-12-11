"use client";

import Link, { useLinkStatus } from "next/link";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { CalendarDays, ClipboardList, ExternalLink, Handshake, History, IndianRupee, LayoutDashboard, LogOut, Mail, Megaphone, PanelLeftClose, PanelLeftOpen, ScanLine, Settings, ShieldCheck, Trophy, Users, type LucideIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { can, canManageAdmins, canSeeOverview, ROLE_INFO, type AdminArea, type AdminIdentity } from "@/lib/admin/access";
import { adminLogout } from "@/lib/admin/actions/auth";
import type { Pulse } from "@/lib/admin/pulse";
import { CommandPalette } from "./CommandPalette";
import { StatusBar } from "./StatusBar";
import { Toaster } from "./ui";

type Gate = AdminArea | "admins" | "overview";
export type NavItem = { href: string; label: string; gate: Gate; icon: LucideIcon; count?: "payments" | "ambassadors" };

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  { label: "", items: [{ href: "/admin", icon: LayoutDashboard, label: "Overview", gate: "overview" }] },
  {
    label: "The fest",
    items: [
      { href: "/admin/events", icon: CalendarDays, label: "Events", gate: "events" },
      { href: "/admin/notices", icon: Megaphone, label: "Notices", gate: "notices" },
      { href: "/admin/results", icon: Trophy, label: "Results", gate: "results" },
    ],
  },
  {
    label: "People",
    items: [
      { href: "/admin/registrations", icon: ClipboardList, label: "Registrations", gate: "registrations" },
      { href: "/admin/payments", icon: IndianRupee, label: "Payments", gate: "payments", count: "payments" },
      { href: "/admin/participants", icon: Users, label: "Participants", gate: "participants" },
      { href: "/admin/ambassadors", icon: Handshake, label: "Ambassadors", gate: "ambassadors", count: "ambassadors" },
    ],
  },
  {
    label: "On the day",
    items: [
      { href: "/admin/checkin", icon: ScanLine, label: "Check-in", gate: "checkin" },
      { href: "/admin/mail", icon: Mail, label: "Mail", gate: "mail" },
    ],
  },
  {
    label: "House",
    items: [
      { href: "/admin/team", icon: ShieldCheck, label: "Admins", gate: "admins" },
      { href: "/admin/activity", icon: History, label: "Activity", gate: "admins" },
      { href: "/admin/settings", icon: Settings, label: "Settings", gate: "admins" },
    ],
  },
];

export const allowed = (admin: AdminIdentity, gate: Gate) => (gate === "overview" ? canSeeOverview(admin) : gate === "admins" ? canManageAdmins(admin) : can(admin, gate));

// Whether the sidebar is folded down to icons. Kept in the browser, per device.
const SIDE_KEY = "ecl-side-collapsed";
const sideSubs = new Set<() => void>();
const sideSubscribe = (cb: () => void) => {
  sideSubs.add(cb);
  return () => void sideSubs.delete(cb);
};
const sideRead = () => {
  try {
    return localStorage.getItem(SIDE_KEY) === "1";
  } catch {
    return false;
  }
};
function setSide(collapsed: boolean) {
  try {
    localStorage.setItem(SIDE_KEY, collapsed ? "1" : "0");
  } catch {}
  sideSubs.forEach((cb) => cb());
}

type InstallEvent = Event & { prompt: () => Promise<void> };

export function AdminShell({ admin, counts, pulse, children }: { admin: AdminIdentity; counts: { payments: number; ambassadors: number }; pulse: Pulse | null; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const collapsed = useSyncExternalStore(sideSubscribe, sideRead, () => false);

  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((n) => allowed(admin, n.gate)) })).filter((g) => g.items.length);
  const active = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));
  const roleLabel = admin.role === "master" ? "Master key" : ROLE_INFO[admin.role].label;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    const onInstall = (e: Event) => {
      e.preventDefault();
      setInstall(e as InstallEvent);
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener("beforeinstallprompt", onInstall);
    // Makes the panel installable; the worker itself caches nothing.
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/admin/sw.js", { scope: "/admin/" }).catch(() => {});
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeinstallprompt", onInstall);
    };
  }, []);

  const nav = (
    <nav className="adm-nav" aria-label="Control room">
      {groups.map((g, i) => (
        <div key={g.label || i} className={i ? "mt-6" : ""}>
          {g.label && <div className="adm-label px-5 pb-2 !text-parchment/30">{g.label}</div>}
          {g.items.map((n) => (
            <Link key={n.href} href={n.href} title={n.label} aria-current={active(n.href) ? "page" : undefined} onClick={() => setMenuOpen(false)}>
              <span>
                <n.icon aria-hidden className="adm-nav-icon" strokeWidth={1.6} />
                <span className="adm-fold">{n.label}</span>
                <Loading />
              </span>
              {n.count && counts[n.count] > 0 && (
                <span className="adm-nav-count" title={`${counts[n.count]} waiting`}>
                  {counts[n.count]}
                </span>
              )}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );

  const searchButton = (
    <button
      type="button"
      onClick={() => setPaletteOpen(true)}
      title="Search (⌘K)"
      className="adm-side-search flex h-9 w-full items-center gap-2.5 rounded-[10px] border border-[var(--a-line-2)] bg-black/30 px-3 text-[13px] text-parchment/45 transition-colors hover:border-[rgba(236,228,210,0.3)] hover:text-parchment/75"
    >
      <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={1.4}>
        <circle cx="7" cy="7" r="4.5" />
        <path d="M10.5 10.5L14 14" strokeLinecap="round" />
      </svg>
      <span className="adm-fold">Search</span>
      <span className="adm-kbd adm-fold ml-auto">⌘K</span>
    </button>
  );

  const account = (
    <div className="adm-account border-t border-[var(--a-line)] px-5 py-4">
      <div className="adm-fold truncate text-[13px] text-parchment/85" title={admin.email}>
        {admin.email}
      </div>
      <div className="adm-label adm-fold mt-1 !text-[rgba(217,164,65,0.75)]">{roleLabel}</div>
      <div className="adm-account-links mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]">
        <a href="/" target="_blank" rel="noreferrer" className="adm-link" title="View site">
          <ExternalLink aria-hidden className="adm-nav-icon" strokeWidth={1.6} />
          <span className="adm-fold">View site</span>
        </a>
        {install && (
          <button type="button" className="adm-link adm-fold" onClick={() => void install.prompt().then(() => setInstall(null))}>
            Install app
          </button>
        )}
        <form
          action={async () => {
            await adminLogout();
            router.replace("/admin/login");
            router.refresh();
          }}
        >
          <button type="submit" className="adm-link" title="Sign out">
            <LogOut aria-hidden className="adm-nav-icon" strokeWidth={1.6} />
            <span className="adm-fold">Sign out</span>
          </button>
        </form>
      </div>
    </div>
  );

  const brand = (
    <Link href="/admin" className="block" title="Eclecia ’27 control room">
      <div className="adm-brand-mini font-taiganja text-[20px] text-gold">E</div>
      <div className="adm-fold font-taiganja text-[17px] tracking-[0.16em] text-gold">
        ECLECIA<span className="ml-1.5 font-display text-[20px] font-semibold italic tracking-normal">’27</span>
      </div>
      <div className="adm-label adm-fold mt-1">Control room</div>
    </Link>
  );

  return (
    <div className="adm-shell" data-collapsed={collapsed ? "" : undefined}>
      <aside className="adm-side sticky top-0 hidden h-dvh flex-col lg:flex" data-collapsed={collapsed ? "" : undefined}>
        <div className="adm-side-top flex items-start justify-between gap-2 px-5 pb-5 pt-6">
          {brand}
          <button type="button" className="adm-side-toggle" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed} onClick={() => setSide(!collapsed)}>
            {collapsed ? <PanelLeftOpen aria-hidden strokeWidth={1.6} /> : <PanelLeftClose aria-hidden strokeWidth={1.6} />}
          </button>
        </div>
        <div className="px-4 pb-5">{searchButton}</div>
        <div className="min-h-0 flex-1 overflow-y-auto pb-4">{nav}</div>
        {account}
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[var(--a-line)] bg-[#07080a]/95 px-4 py-3 backdrop-blur lg:hidden">
        {brand}
        <div className="flex items-center gap-2">
          <button type="button" className="adm-btn" data-size="icon" aria-label="Search" onClick={() => setPaletteOpen(true)}>
            <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={1.4}>
              <circle cx="7" cy="7" r="4.5" />
              <path d="M10.5 10.5L14 14" strokeLinecap="round" />
            </svg>
          </button>
          <button type="button" className="adm-btn" data-size="sm" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
            {menuOpen ? "Close" : "Menu"}
          </button>
        </div>
      </header>
      {menuOpen && (
        <div className="fixed inset-x-0 bottom-0 top-[61px] z-20 overflow-y-auto bg-[#07080a] lg:hidden">
          <div className="py-4">{nav}</div>
          {account}
        </div>
      )}

      <div className="min-w-0">
        <StatusBar initial={pulse} />
        <main className="min-w-0 px-4 pb-16 pt-5 sm:px-6 lg:px-8 lg:pt-6">
          <div className="mx-auto max-w-[1640px]">{children}</div>
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} admin={admin} />
      <Toaster />
    </div>
  );
}

/** A small moving mark beside a nav link while its screen is on the way. */
function Loading() {
  const { pending } = useLinkStatus();
  return pending ? <i className="adm-nav-wait" aria-label="Loading" /> : null;
}
