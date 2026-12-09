import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** Outbox + delivery log: emails are queued here and sent by a background processor with retries. */
const EmailLogSchema = new Schema(
  {
    to: { type: String, required: true },
    user: { type: Schema.Types.ObjectId, ref: "User" },
    template: { type: String, required: true },
    subject: { type: String, required: true },
    html: { type: String, required: true, select: false },
    text: { type: String, select: false },
    status: { type: String, enum: ["queued", "sending", "sent", "failed"], default: "queued", index: true },
    attempts: { type: Number, default: 0 },
    nextAttemptAt: { type: Date, default: Date.now, index: true },
    lastError: { type: String },
    provider: { type: String },
    sentAt: { type: Date },
  },
  { timestamps: true },
);

export const EmailLog: Model<InferSchemaType<typeof EmailLogSchema>> =
  (models.EmailLog as Model<InferSchemaType<typeof EmailLogSchema>>) || model("EmailLog", EmailLogSchema);
