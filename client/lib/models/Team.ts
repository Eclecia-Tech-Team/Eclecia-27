import { ITeam } from "@/types/interface";
import mongoose, { model, Schema, models, Document } from "mongoose";

export interface ITeamDocument extends ITeam, Document {
  _id: mongoose.Types.ObjectId;
}

const teamSchema = new Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: true,
    },
    teamCode: {
      type: String,
      unique: true,
      required: true,
    },
    teamName: {
      type: String,
    },
    teamLeader: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    team: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    paymentStatus: {
      type: String,
      enum: ["pending", "completed", "failed"],
    },
  },
  { timestamps: true }
);

// An event's teams (admin lists, the team cap, overview counts).
teamSchema.index({ eventId: 1 });

const Team = models.Team || model<ITeamDocument>("Team", teamSchema);

export default Team;
