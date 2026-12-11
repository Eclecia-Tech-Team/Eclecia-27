/**
 * Site-wide switches an admin can flip without a deploy (Admin → Settings).
 * Stored in Mongo, read through a short per-instance cache: a change shows up
 * everywhere within SETTINGS_TTL_MS, and at once on the instance that made it.
 */
export interface SiteSettings {
  /** Master switch for event registration. Off: every event reads "Opening soon" and the APIs refuse. */
  registrationsOpen: boolean;
  /** Whether new people can join the ambassador programme at /cam. */
  ambassadorProgramOpen: boolean;
  /** On: new ambassadors are active at once. Off: they wait as "pending" until an admin approves. */
  ambassadorAutoApprove: boolean;
  /** WhatsApp group linked in the ambassador welcome email. */
  ambassadorWhatsappLink: string;
  /** Whether /results is visible. Results on each event's own page follow that event's publish switch. */
  resultsPublic: boolean;
}

export const DEFAULT_SETTINGS: SiteSettings = {
  registrationsOpen: true,
  ambassadorProgramOpen: true,
  ambassadorAutoApprove: true,
  ambassadorWhatsappLink: "https://chat.whatsapp.com/IMeZAShfHRe3Kw14bwBRtN?s=sh&p=a&iam=2",
  resultsPublic: true,
};
