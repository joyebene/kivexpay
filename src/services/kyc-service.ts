import { Types } from "mongoose";
import { KYCApplication } from "@/models/KYCApplication";
import { User } from "@/models/User";
import { encrypt } from "@/lib/security/crypto";
import { saveFile } from "@/lib/storage";
import { notify } from "@/lib/notifications/service";
import { badRequest, conflict, notFound } from "@/lib/utils/errors";
import { audit } from "@/lib/security/audit";
import type { Role } from "@/models/User";

/**
 * KYC provider integration point. "manual" = a human reviews in /admin/kyc.
 * To integrate a vendor (Persona, Onfido, Stripe Identity, ...), implement KycProvider, call `start()` in
 * submitKyc and map the vendor webhook onto reviewKyc(). Verification is NOT automated until you do.
 */
export interface KycProvider { name: string; start(applicationId: string): Promise<{ providerReference?: string }>; }
export const manualProvider: KycProvider = { name: "manual", async start() { return {}; } };

export type KycFile = { kind: "id_front" | "id_back" | "selfie" | "proof_of_address" | "other"; buffer: Buffer; mime: string };
const last4 = (s: string) => s.replace(/\D|\s|-/g, "").slice(-4) || s.slice(-4);

export async function submitKyc(userId: Types.ObjectId, data: { fullLegalName: string; dateOfBirth: string; nationality: string; country: string; address: string; phone: string; documentType: "passport" | "national_id" | "drivers_licence" | "other_government_id"; documentNumber: string; taxIdType?: "ssn" | "itin"; taxId?: string }, files: KycFile[]) {
  const user = await User.findById(userId);
  if (!user) throw notFound("User not found");
  if (user.kycStatus === "verified") throw conflict("Your identity is already verified", "already_verified");
  if (user.kycStatus === "pending" || user.kycStatus === "under_review") throw conflict("Your verification is already being reviewed", "in_review");
  if (!files.some((f) => f.kind === "id_front")) throw badRequest("A photo of the front of your ID document is required");
  if (data.country.toLowerCase().includes("united states") && !data.taxId) throw badRequest("SSN or ITIN is required for US residents");

  const documents = [];
  for (const f of files.slice(0, 5)) {
    const storageKey = await saveFile(f.buffer, f.mime);
    documents.push({ kind: f.kind, storageKey, mimeType: f.mime, size: f.buffer.length });
  }
  const app = await KYCApplication.create({
    user: userId, status: "pending", fullLegalName: data.fullLegalName, dateOfBirth: new Date(data.dateOfBirth), nationality: data.nationality,
    country: data.country, address: data.address, phone: data.phone, documentType: data.documentType,
    documentNumberEnc: encrypt(data.documentNumber), documentNumberLast4: last4(data.documentNumber),
    ...(data.taxId ? { taxIdType: data.taxIdType ?? "ssn", taxIdEnc: encrypt(data.taxId), taxIdLast4: last4(data.taxId) } : {}),
    documents, provider: manualProvider.name,
  });
  await manualProvider.start(app._id.toString());
  await User.updateOne({ _id: userId }, { $set: { kycStatus: "pending" } });
  await notify({ userId, category: "kyc", title: "Verification submitted", message: "Your documents were received and will be reviewed by our team.", email: { template: "kycSubmitted", data: { name: user.firstName } } });
  return app;
}

export async function reviewKyc(reviewer: { _id: Types.ObjectId; role: Role }, applicationId: string, decision: { action: "start_review" | "approve" | "reject" | "request_info" | "note"; reason?: string; note?: string }) {
  const app = await KYCApplication.findById(applicationId);
  if (!app) throw notFound("Application not found");
  const user = await User.findById(app.user);
  if (!user) throw notFound("User not found");
  if (app.status === "verified" && decision.action !== "note") throw conflict("Application already verified");

  const set: Record<string, unknown> = { reviewer: reviewer._id, reviewedAt: new Date() };
  let userStatus: string | null = null;
  switch (decision.action) {
    case "note":
      if (!decision.note) throw badRequest("Note is required");
      await KYCApplication.updateOne({ _id: app._id }, { $push: { internalNotes: { author: reviewer._id, note: decision.note, at: new Date() } } });
      await audit(reviewer, "kyc.note", { type: "kyc", id: applicationId });
      return;
    case "start_review": set.status = "under_review"; userStatus = "under_review"; break;
    case "approve": set.status = "verified"; userStatus = "verified"; break;
    case "reject":
      if (!decision.reason) throw badRequest("A rejection reason is required");
      set.status = "rejected"; set.rejectionReason = decision.reason; userStatus = "rejected"; break;
    case "request_info":
      if (!decision.reason) throw badRequest("Describe the information needed");
      set.status = "requires_info"; set.infoRequested = decision.reason; userStatus = "requires_info"; break;
  }
  await KYCApplication.updateOne({ _id: app._id }, { $set: set });
  await User.updateOne({ _id: user._id }, { $set: { kycStatus: userStatus } });
  await audit(reviewer, `kyc.${decision.action}`, { type: "kyc", id: applicationId }, { userId: user._id.toString(), reason: decision.reason });

  if (decision.action === "approve") await notify({ userId: user._id, category: "kyc", title: "Identity verified", message: "Your identity has been verified. Higher limits now apply.", email: { template: "kycApproved", data: { name: user.firstName } } });
  if (decision.action === "reject") await notify({ userId: user._id, category: "kyc", title: "Verification not approved", message: `Reason: ${decision.reason}`, email: { template: "kycRejected", data: { name: user.firstName, reason: decision.reason! } } });
  if (decision.action === "request_info") await notify({ userId: user._id, category: "kyc", title: "More information needed", message: decision.reason!, email: { template: "kycInfo", data: { name: user.firstName, info: decision.reason! } } });
}
