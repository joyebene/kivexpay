import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const ROLES = ["customer", "support", "compliance", "finance", "admin", "super_admin"] as const;
export type Role = (typeof ROLES)[number];
export const ACCOUNT_STATUSES = ["active", "restricted", "suspended", "closed"] as const;

const UserSchema = new Schema(
  {
    customerId: { type: String, required: true, unique: true },
    accountId: { type: String, required: true, unique: true },
    username: { type: String, required: true, unique: true, lowercase: true, trim: true, minlength: 3, maxlength: 32 },
    firstName: { type: String, required: true, trim: true, maxlength: 80 },
    lastName: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    emailVerified: { type: Boolean, default: false },
    phone: { type: String, required: true, trim: true },
    country: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true, maxlength: 300 },
    dateOfBirth: { type: Date, required: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: "customer", index: true },
    status: { type: String, enum: ACCOUNT_STATUSES, default: "active", index: true },
    statusReason: { type: String },
    kycStatus: {
      type: String,
      enum: ["not_started", "pending", "under_review", "verified", "rejected", "requires_info"],
      default: "not_started",
      index: true,
    },
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorMethod: { type: String, enum: ["totp", "email", null], default: null },
    failedLoginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date },
    lastLoginAt: { type: Date },
    acceptedTermsAt: { type: Date, required: true },
    knownDevices: { type: [String], default: [], select: false },
    tokenVersion: { type: Number, default: 0 },
  },
  { timestamps: true },
);
UserSchema.index({ firstName: "text", lastName: "text", email: "text", username: "text" });
UserSchema.index({ createdAt: -1 });

export type UserDoc = InferSchemaType<typeof UserSchema> & { _id: import("mongoose").Types.ObjectId };
export const User: Model<InferSchemaType<typeof UserSchema>> =
  (models.User as Model<InferSchemaType<typeof UserSchema>>) || model("User", UserSchema);
