"use client";

import Link, { useLinkStatus } from "next/link";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Download, ExternalLink, LayoutGrid, LogOut, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { ROLE_INFO, type AdminIdentity } from "@/lib/admin/access";
import { adminLogout } from "@/lib/admin/actions/auth";
import type { Pulse } from "@/lib/admin/pulse";
import { CommandPalette } from "./CommandPalette";
import { StatusBar } from "./StatusBar";
import { Toaster, useScrollLock } from "./ui";
import { useAdminHref, useAdminRoute } from "./base";
import { NAV_GROUPS, allowed } from "./nav";
import { ASSETS } from "@/constants/assets";

export { NAV_GROUPS, allowed, type NavItem } from "./nav";

type InstallEvent = Event & { prompt: () => Promise<void> };

/** On a phone the dock keeps this many screens; the rest are under More. Earlier in the list wins. */
const PHONE_SLOTS = 4;
const PHONE_PICKS = ["", "/checkin", "/registrations", "/events", "/participants", "/payments", "/mail", "/results"];

const SearchGlyph = () => (
  <svg aria-hidden viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.4}>
    <circle cx="7" cy="7" r="4.5" />
    <path d="M10.5 10.5L14 14" strokeLinecap="round" />
  </svg>
);

/**
 * The control room's frame: the status strip across the top, the screen, and a
 * dock floating at the bottom with every screen this person may open. On a
 * phone the dock becomes a tab bar with a More sheet for the rest.
 */
export function AdminShell({ admin, counts, pulse, stats, children }: { admin: AdminIdentity; counts: { payments: number; ambassadors: number }; pulse: Pulse | null; /** False for roles that see no statistics: every summary band is left out. */ stats: boolean; children: ReactNode }) {
  const pathname = usePathname();
  const route = useAdminRoute(pathname);
  const ah = useAdminHref();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const [meOpen, setMeOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [install, setInstall] = useState<InstallEvent | null>(null);
  useScrollLock(moreOpen || paletteOpen);
  const meRef = useRef<HTMLDivElement>(null);

  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((n) => allowed(admin, n.gate)) })).filter((g) => g.items.length);
  const all = groups.flatMap((g) => g.items);
  const phone = new Set([...PHONE_PICKS.filter((h) => all.some((n) => n.href === h)), ...all.map((n) => n.href)].slice(0, PHONE_SLOTS));
  const overflow = all.length > PHONE_SLOTS;
  const active = (href: string) => (href === "" ? route === "" || route === "/" : route === href || route.startsWith(`${href}/`));
  const roleLabel = ROLE_INFO[admin.role].label;
  const who = admin.role === "master" ? "Super Admin" : admin.email;
  const initial = admin.role === "master" ? "★" : admin.email.charAt(0).toUpperCase();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
      if (e.key === "Escape") {
        setMeOpen(false);
        setMoreOpen(false);
      }
    };
    const onInstall = (e: Event) => {
      e.preventDefault();
      setInstall(e as InstallEvent);
    };
    const onDown = (e: PointerEvent) => {
      if (meRef.current && !meRef.current.contains(e.target as Node)) setMeOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("beforeinstallprompt", onInstall);
    // Makes the panel installable; the worker itself caches nothing.
    if ("serviceWorker" in navigator) navigator.serviceWorker.register(ah("/sw.js"), { scope: `${ah()}/` }).catch(() => {});
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("beforeinstallprompt", onInstall);
    };
  }, [ah]);

  const signOut = (
    <form
      action={async () => {
        await adminLogout();
        router.replace(ah("/login"));
        router.refresh();
      }}
    >
      <button type="submit" className="adm-dock-menu-row">
        <LogOut aria-hidden strokeWidth={1.5} />
        Sign out
      </button>
    </form>
  );
  const accountRows = (
    <>
      <div className="adm-dock-menu-who">
        <span className="adm-dock-avatar" aria-hidden>
          {initial}
        </span>
        <span className="min-w-0">
          <span className="adm-dock-menu-mail">{who}</span>
          <span className="adm-dock-menu-role">{admin.role === "master" ? "Master key" : roleLabel}</span>
        </span>
      </div>
      <a href="/" target="_blank" rel="noreferrer" className="adm-dock-menu-row">
        <ExternalLink aria-hidden strokeWidth={1.5} />
        View the site
      </a>
      {install && (
        <button type="button" className="adm-dock-menu-row" onClick={() => void install.prompt().then(() => setInstall(null))}>
          <Download aria-hidden strokeWidth={1.5} />
          Install as an app
        </button>
      )}
      {signOut}
    </>
  );

  const brand = (
    <Link href={ah()} className="adm-sbar-brand" title="Eclecia ’27 control room">
      {/* eslint-disable-next-line @next/next/no-img-element -- remote emblem, small and cached */}
      <img src={ASSETS.cloudinary.ecleciaLogo} alt="" width={34} height={34} className="adm-sbar-emblem" />
      <span className="adm-sbar-brand-text">
        <span className="adm-brand-word">
          ECLECIA<em>’27</em>
        </span>
        <span className="adm-sbar-brand-sub">Control room</span>
      </span>
    </Link>
  );

  return (
    <div className="adm-shell">
      <StatusBar initial={pulse} lead={brand} />
      <main className="adm-main" data-nostats={stats ? undefined : ""}>
        <div>{children}</div>
      </main>

      <nav className="adm-dock" aria-label="Control room">
        <div className="adm-dock-bar">
          <button type="button" className="adm-dock-item adm-dock-search" onClick={() => setPaletteOpen(true)} aria-label="Search">
            <SearchGlyph />
            <span className="adm-dock-tip">
              Search <kbd>Ctrl K</kbd>
            </span>
          </button>
          {groups.map((g, gi) => (
            <Fragment key={g.label || gi}>
              <i className="adm-dock-sep" aria-hidden />
              {g.items.map((n) => {
                const on = active(n.href);
                const waiting = n.count ? counts[n.count] : 0;
                return (
                  <Link
                    key={n.href}
                    href={ah(n.href)}
                    className="adm-dock-item"
                    aria-current={on ? "page" : undefined}
                    aria-label={n.label}
                    data-phone={phone.has(n.href) ? "" : undefined}
                    onClick={() => setMoreOpen(false)}
                  >
                    <n.icon aria-hidden strokeWidth={1.5} />
                    <span className="adm-dock-name">{n.label}</span>
                    <span className="adm-dock-tip">{n.label}</span>
                    {waiting > 0 && (
                      <span className="adm-dock-count" title={`${waiting} waiting`}>
                        {waiting > 99 ? "99+" : waiting}
                      </span>
                    )}
                    <Loading />
                  </Link>
                );
              })}
            </Fragment>
          ))}
          <i className="adm-dock-sep" aria-hidden />
          {overflow && (
            <button type="button" className="adm-dock-item adm-dock-more" aria-expanded={moreOpen} onClick={() => setMoreOpen((o) => !o)}>
              <span className="adm-dock-more-icon" aria-hidden>
                <LayoutGrid strokeWidth={1.5} />
                <X strokeWidth={1.5} />
              </span>
              <span className="adm-dock-name">{moreOpen ? "Close" : "More"}</span>
            </button>
          )}
          <div ref={meRef} className="adm-dock-me">
            <button type="button" className="adm-dock-item" aria-expanded={meOpen} aria-label={`${who}, ${roleLabel}`} onClick={() => setMeOpen((o) => !o)}>
              <span className="adm-dock-avatar">{initial}</span>
              <span className="adm-dock-tip">{roleLabel}</span>
            </button>
            {meOpen && <div className="adm-dock-menu">{accountRows}</div>}
          </div>
        </div>
      </nav>

      {/* Always mounted, so it can slide away as smoothly as it slides in; inert while closed. */}
      {overflow && (
        <>
          <button type="button" className="adm-more-scrim" data-open={moreOpen ? "" : undefined} aria-label="Close" tabIndex={-1} onClick={() => setMoreOpen(false)} />
          <div className="adm-more" data-open={moreOpen ? "" : undefined} role="dialog" aria-label="Every screen" aria-hidden={!moreOpen} inert={!moreOpen}>
            <button
              type="button"
              className="adm-more-search"
              onClick={() => {
                setMoreOpen(false);
                setPaletteOpen(true);
              }}
            >
              <SearchGlyph />
              Search people, teams, events…
            </button>
            {groups.map((g, gi) => (
              <div key={g.label || gi} className="adm-more-group">
                {g.label && <span className="adm-label">{g.label}</span>}
                <div className="adm-more-grid">
                  {g.items.map((n) => (
                    <Link key={n.href} href={ah(n.href)} aria-current={active(n.href) ? "page" : undefined} onClick={() => setMoreOpen(false)}>
                      <n.icon aria-hidden strokeWidth={1.5} />
                      {n.label}
                      {n.count && counts[n.count] > 0 && <span className="adm-dock-count">{counts[n.count]}</span>}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
            <div className="adm-more-account">{accountRows}</div>
          </div>
        </>
      )}

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} admin={admin} />
      <Toaster />
    </div>
  );
}

/** A small moving line under a dock item while its screen is on the way. */
function Loading() {
  const { pending } = useLinkStatus();
  return pending ? <i className="adm-dock-wait" aria-label="Loading" /> : null;
}
