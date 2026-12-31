import { Schema, model, models } from "mongoose";

/** One team on the public /team page (a storey of the building). Not to be confused with Team, the participants' event teams. */
export interface ICrewTeam {
  /** The page anchor (/team#tech). Set once, so links keep working after a rename. */
  slug: string;
  name: string;
  /** What the team does, in one plain sentence. */
  about: string;
  /** Position from the top of the page. */
  order: number;
}

const crewTeamSchema = new Schema<ICrewTeam>(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 40 },
    about: { type: String, default: "", trim: true, maxlength: 160 },
    order: { type: Number, required: true, default: 0 },
  },
  { timestamps: true },
);

const CrewTeam = models.CrewTeam ?? model<ICrewTeam>("CrewTeam", crewTeamSchema);

export default CrewTeam;
