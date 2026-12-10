import connect from "@/lib/mongoose";
import SiteSetting from "@/lib/models/SiteSetting";

import { DEFAULT_SETTINGS, type SiteSettings } from "@/lib/settings-defaults";

export { DEFAULT_SETTINGS, type SiteSettings };

/** Read through a short per-instance cache: a change shows up everywhere within SETTINGS_TTL_MS. */
const SETTINGS_TTL_MS = 20_000;
let cache: { at: number; value: SiteSettings } | null = null;

export async function getSettings(): Promise<SiteSettings> {
  if (cache && Date.now() - cache.at < SETTINGS_TTL_MS) return cache.value;
  await connect();
  const rows = await SiteSetting.find().select("key value").lean<{ key: string; value: unknown }[]>();
  const value = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
  for (const row of rows) {
    // Only known keys, and only values of the right type: a hand-edited row can't break the site.
    if (row.key in DEFAULT_SETTINGS && typeof row.value === typeof (DEFAULT_SETTINGS as unknown as Record<string, unknown>)[row.key]) {
      value[row.key] = row.value;
    }
  }
  cache = { at: Date.now(), value: value as unknown as SiteSettings };
  return cache.value;
}

export async function saveSettings(patch: Partial<SiteSettings>, by: string): Promise<SiteSettings> {
  await connect();
  for (const [key, value] of Object.entries(patch)) {
    if (!(key in DEFAULT_SETTINGS)) continue;
    await SiteSetting.updateOne({ key }, { $set: { value, updatedBy: by } }, { upsert: true });
  }
  cache = null;
  return getSettings();
}
