import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const FeeConfigurationSchema = new Schema(
  {
    operation: { type: String, enum: ["funding", "transfer"], required: true },
    percentBps: { type: Number, default: 0, min: 0, max: 5000 }, // 100 = 1.00%
    flatCents: { type: Number, default: 0, min: 0 },
    minFeeCents: { type: Number, default: 0, min: 0 },
    maxFeeCents: { type: Number, min: 0 },
    active: { type: Boolean, default: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
FeeConfigurationSchema.index({ operation: 1, active: 1 });

export const FeeConfiguration: Model<InferSchemaType<typeof FeeConfigurationSchema>> =
  (models.FeeConfiguration as Model<InferSchemaType<typeof FeeConfigurationSchema>>) ||
  model("FeeConfiguration", FeeConfigurationSchema);
