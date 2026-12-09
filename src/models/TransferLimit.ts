import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const TransferLimitSchema = new Schema(
  {
    scope: { type: String, enum: ["default", "kyc_verified", "kyc_unverified"], required: true, unique: true },
    minPerTransferCents: { type: Number, default: 100 },
    maxPerTransferCents: { type: Number, required: true },
    dailyLimitCents: { type: Number, required: true },
    monthlyLimitCents: { type: Number, required: true },
    twoFactorThresholdCents: { type: Number, default: 50000 }, // transfers >= this require 2FA step-up
  },
  { timestamps: true },
);

export const TransferLimit: Model<InferSchemaType<typeof TransferLimitSchema>> =
  (models.TransferLimit as Model<InferSchemaType<typeof TransferLimitSchema>>) || model("TransferLimit", TransferLimitSchema);
