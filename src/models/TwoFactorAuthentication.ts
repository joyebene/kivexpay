import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const TwoFactorSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    method: { type: String, enum: ["totp", "email"], required: true },
    secretEnc: { type: String, select: false }, // AES-256-GCM encrypted TOTP secret
    enabled: { type: Boolean, default: false },
    lastUsedStep: { type: Number }, // prevents TOTP code replay
    enabledAt: { type: Date },
  },
  { timestamps: true },
);

export const TwoFactorAuthentication: Model<InferSchemaType<typeof TwoFactorSchema>> =
  (models.TwoFactorAuthentication as Model<InferSchemaType<typeof TwoFactorSchema>>) ||
  model("TwoFactorAuthentication", TwoFactorSchema);

/** Short-lived email OTP challenges (login, new device, sensitive actions). */
const OtpSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    purpose: { type: String, required: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);
OtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const EmailOtp: Model<InferSchemaType<typeof OtpSchema>> =
  (models.EmailOtp as Model<InferSchemaType<typeof OtpSchema>>) || model("EmailOtp", OtpSchema);
