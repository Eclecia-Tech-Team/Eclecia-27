import { IRegistration } from "@/types/interface";
import mongoose, { model, Schema, models, Document } from "mongoose";

export interface IRegistrationDocument extends IRegistration, Document {
  _id: mongoose.Types.ObjectId;
}

const registrationSchema = new Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: true,
    },
    // Public registration ID (REG-XXXXXXXX): what solo registrants and team leaders enter at the payment provider.
    // Sparse until scripts/backfill-registration-codes.ts has run on older entries.
    registrationCode: {
      type: String,
      unique: true,
      sparse: true,
    },
    isInTeam: {
      type: Boolean,
      required: true,
      default: false,
    },
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
    },
    participant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    verified: {
      type: Boolean,
      required: true,
      default: false,
    },
    checkedIn: {
      type: Boolean,
      required: true,
      default: false,
    },
    checkedInAt: {
      type: Date,
    },
    // Who scanned them in: an AdminUser id (absent for master-key sessions), plus the email for the record.
    checkedInBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AdminUser",
    },
    checkedInByEmail: {
      type: String,
    },
    foodServedCount: {
      type: Number,
      required: true,
      default: 0,
    },
    lastFoodServedAt: {
      type: Date,
    },
    referredByCode: {
      type: String,
      trim: true,
      uppercase: true,
    },
  },
  { timestamps: true }
);

// Referral lookups (ambassador counts, "who did they bring in").
registrationSchema.index({ referredByCode: 1 }, { sparse: true });

// One entry per person per event; also the guard against double-submits.
registrationSchema.index({ eventId: 1, participant: 1 }, { unique: true });

// A team's members, counts and payer (admin lists, check-in, payments).
registrationSchema.index({ teamId: 1 }, { sparse: true });

const Registration =
  models.Registration ||
  model<IRegistrationDocument>("Registration", registrationSchema);

export default Registration;
