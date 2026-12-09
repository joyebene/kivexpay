import { Types } from "mongoose";
import { api } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { KYCApplication } from "@/models/KYCApplication";
import { readStoredFile } from "@/lib/storage";
import { audit } from "@/lib/security/audit";
import { notFound } from "@/lib/utils/errors";

export const runtime = "nodejs";

/** Authorised document access: permission-checked, audited, never cached, never publicly addressable. */
export const GET = api(async (_req, ctx) => {
  const { user: actor } = await requireStaff("kyc:review");
  const { id, index } = await ctx.params;
  if (!Types.ObjectId.isValid(id)) throw notFound();
  const a = await KYCApplication.findById(id).select("documents");
  const doc = a?.documents[Number(index)];
  if (!a || !doc) throw notFound("Document not found");
  const buf = await readStoredFile(doc.storageKey);
  await audit(actor, "kyc.document.view", { type: "kyc", id }, { kind: doc.kind });
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": doc.mimeType ?? "application/octet-stream", "Content-Disposition": "inline", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
});
