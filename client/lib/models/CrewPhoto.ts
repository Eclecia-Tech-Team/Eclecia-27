import { Schema, model, models } from "mongoose";

/**
 * An uploaded /team photo, already cropped and shrunk in the admin's browser.
 * Never changed after saving: a new upload is a new row, so /api/team-photo/<id>
 * can be cached for good.
 */
export interface ICrewPhoto {
  mime: "image/webp" | "image/jpeg";
  /** 880 x 1197, for the close-up. */
  full: Buffer;
  /** 330 x 449, for the windows. */
  small: Buffer;
}

const crewPhotoSchema = new Schema<ICrewPhoto>(
  {
    mime: { type: String, enum: ["image/webp", "image/jpeg"], required: true },
    full: { type: Buffer, required: true },
    small: { type: Buffer, required: true },
  },
  { timestamps: true },
);

const CrewPhoto = models.CrewPhoto ?? model<ICrewPhoto>("CrewPhoto", crewPhotoSchema);

export default CrewPhoto;
