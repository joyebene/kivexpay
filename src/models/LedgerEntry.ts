import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/**
 * Double-entry ledger. Every transaction produces >= 2 entries whose debits equal credits.
 * Accounts: customer wallets ("wallet:<walletId>") and system accounts
 * ("system:funding_clearing", "system:fee_revenue", "system:adjustments").
 * Entries are append-only; corrections are made with reversal entries.
 */
const LedgerEntrySchema = new Schema(
  {
    transaction: { type: Schema.Types.ObjectId, ref: "Transaction", required: true, index: true },
    reference: { type: String, required: true, index: true },
    account: { type: String, required: true, index: true },
    wallet: { type: Schema.Types.ObjectId, ref: "Wallet", index: true },
    direction: { type: String, enum: ["debit", "credit"], required: true },
    amount: { type: Number, required: true, min: 1, validate: Number.isInteger },
    // Wallet balance immediately after this entry (null for system accounts).
    balanceAfter: { type: Number },
    memo: { type: String },
    isReversal: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
LedgerEntrySchema.index({ wallet: 1, createdAt: -1 });

export const LedgerEntry: Model<InferSchemaType<typeof LedgerEntrySchema>> =
  (models.LedgerEntry as Model<InferSchemaType<typeof LedgerEntrySchema>>) || model("LedgerEntry", LedgerEntrySchema);
