/**
 * Where the panel is served.
 *
 * ADMIN_PATH unset: the panel is at /admin. ADMIN_PATH=some-slug: the panel is
 * at /some-slug, its exports at /api/some-slug, and /admin answers 404
 * (proxy.ts does the rewriting). The files stay under app/admin either way, so
 * every link, redirect and fetch goes through ap() to get the public address.
 *
 * Safe to import from client components: the server reads the env var, the
 * browser reads the first segment of the address it is already on, so the
 * secret never has to be shipped in a bundle.
 */

const RESERVED = new Set(["admin", "api", "_next", "events", "profile", "login", "register"]);

/** The configured slug, or null when the panel should stay at /admin. */
export function adminSlug(): string | null {
  const raw = process.env.ADMIN_PATH?.trim().replace(/^\/+|\/+$/g, "");
  if (!raw || !/^[A-Za-z0-9][A-Za-z0-9_-]{3,63}$/.test(raw) || RESERVED.has(raw.toLowerCase())) return null;
  return raw;
}

export function adminBase(): string {
  if (typeof window !== "undefined") return `/${window.location.pathname.split("/")[1] || "admin"}`;
  return `/${adminSlug() ?? "admin"}`;
}

/** Turns an internal "/admin/…" or "/api/admin/…" path into the public one. */
export function ap(path: string): string {
  const base = adminBase();
  if (base === "/admin") return path;
  if (path.startsWith("/api/admin")) return `/api${base}${path.slice("/api/admin".length)}`;
  if (path.startsWith("/admin")) return `${base}${path.slice("/admin".length)}`;
  return path;
}
