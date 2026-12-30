import mongoose, { Schema, model, models } from "mongoose";

export const CREW_TIERS = ["head", "lead", "member"] as const;
export type CrewTier = (typeof CREW_TIERS)[number];

/** One person on the public /team page. Someone in two teams has two rows. Everything here is public. */
export interface ICrewMember {
  team: mongoose.Types.ObjectId;
  tier: CrewTier;
  /** Position within their team and tier. */
  order: number;
  name: string;
  role: string;
  study: string;
  /** Their one line. */
  line: string;
  /** An https link, or /api/team-photo/<CrewPhoto id> for an uploaded one. */
  photo: string;
  instagram: string;
  linkedin: string;
  email: string;
}

const text = (maxlength: number) => ({ type: String, default: "", trim: true, maxlength });

const crewMemberSchema = new Schema<ICrewMember>(
  {
    team: { type: Schema.Types.ObjectId, ref: "CrewTeam", required: true, index: true },
    tier: { type: String, enum: CREW_TIERS, required: true },
    order: { type: Number, required: true, default: 0 },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    role: text(60),
    study: text(60),
    line: text(140),
    photo: text(500),
    instagram: text(300),
    linkedin: text(300),
    email: text(200),
  },
  { timestamps: true },
);

const CrewMember = models.CrewMember ?? model<ICrewMember>("CrewMember", crewMemberSchema);

export default CrewMember;
