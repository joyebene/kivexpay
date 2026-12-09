import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const SystemSettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    value: { type: Schema.Types.Mixed },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

export const SystemSettings: Model<InferSchemaType<typeof SystemSettingsSchema>> =
  (models.SystemSettings as Model<InferSchemaType<typeof SystemSettingsSchema>>) || model("SystemSettings", SystemSettingsSchema);
