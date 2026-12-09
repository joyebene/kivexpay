import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const WebhookEventSchema = new Schema(
  {
    provider: { type: String, required: true },
    eventId: { type: String, required: true }, // provider event id => replay protection
    type: { type: String, required: true },
    status: { type: String, enum: ["received", "processed", "failed", "ignored"], default: "received" },
    payload: { type: Schema.Types.Mixed },
    error: { type: String },
    processedAt: { type: Date },
  },
  { timestamps: true },
);
WebhookEventSchema.index({ provider: 1, eventId: 1 }, { unique: true });

export const WebhookEvent: Model<InferSchemaType<typeof WebhookEventSchema>> =
  (models.WebhookEvent as Model<InferSchemaType<typeof WebhookEventSchema>>) || model("WebhookEvent", WebhookEventSchema);
