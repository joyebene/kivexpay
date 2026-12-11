import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const WITHDRAWAL_STATUSES = ["pending", "completed", "rejected"] as const;

/**
 * A request to pay out PERSONAL funds. Funds are held (ledger: wallet -> system:withdrawals) at request time and either
 * paid out (completed) or returned to the personal bucket (rejected) by an authorised administrator.
 */
const WithdrawalSchema = new Schema(
  {
    reference: { type: String, required: true, unique: true },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    wallet: { type: Schema.Types.ObjectId, ref: "Wallet", required: true },
    transaction: { type: Schema.Types.ObjectId, ref: "Transaction", required: true },
    currency: { type: String, enum: ["USD", "GBP", "EUR"], required: true },
    amount: { type: Number, required: true, min: 1, validate: Number.isInteger },
    status: { type: String, enum: WITHDRAWAL_STATUSES, default: "pending", index: true },
    payoutLabel: { type: String, maxlength: 80 },
    payoutDetailsEnc: { type: String, select: false }, // AES-256-GCM encrypted payout destination
    idempotencyKey: { type: String },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date },
    reviewNote: { type: String, maxlength: 500 },
  },
  { timestamps: true },
);
WithdrawalSchema.index({ user: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } });

export type WithdrawalDoc = InferSchemaType<typeof WithdrawalSchema> & { _id: import("mongoose").Types.ObjectId };
export const Withdrawal: Model<InferSchemaType<typeof WithdrawalSchema>> =
  (models.Withdrawal as Model<InferSchemaType<typeof WithdrawalSchema>>) || model("Withdrawal", WithdrawalSchema);
