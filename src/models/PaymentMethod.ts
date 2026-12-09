import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** Provider-tokenised references only. Raw card numbers / CVV are never stored. */
const PaymentMethodSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    provider: { type: String, required: true },
    providerMethodId: { type: String, required: true },
    type: { type: String, enum: ["card"], default: "card" },
    brand: { type: String },
    last4: { type: String, match: /^\d{4}$/ },
    expMonth: { type: Number, min: 1, max: 12 },
    expYear: { type: Number },
    isDefault: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
PaymentMethodSchema.index({ user: 1, provider: 1, providerMethodId: 1 }, { unique: true });

export const PaymentMethod: Model<InferSchemaType<typeof PaymentMethodSchema>> =
  (models.PaymentMethod as Model<InferSchemaType<typeof PaymentMethodSchema>>) || model("PaymentMethod", PaymentMethodSchema);
