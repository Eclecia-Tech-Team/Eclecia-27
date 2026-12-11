import mongoose, { Schema, model, models } from "mongoose";
import bcrypt from "bcryptjs";
import { ADMIN_AREAS, ADMIN_ROLES, LEGACY_ROLES, type AdminArea, type AdminRole } from "@/lib/admin/access";

/**
 * Panel accounts. Separate from festival users on purpose: an admin invite
 * never turns a participant account into a staff one, and vice versa.
 */
export interface IAdminUser {
  _id: mongoose.Types.ObjectId;
  email: string;
  role: AdminRole;
  /** Left over from the old "custom" role; no longer read. */
  areas: AdminArea[];
  /** Event POC: the events they look after (Event ids). */
  events: string[];
  invitedBy: string;
  passwordHash: string | null;
  passwordSetAt: Date | null;
  /** Bumped on sign-out and password reset: every older session cookie stops working. */
  sessionVersion: number;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IAdminUserDocument extends Omit<IAdminUser, "_id">, mongoose.Document {
  _id: mongoose.Types.ObjectId;
  comparePassword(candidate: string): Promise<boolean>;
}

const adminUserSchema = new Schema<IAdminUserDocument>(
  {
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    // Old role values stay valid so existing accounts still load; access.ts reads them as their replacement.
    role: { type: String, enum: [...ADMIN_ROLES, ...Object.keys(LEGACY_ROLES)], required: true },
    areas: { type: [String], enum: ADMIN_AREAS, default: [] },
    events: { type: [String], default: [] },
    invitedBy: { type: String, required: true, trim: true, lowercase: true },
    passwordHash: { type: String, default: null },
    passwordSetAt: { type: Date, default: null },
    sessionVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true },
);

adminUserSchema.methods.comparePassword = async function (candidate: string) {
  if (!this.passwordHash) return false;
  return bcrypt.compare(candidate, this.passwordHash);
};

const AdminUser = models.AdminUser ?? model<IAdminUserDocument>("AdminUser", adminUserSchema);

export default AdminUser;
