import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const RecoveryCodeSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    codeHash: { type: String, required: true },
    usedAt: { type: Date },
  },
  { timestamps: true },
);
RecoveryCodeSchema.index({ user: 1, codeHash: 1 }, { unique: true });

export const RecoveryCode: Model<InferSchemaType<typeof RecoveryCodeSchema>> =
  (models.RecoveryCode as Model<InferSchemaType<typeof RecoveryCodeSchema>>) || model("RecoveryCode", RecoveryCodeSchema);
