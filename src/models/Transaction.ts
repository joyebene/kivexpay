import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const TX_TYPES = ["funding", "transfer", "fee", "refund", "reversal", "adjustment"] as const;
export const TX_STATUSES = ["pending", "processing", "successful", "failed", "cancelled", "reversed"] as const;

const TransactionSchema = new Schema(
  {
    reference: { type: String, required: true, unique: true },
    idempotencyKey: { type: String },
    type: { type: String, enum: TX_TYPES, required: true, index: true },
    status: { type: String, enum: TX_STATUSES, default: "pending", index: true },
    sender: { type: Schema.Types.ObjectId, ref: "User", index: true },
    recipient: { type: Schema.Types.ObjectId, ref: "User", index: true },
    amount: { type: Number, required: true, min: 1, validate: Number.isInteger },
    fee: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    currency: { type: String, enum: ["USD"], default: "USD" },
    description: { type: String, maxlength: 200 },
    payment: { type: Schema.Types.ObjectId, ref: "Payment" },
    reverses: { type: Schema.Types.ObjectId, ref: "Transaction" },
    failureReason: { type: String },
    completedAt: { type: Date },
  },
  { timestamps: true },
);
// Idempotency is scoped per sender; partial so docs without a key never collide.
TransactionSchema.index(
  { sender: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } },
);
TransactionSchema.index({ sender: 1, createdAt: -1 });
TransactionSchema.index({ recipient: 1, createdAt: -1 });

export type TransactionDoc = InferSchemaType<typeof TransactionSchema> & { _id: import("mongoose").Types.ObjectId };
export const Transaction: Model<InferSchemaType<typeof TransactionSchema>> =
  (models.Transaction as Model<InferSchemaType<typeof TransactionSchema>>) || model("Transaction", TransactionSchema);
