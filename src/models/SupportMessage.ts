import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const SupportMessageSchema = new Schema(
  {
    ticket: { type: Schema.Types.ObjectId, ref: "SupportTicket", required: true, index: true },
    author: { type: Schema.Types.ObjectId, ref: "User", required: true },
    authorRole: { type: String, enum: ["customer", "staff"], required: true },
    body: { type: String, required: true, maxlength: 5000 },
    internal: { type: Boolean, default: false }, // staff-only notes
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
SupportMessageSchema.index({ ticket: 1, createdAt: 1 });

export const SupportMessage: Model<InferSchemaType<typeof SupportMessageSchema>> =
  (models.SupportMessage as Model<InferSchemaType<typeof SupportMessageSchema>>) || model("SupportMessage", SupportMessageSchema);
