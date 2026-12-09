import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const NOTIFICATION_CATEGORIES = ["account", "security", "funding", "transfers", "kyc", "system", "support"] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

const NotificationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    category: { type: String, enum: NOTIFICATION_CATEGORIES, required: true },
    title: { type: String, required: true, maxlength: 140 },
    message: { type: String, required: true, maxlength: 1000 },
    link: { type: String },
    read: { type: Boolean, default: false },
    readAt: { type: Date },
  },
  { timestamps: true },
);
NotificationSchema.index({ user: 1, read: 1, createdAt: -1 });

export const Notification: Model<InferSchemaType<typeof NotificationSchema>> =
  (models.Notification as Model<InferSchemaType<typeof NotificationSchema>>) || model("Notification", NotificationSchema);
