import crypto from "crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import connect from "@/lib/mongoose";
import AdminUser from "@/lib/models/AdminUser";
import { can, canManageAdmins, normalizeRole, type AdminArea, type AdminIdentity } from "@/lib/admin/access";

const COOKIE = "ecl_admin";
const MAX_AGE_SEC = 12 * 60 * 60;

function secret(): string {
  const s = process.env.ADMIN_SESSION_SECRET || process.env.AUTH_SECRET;
  if (!s) throw new Error('Missing environment variable: "ADMIN_SESSION_SECRET" or "AUTH_SECRET"');
  return s;
}

const sign = (data: string) => crypto.createHmac("sha256", secret()).update(data).digest("base64url");

/** Constant-time string compare (hashing first so lengths never leak). */
export function safeEqual(a: string, b: string) {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

/** Master-key sessions are tied to the key itself: rotating ADMIN_MASTER_KEY ends them. */
const masterVersion = () => crypto.createHash("sha256").update(`v:${process.env.ADMIN_MASTER_KEY ?? ""}`).digest("hex").slice(0, 16);

/**
 * Sets the panel cookie. id is an AdminUser id (with its sessionVersion), or
 * "master" for the master key.
 */
export async function startAdminSession(id: string, version: number | string = 0) {
  const v = id === "master" ? masterVersion() : version;
  await writeToken({ id, v, exp: Math.floor(Date.now() / 1000) + MAX_AGE_SEC });
}

type Token = { id: string; v: unknown; exp: number; /** Locked: signed in, but nothing opens until the password (or master key) is given again. */ l?: 1 };

async function writeToken(t: Token) {
  const body = Buffer.from(JSON.stringify(t)).toString("base64url");
  (await cookies()).set(COOKIE, `${body}.${sign(body)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: Math.max(1, t.exp - Math.floor(Date.now() / 1000)),
  });
}

/**
 * Locks or unlocks this browser's session. The flag is inside the signed
 * cookie, so it can't be cleared from the browser; the session keeps its
 * original expiry either way.
 */
export async function setAdminLock(locked: boolean) {
  const t = readToken((await cookies()).get(COOKIE)?.value);
  if (!t) return;
  await writeToken({ id: t.id, v: t.v, exp: t.exp, ...(locked ? { l: 1 as const } : {}) });
}

export async function endAdminSession() {
  (await cookies()).delete(COOKIE);
}

function readToken(token: string | undefined): Token | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig || !safeEqual(sig, sign(body))) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { id?: unknown; v?: unknown; exp?: unknown; l?: unknown };
    if (typeof data.id !== "string" || typeof data.exp !== "number") return null;
    if (data.exp <= Math.floor(Date.now() / 1000)) return null;
    return { id: data.id, v: data.v, exp: data.exp, ...(data.l === 1 ? { l: 1 as const } : {}) };
  } catch {
    return null;
  }
}

/**
 * The signed-in admin, re-read from the database on every request so a role
 * change or removal takes effect at once instead of when the cookie expires.
 */
export const getAdmin = cache(async (): Promise<AdminIdentity | null> => {
  const token = readToken((await cookies()).get(COOKIE)?.value);
  if (!token || token.l) return null;
  return resolve(token);
});

/** Whose panel is locked in this browser, or null when it isn't locked. */
export const getLockedAdmin = cache(async (): Promise<AdminIdentity | null> => {
  const token = readToken((await cookies()).get(COOKIE)?.value);
  if (!token?.l) return null;
  return resolve(token);
});

async function resolve(token: Token): Promise<AdminIdentity | null> {
  const { id } = token;
  if (id === "master") {
    if (!process.env.ADMIN_MASTER_KEY || token.v !== masterVersion()) return null;
    return { id: "master", email: "master key", role: "master", events: [] };
  }
  if (!/^[a-f\d]{24}$/i.test(id)) return null;
  await connect();
  const user = await AdminUser.findById(id)
    .select("email role events sessionVersion")
    .lean<{ email: string; role: string; events?: string[]; sessionVersion?: number }>();
  if (!user || (user.sessionVersion ?? 0) !== token.v) return null;
  const role = normalizeRole(user.role);
  if (!role) return null;
  return { id, email: user.email, role, events: role === "event_poc" ? (user.events ?? []) : [] };
}

export type Guarded = { ok: true; admin: AdminIdentity } | { ok: false; error: string };

/** For server actions: the admin if allowed, else an error to hand back. */
export async function guard(area: AdminArea | "admins", write = false): Promise<Guarded> {
  const admin = await getAdmin();
  if (!admin) return { ok: false, error: "Your session ended. Sign in again." };
  const allowed = area === "admins" ? canManageAdmins(admin) : can(admin, area, write);
  return allowed ? { ok: true, admin } : { ok: false, error: "Your role can't do that." };
}

/** Like guard, but passes if the admin may act in any one of the areas (e.g. marking a payment: registrations or payments). */
export async function guardAny(areas: AdminArea[], write = false): Promise<Guarded> {
  const admin = await getAdmin();
  if (!admin) return { ok: false, error: "Your session ended. Sign in again." };
  return areas.some((a) => can(admin, a, write)) ? { ok: true, admin } : { ok: false, error: "Your role can't do that." };
}
