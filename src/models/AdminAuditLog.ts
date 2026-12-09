import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const AdminAuditLogSchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: "User", index: true },
    actorRole: { type: String },
    action: { type: String, required: true, index: true },
    targetType: { type: String },
    targetId: { type: String },
    details: { type: Schema.Types.Mixed },
    ip: { type: String },
    userAgent: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
AdminAuditLogSchema.index({ createdAt: -1 });

export const AdminAuditLog: Model<InferSchemaType<typeof AdminAuditLogSchema>> =
  (models.AdminAuditLog as Model<InferSchemaType<typeof AdminAuditLogSchema>>) || model("AdminAuditLog", AdminAuditLogSchema);
