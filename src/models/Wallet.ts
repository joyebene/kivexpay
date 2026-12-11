import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const WALLET_CURRENCIES = ["USD", "GBP", "EUR"] as const;

/**
 * One wallet per (user, currency). Balances are integer minor units, mutated ONLY by the ledger service.
 *
 *   availableBalance (== total) = personalBalance + kivexPayBalance      <- display + spending
 *   personalBalance             = verified user deposits                 <- the ONLY withdrawable bucket
 *   kivexPayBalance             = admin credits + internal transfers in  <- spendable, never withdrawable
 *
 * `availableBalance` keeps its original name for backward compatibility; `totalBalance` is a read-only alias.
 */
const WalletSchema = new Schema(
  {
    walletId: { type: String, required: true, unique: true },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    currency: { type: String, enum: WALLET_CURRENCIES, default: "USD", immutable: true },
    availableBalance: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    personalBalance: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    kivexPayBalance: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    pendingBalance: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    ledgerBalance: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    status: { type: String, enum: ["active", "restricted", "suspended", "closed"], default: "active", index: true },
    statusReason: { type: String },
  },
  { timestamps: true, toObject: { virtuals: true }, toJSON: { virtuals: true } },
);
WalletSchema.index({ user: 1, currency: 1 }, { unique: true });
WalletSchema.virtual("totalBalance").get(function () { return this.personalBalance + this.kivexPayBalance; });

export type WalletDoc = InferSchemaType<typeof WalletSchema> & { _id: import("mongoose").Types.ObjectId; totalBalance: number };
export const Wallet: Model<InferSchemaType<typeof WalletSchema>> =
  (models.Wallet as Model<InferSchemaType<typeof WalletSchema>>) || model("Wallet", WalletSchema);
