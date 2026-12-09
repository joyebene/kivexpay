import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const PasswordResetTokenSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date },
  },
  { timestamps: true },
);
PasswordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const PasswordResetToken: Model<InferSchemaType<typeof PasswordResetTokenSchema>> =
  (models.PasswordResetToken as Model<InferSchemaType<typeof PasswordResetTokenSchema>>) ||
  model("PasswordResetToken", PasswordResetTokenSchema);
