/**
 * Where the control room lives. The panel's files sit under app/admin, but it is
 * only ever served at `/<ADMIN_PATH>` (proxy.ts rewrites it there); `/admin`
 * itself answers 404. ADMIN_PATH is server-only, so the path never ships in a
 * public bundle: client components get it from <AdminBaseProvider>.
 *
 * Unset or unusable ADMIN_PATH turns the panel off.
 */

/** The internal folder the panel's routes live in. Never linked to. */
export const ADMIN_INTERNAL = "/admin";

// The site's own top-level routes, so the panel can't shadow one of them.
const RESERVED = new Set(["admin", "api", "_next", "assets", "icons", "fonts", "public", "static", "events", "results", "schedule", "sponsors", "our-tale", "profile", "team", "cam", "login", "register", "sitemap.xml", "robots.txt", "manifest.webmanifest"]);

/** `/<slug>` from ADMIN_PATH, or null when it's unset or unusable. */
export function adminBase(): string | null {
  const raw = (process.env.ADMIN_PATH ?? "").trim().replace(/^\/+|\/+$/g, "");
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{7,63}$/.test(raw) || RESERVED.has(raw.toLowerCase())) return null;
  return `/${raw}`;
}

/** Public URL path for a panel route, e.g. adminPath("/events") → "/<slug>/events". */
export function adminPath(route = ""): string {
  const base = adminBase();
  // With the panel off there is nowhere to send anyone; the site's 404 is honest.
  if (!base) return "/404";
  return route === "/" || route === "" ? base : `${base}${route.startsWith("/") ? route : `/${route}`}`;
}
