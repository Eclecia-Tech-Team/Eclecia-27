"use server";

import { getAdmin } from "@/lib/admin/session";
import { canManageAdmins } from "@/lib/admin/access";
import { audit } from "@/lib/admin/audit";
import { DEFAULT_SETTINGS, saveSettings, type SiteSettings } from "@/lib/settings";
import type { ActionResult } from "./events";

/** Site-wide switches. Admins only: these change what every visitor sees. */
export async function updateSettings(patch: Partial<SiteSettings>): Promise<ActionResult<{ settings: SiteSettings }>> {
  const admin = await getAdmin();
  if (!admin) return { ok: false, error: "Your session ended. Sign in again." };
  if (!canManageAdmins(admin)) return { ok: false, error: "Only admins can change settings." };

  const clean: Partial<SiteSettings> = {};
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof SiteSettings)[]) {
    const value = patch?.[key];
    if (value === undefined) continue;
    if (typeof value !== typeof DEFAULT_SETTINGS[key]) return { ok: false, error: "That value isn't valid." };
    if (key === "ambassadorWhatsappLink") {
      const link = String(value).trim();
      if (link && !/^https:\/\/\S+$/i.test(link)) return { ok: false, error: "The WhatsApp link must start with https://" };
      clean.ambassadorWhatsappLink = link || DEFAULT_SETTINGS.ambassadorWhatsappLink;
    } else {
      (clean as Record<string, unknown>)[key] = value;
    }
  }
  if (!Object.keys(clean).length) return { ok: false, error: "Nothing to change." };
  const settings = await saveSettings(clean, admin.email);
  await audit(admin, "changed settings", Object.entries(clean).map(([k, v]) => `${k}: ${String(v).slice(0, 60)}`).join(", "));
  return { ok: true, settings };
}
