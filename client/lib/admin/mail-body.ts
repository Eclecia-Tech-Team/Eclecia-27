/** Everything the mail desk can fill in per recipient. */
export interface MailVars {
  name: string;
  firstName?: string;
  event?: string;
  team?: string;
  teamCode?: string;
  college?: string;
  regId?: string;
  code?: string;
  referrals?: string;
}

/** Placeholders the composer offers, and which audiences can fill them. */
export const MAIL_PLACEHOLDERS = [
  { key: "{{name}}", desc: "Their full name (or username)", needs: "any" },
  { key: "{{firstName}}", desc: "First name only", needs: "any" },
  { key: "{{college}}", desc: "Their college, when on file", needs: "any" },
  { key: "{{event}}", desc: "Event name", needs: "event" },
  { key: "{{regId}}", desc: "Their registration ID (REG-…)", needs: "event" },
  { key: "{{team}}", desc: "Team name (team events)", needs: "event" },
  { key: "{{teamCode}}", desc: "Team join code (team events)", needs: "event" },
  { key: "{{code}}", desc: "Their ambassador referral code", needs: "ambassador" },
  { key: "{{referrals}}", desc: "How many people used their code", needs: "ambassador" },
] as const;

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const KEYS = ["name", "firstName", "event", "team", "teamCode", "college", "regId", "code", "referrals"] as const;

/** Fill placeholders. Function replacers, so "$&" or "$'" in a name stay literal. */
export const fillVars = (text: string, v: MailVars) =>
  text.replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (whole, raw: string) => {
    const key = KEYS.find((k) => k.toLowerCase() === raw.toLowerCase());
    if (!key) return whole;
    if (key === "firstName") return v.firstName ?? v.name.split(/\s+/)[0] ?? "";
    return v[key] ?? "";
  });

/** Placeholders in a message that this audience cannot fill, so the composer can warn before sending. */
export function unfilled(text: string, has: { event: boolean; ambassador: boolean }): string[] {
  const used = new Set(Array.from(text.matchAll(/\{\{\s*([a-zA-Z]+)\s*\}\}/g), (m) => m[1].toLowerCase()));
  return MAIL_PLACEHOLDERS.filter((p) => used.has(p.key.slice(2, -2).toLowerCase()) && ((p.needs === "event" && !has.event) || (p.needs === "ambassador" && !has.ambassador))).map((p) => p.key);
}

const GOLD = "#d9a441";
const inline = (escaped: string) =>
  escaped
    // [label](https://…) first, so the bare-link pass below leaves it alone.
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label: string, url: string) => `<a href="${url}" style="color:${GOLD};">${label}</a>`)
    .replace(/(^|[\s(])(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, (_, pre: string, url: string) => `${pre}<a href="${url}" style="color:${GOLD};">${url}</a>`)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");

/**
 * The composer's light markup to email HTML. Blank line: new paragraph.
 * "# " heading, "- " bullets, "1. " numbered, "> " quote, "---" rule,
 * **bold**, *italic*, [label](link), and a line that is only
 * [[Button label | https://link]] becomes a button. Everything is escaped first.
 */
export function textToEmailHtml(text: string): string {
  return text
    .trim()
    .split(/\n\s*\n/)
    .map((block) => {
      const lines = block.split("\n").map((l) => l.trimEnd());
      const first = lines[0].trim();
      if (lines.length === 1 && /^-{3,}$/.test(first)) return `<hr style="border:0;border-top:1px solid rgba(217,164,65,0.35);margin:8px 0 22px;">`;
      const button = lines.length === 1 && first.match(/^\[\[\s*(.+?)\s*\|\s*(https?:\/\/\S+?)\s*\]\]$/);
      if (button) {
        return `<p style="margin:6px 0 22px;"><a href="${escapeHtml(button[2])}" style="display:inline-block;padding:12px 26px;background:${GOLD};color:#0b0d0f;font-weight:600;text-decoration:none;letter-spacing:0.04em;">${escapeHtml(button[1])}</a></p>`;
      }
      if (lines.length === 1 && /^#{1,3}\s+/.test(first)) {
        return `<h2 style="margin:8px 0 12px;font-size:20px;line-height:1.3;color:${GOLD};font-weight:600;">${inline(escapeHtml(first.replace(/^#{1,3}\s+/, "")))}</h2>`;
      }
      if (lines.every((l) => /^\s*[-•]\s+/.test(l))) {
        return `<ul style="margin:0 0 16px;padding-left:22px;">${lines.map((l) => `<li style="margin:0 0 6px;">${inline(escapeHtml(l.replace(/^\s*[-•]\s+/, "")))}</li>`).join("")}</ul>`;
      }
      if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) {
        return `<ol style="margin:0 0 16px;padding-left:22px;">${lines.map((l) => `<li style="margin:0 0 6px;">${inline(escapeHtml(l.replace(/^\s*\d+[.)]\s+/, "")))}</li>`).join("")}</ol>`;
      }
      if (lines.every((l) => /^\s*>\s?/.test(l))) {
        return `<blockquote style="margin:0 0 16px;padding:2px 0 2px 16px;border-left:2px solid ${GOLD};opacity:0.9;">${lines.map((l) => inline(escapeHtml(l.replace(/^\s*>\s?/, "")))).join("<br>")}</blockquote>`;
      }
      return `<p style="margin:0 0 16px;">${lines.map((l) => inline(escapeHtml(l))).join("<br>")}</p>`;
    })
    .join("");
}
