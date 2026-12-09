import { Types } from "mongoose";
import { z } from "zod";
import { api, body } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { KYCApplication } from "@/models/KYCApplication";
import { reviewKyc } from "@/services/kyc-service";
import { audit } from "@/lib/security/audit";
import { notFound } from "@/lib/utils/errors";

export const GET = api(async (_req, ctx) => {
  const { user: actor } = await requireStaff("kyc:read");
  const { id } = await ctx.params;
  if (!Types.ObjectId.isValid(id)) throw notFound();
  const a = await KYCApplication.findById(id).populate("user", "email accountId username").lean();
  if (!a) throw notFound("Application not found");
  await audit(actor, "kyc.view", { type: "kyc", id });
  const u = a.user as unknown as { email: string; accountId: string; username: string };
  // Full identity numbers are never returned — only the last 4 digits.
  return { application: { id: a._id, status: a.status, fullLegalName: a.fullLegalName, dateOfBirth: a.dateOfBirth, nationality: a.nationality, country: a.country, address: a.address, phone: a.phone, documentType: a.documentType, documentNumberLast4: a.documentNumberLast4, taxIdType: a.taxIdType, taxIdLast4: a.taxIdLast4, documents: a.documents.map((d, i) => ({ index: i, kind: d.kind, mimeType: d.mimeType, size: d.size })), rejectionReason: a.rejectionReason, infoRequested: a.infoRequested, internalNotes: a.internalNotes, submittedAt: a.submittedAt, provider: a.provider, email: u?.email, accountId: u?.accountId, username: u?.username } };
});

const schema = z.object({ action: z.enum(["start_review", "approve", "reject", "request_info", "note"]), reason: z.string().trim().max(1000).optional(), note: z.string().trim().max(2000).optional() });

export const POST = api(async (req, ctx) => {
  const { user: actor } = await requireStaff("kyc:review");
  const { id } = await ctx.params;
  if (!Types.ObjectId.isValid(id)) throw notFound();
  const decision = await body(req, schema);
  await reviewKyc(actor, id, decision);
  return { ok: true };
});
