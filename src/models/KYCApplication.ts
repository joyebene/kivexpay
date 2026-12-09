import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const KYC_STATUSES = ["not_started", "pending", "under_review", "verified", "rejected", "requires_info"] as const;

const KYCSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    status: { type: String, enum: KYC_STATUSES, default: "pending", index: true },
    fullLegalName: { type: String, required: true },
    dateOfBirth: { type: Date, required: true },
    nationality: { type: String, required: true },
    country: { type: String, required: true },
    address: { type: String, required: true },
    phone: { type: String, required: true },
    documentType: { type: String, enum: ["passport", "national_id", "drivers_licence", "other_government_id"], required: true },
    // Encrypted with AES-256-GCM (see lib/security/crypto). Never stored in plaintext.
    documentNumberEnc: { type: String, required: true, select: false },
    documentNumberLast4: { type: String },
    taxIdType: { type: String, enum: ["ssn", "itin", null], default: null },
    taxIdEnc: { type: String, select: false },
    taxIdLast4: { type: String },
    documents: [
      {
        kind: { type: String, enum: ["id_front", "id_back", "selfie", "proof_of_address", "other"] },
        storageKey: { type: String, required: true },
        mimeType: String,
        size: Number,
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    rejectionReason: { type: String },
    infoRequested: { type: String },
    internalNotes: [{ author: { type: Schema.Types.ObjectId, ref: "User" }, note: String, at: { type: Date, default: Date.now } }],
    reviewer: { type: Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date },
    provider: { type: String, default: "manual" }, // third-party provider adapter name; "manual" = human review
    providerReference: { type: String },
    submittedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);
KYCSchema.index({ user: 1, createdAt: -1 });

export const KYCApplication: Model<InferSchemaType<typeof KYCSchema>> =
  (models.KYCApplication as Model<InferSchemaType<typeof KYCSchema>>) || model("KYCApplication", KYCSchema);
