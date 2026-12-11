import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const TX_TYPES = ["funding", "transfer", "fee", "refund", "reversal", "adjustment", "admin_credit", "withdrawal"] as const;
export const FUNDING_SOURCES = ["PERSONAL", "KIVEXPAY"] as const;
export type FundingSource = (typeof FUNDING_SOURCES)[number];
/** Canonical business names (spec) mapped onto this repo's existing lowercase transaction types. */
export const CANONICAL_TX_TYPE: Record<(typeof TX_TYPES)[number], string> = {
  funding: "STRIPE_DEPOSIT", transfer: "INTERNAL_TRANSFER", fee: "FEE", refund: "REFUND", reversal: "ADMIN_REVERSAL",
  adjustment: "ADJUSTMENT", admin_credit: "ADMIN_CREDIT", withdrawal: "WITHDRAWAL",
};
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
    currency: { type: String, enum: ["USD", "GBP", "EUR"], default: "USD", index: true },
    // Which bucket the RECIPIENT side of this transaction landed in (funding=PERSONAL; admin credit / transfer=KIVEXPAY).
    fundingSource: { type: String, enum: FUNDING_SOURCES },
    // True when the money this transaction created in the recipient's wallet cannot be withdrawn directly.
    withdrawalRestricted: { type: Boolean },
    // Sender-side debit split (transfers / withdrawals): how much came out of each bucket.
    allocation: { personal: { type: Number, min: 0 }, kivexPay: { type: Number, min: 0 } },
    initiatedBy: { type: Schema.Types.ObjectId, ref: "User", index: true },
    description: { type: String, maxlength: 200 },
    reviewNote: { type: String },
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