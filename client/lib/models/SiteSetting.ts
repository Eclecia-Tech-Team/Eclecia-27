import { Schema, model, models } from "mongoose";

/** One row per site-wide switch, edited from Admin → Settings. See lib/settings.ts for the keys. */
const siteSettingSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    value: { type: Schema.Types.Mixed, required: true },
    updatedBy: { type: String, default: "" },
  },
  { timestamps: true },
);

const SiteSetting = models.SiteSetting ?? model("SiteSetting", siteSettingSchema);

export default SiteSetting;
