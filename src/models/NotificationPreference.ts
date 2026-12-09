import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const channel = { email: { type: Boolean, default: true }, inApp: { type: Boolean, default: true } };
const NotificationPreferenceSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    // "security" and "account" critical mail can never be disabled (enforced in notification service).
    funding: channel,
    transfers: channel,
    kyc: channel,
    system: channel,
    support: channel,
  },
  { timestamps: true },
);

export const NotificationPreference: Model<InferSchemaType<typeof NotificationPreferenceSchema>> =
  (models.NotificationPreference as Model<InferSchemaType<typeof NotificationPreferenceSchema>>) ||
  model("NotificationPreference", NotificationPreferenceSchema);
