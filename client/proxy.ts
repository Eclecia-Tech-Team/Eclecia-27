import { NextResponse, type NextRequest } from "next/server";
import { adminSlug } from "@/lib/admin/path";

/**
 * Hidden address for the control room.
 *
 * With ADMIN_PATH set, /<slug> serves what lives under app/admin and
 * /api/<slug> serves app/api/admin; the real /admin and /api/admin answer 404
 * as if nothing were there. With it unset this does nothing and the panel is
 * at /admin.
 *
 * This hides the panel, it does not guard it: sign-in is still the lock.
 */

const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

export function proxy(request: NextRequest) {
  const slug = adminSlug();
  if (!slug) return NextResponse.next();

  const { pathname } = request.nextUrl;

  if (under(pathname, "/admin") || under(pathname, "/api/admin")) {
    return pathname.startsWith("/api/")
      ? new NextResponse(null, { status: 404 })
      : NextResponse.rewrite(new URL("/not-here", request.url), { status: 404 });
  }

  const to = under(pathname, `/${slug}`)
    ? `/admin${pathname.slice(slug.length + 1)}`
    : under(pathname, `/api/${slug}`)
      ? `/api/admin${pathname.slice(slug.length + 5)}`
      : null;
  if (!to) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = to;
  return NextResponse.rewrite(url);
}

export const config = { matcher: ["/((?!_next/).*)"] };
