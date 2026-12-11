import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_INTERNAL, adminBase } from "@/lib/admin/path";

/**
 * Hides the control room. Its routes live under app/admin, but:
 *  - `/admin…` from outside is a plain 404, as if it never existed;
 *  - `/<ADMIN_PATH>…` is rewritten onto them, so the address bar keeps the
 *    secret path and every link, server action and RSC fetch goes through here.
 * The panel still checks its own session on every page and action; this only
 * keeps it out of sight.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === ADMIN_INTERNAL || pathname.startsWith(`${ADMIN_INTERNAL}/`)) {
    return notFound(request);
  }

  const base = adminBase();
  if (!base || !(pathname === base || pathname.startsWith(`${base}/`))) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = ADMIN_INTERNAL + pathname.slice(base.length);
  const res = NextResponse.rewrite(url);
  // Tells the site's loader (an inline head script) to stay out of the panel,
  // without the public script ever knowing the path. Scoped to the panel.
  res.cookies.set("ecl_ls", "1", { path: base, sameSite: "strict", secure: process.env.NODE_ENV === "production" });
  return res;
}

/** The site's own not-found page, with a 404 status. */
function notFound(request: NextRequest) {
  return NextResponse.rewrite(new URL("/__not-found", request.url));
}

export const config = {
  // Everything except build output and static files.
  matcher: ["/((?!_next/static|_next/image|assets/|icons/|fonts/|favicon.ico|.*\\.(?:png|jpg|jpeg|webp|avif|svg|gif|ico|woff2?)$).*)"],
};
