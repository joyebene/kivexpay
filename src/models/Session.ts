import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const SessionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tokenHash: { type: String, required: true, unique: true }, // SHA-256 of the cookie token
    deviceId: { type: String, required: true },
    userAgent: { type: String },
    ip: { type: String },
    // false while a login is awaiting its 2FA / new-device challenge
    verified: { type: Boolean, default: true },
    expiresAt: { type: Date, required: true },
    lastActiveAt: { type: Date, default: Date.now },
    revokedAt: { type: Date },
  },
  { timestamps: true },
);
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type SessionDoc = InferSchemaType<typeof SessionSchema> & { _id: import("mongoose").Types.ObjectId };
export const Session: Model<InferSchemaType<typeof SessionSchema>> =
  (models.Session as Model<InferSchemaType<typeof SessionSchema>>) || model("Session", SessionSchema);
