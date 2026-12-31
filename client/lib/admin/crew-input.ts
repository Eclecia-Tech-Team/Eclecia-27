import { z } from "zod";
import { CREW_TIERS } from "@/lib/models/CrewMember";

/** An uploaded photo's address, and the id inside it. */
export const UPLOADED_PHOTO = /^\/api\/team-photo\/([a-f\d]{24})$/i;

const optional = (max: number, label: string) => z.string().trim().max(max, `${label}: ${max} characters max`);

/** A profile link on one site. Takes a full link, one without https://, or (with `handle`) just the @name. */
const profile = (site: string, label: string, handle?: (name: string) => string) =>
  z
    .string()
    .trim()
    .max(300, `${label}: link too long`)
    .transform((raw, ctx) => {
      if (!raw) return "";
      if (handle && /^@?[\w.]{1,40}$/.test(raw) && !raw.toLowerCase().includes(`${site}`)) return handle(raw.replace(/^@/, ""));
      try {
        const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
        if (url.hostname === site || url.hostname.endsWith(`.${site}`)) {
          url.protocol = "https:";
          return url.toString();
        }
      } catch {}
      ctx.addIssue({ code: "custom", message: `${label}: paste the ${site} link` });
      return z.NEVER;
    });

export const teamInput = z.object({
  name: z.string().trim().min(1, "Give the team a name").max(40, "Team name: 40 characters max"),
  about: optional(160, "What they do"),
});
export type TeamInput = z.input<typeof teamInput>;

export const personInput = z.object({
  team: z.string().regex(/^[a-f\d]{24}$/i, "Pick a team"),
  tier: z.enum(CREW_TIERS),
  name: z.string().trim().min(1, "Name is missing").max(60, "Name: 60 characters max"),
  role: optional(60, "Role"),
  study: optional(60, "Department and year"),
  line: optional(140, "Quote"),
  photo: z
    .string()
    .trim()
    .max(500, "Photo: link too long")
    .refine((v) => !v || UPLOADED_PHOTO.test(v) || (/^https:\/\//.test(v) && URL.canParse(v)), "Photo: the link must start with https://"),
  instagram: profile("instagram.com", "Instagram", (name) => `https://www.instagram.com/${name}`),
  linkedin: profile("linkedin.com", "LinkedIn"),
  email: z.union([z.literal(""), z.email("That email doesn't look right").max(200)]),
});
export type PersonInput = z.input<typeof personInput>;
