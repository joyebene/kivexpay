import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const WalletSchema = new Schema(
  {
    walletId: { type: String, required: true, unique: true },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    currency: { type: String, enum: ["USD"], default: "USD", immutable: true },
    // All balances are integer cents. Mutated ONLY by the ledger service.
    availableBalance: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    pendingBalance: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    ledgerBalance: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    status: { type: String, enum: ["active", "restricted", "suspended", "closed"], default: "active", index: true },
    statusReason: { type: String },
  },
  { timestamps: true },
);

export const Wallet: Model<InferSchemaType<typeof WalletSchema>> =
  (models.Wallet as Model<InferSchemaType<typeof WalletSchema>>) || model("Wallet", WalletSchema);
