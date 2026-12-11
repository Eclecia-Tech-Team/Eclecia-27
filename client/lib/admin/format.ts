/** Formatters shared by server pages and client components (no "use client": callable from both). */
/* ---------- Formatting ---------- */

const IST = "Asia/Kolkata";
export const fmtDate = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: IST }).format(new Date(iso)) : "";
export const fmtDay = (iso: string | null) => (iso ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: IST }).format(new Date(iso)) : "");
export const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
export const num = (n: number) => n.toLocaleString("en-IN");
export const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "–");

/** "3 min ago", "2 h ago", "4 d ago". */
export function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return fmtDay(iso);
}
