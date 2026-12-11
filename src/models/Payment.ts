import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const PAYMENT_STATUSES = ["initiated", "pending", "processing", "successful", "failed", "cancelled", "refunded"] as const;

const PaymentSchema = new Schema(
  {
    reference: { type: String, required: true, unique: true },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    wallet: { type: Schema.Types.ObjectId, ref: "Wallet", required: true },
    provider: { type: String, required: true },
    providerPaymentId: { type: String },
    clientSecret: { type: String, select: false },
    amount: { type: Number, required: true, min: 1, validate: Number.isInteger },
    fee: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    currency: { type: String, enum: ["USD", "GBP", "EUR"], default: "USD" },
    method: { type: String, default: "card" },
    status: { type: String, enum: PAYMENT_STATUSES, default: "initiated", index: true },
    transaction: { type: Schema.Types.ObjectId, ref: "Transaction" },
    webhookStatus: { type: String, enum: ["none", "received", "processed", "failed"], default: "none" },
    reconciliationStatus: { type: String, enum: ["unreconciled", "reconciled", "mismatch"], default: "unreconciled" },
    failureReason: { type: String },
    logs: [{ at: { type: Date, default: Date.now }, event: String, detail: String }],
    idempotencyKey: { type: String },
  },
  { timestamps: true },
);
PaymentSchema.index({ provider: 1, providerPaymentId: 1 }, { unique: true, partialFilterExpression: { providerPaymentId: { $type: "string" } } });
PaymentSchema.index({ user: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } });

export type PaymentDoc = InferSchemaType<typeof PaymentSchema> & { _id: import("mongoose").Types.ObjectId };
export const Payment: Model<InferSchemaType<typeof PaymentSchema>> =
  (models.Payment as Model<InferSchemaType<typeof PaymentSchema>>) || model("Payment", PaymentSchema);
