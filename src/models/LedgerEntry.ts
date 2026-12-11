import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/**
 * Double-entry ledger. Every transaction produces >= 2 entries whose debits equal credits.
 * Accounts: customer wallets ("wallet:<walletId>") and system accounts
 * ("system:funding_clearing", "system:fee_revenue", "system:adjustments", "system:admin_funding", "system:withdrawals").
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
    currency: { type: String, enum: ["USD", "GBP", "EUR"], default: "USD" },
    // Which wallet bucket this entry moved (wallet entries only). Preserved forever for audit + reconciliation.
    fundingSource: { type: String, enum: ["PERSONAL", "KIVEXPAY"] },
    // Historical (pre-multi-currency) entries that spanned both buckets: how the migration attributed the amount.
    legacySplit: { personal: { type: Number, min: 0 }, kivexPay: { type: Number, min: 0 } },
    balanceAfter: { type: Number },
    memo: { type: String },
    isReversal: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
LedgerEntrySchema.index({ wallet: 1, createdAt: -1 });

export const LedgerEntry: Model<InferSchemaType<typeof LedgerEntrySchema>> =
  (models.LedgerEntry as Model<InferSchemaType<typeof LedgerEntrySchema>>) || model("LedgerEntry", LedgerEntrySchema);
