import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const AccountClosureRequestSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    reason: { type: String, maxlength: 1000 },
    status: { type: String, enum: ["pending", "approved", "rejected", "cancelled", "completed"], default: "pending", index: true },
    checks: {
      balanceCents: Number,
      pendingTransactions: Number,
      openDisputes: Number,
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewNote: { type: String },
    reviewedAt: { type: Date },
  },
  { timestamps: true },
);

export const AccountClosureRequest: Model<InferSchemaType<typeof AccountClosureRequestSchema>> =
  (models.AccountClosureRequest as Model<InferSchemaType<typeof AccountClosureRequestSchema>>) ||
  model("AccountClosureRequest", AccountClosureRequestSchema);
