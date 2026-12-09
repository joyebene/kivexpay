import { api, limit } from "@/lib/utils/api";
import { kycSchema } from "@/lib/validation/schemas";
import { requireAuth } from "@/lib/auth/session";
import { submitKyc, type KycFile } from "@/services/kyc-service";
import { badRequest } from "@/lib/utils/errors";
import { MAX_UPLOAD_BYTES } from "@/lib/storage";

export const runtime = "nodejs";
const KINDS = ["id_front", "id_back", "selfie", "proof_of_address"] as const;

/** multipart/form-data: JSON fields + files named id_front, id_back, selfie, proof_of_address. */
export const POST = api(async (req) => {
  const { user } = await requireAuth();
  limit(req, "kyc", 5, 3600_000, String(user._id));
  const form = await req.formData();
  const raw: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string" && v !== "") raw[k] = v;
  const data = kycSchema.parse(raw);
  const files: KycFile[] = [];
  for (const kind of KINDS) {
    const f = form.get(kind);
    if (f instanceof File && f.size > 0) {
      if (f.size > MAX_UPLOAD_BYTES) throw badRequest(`${kind} must be 5MB or smaller`);
      files.push({ kind, buffer: Buffer.from(await f.arrayBuffer()), mime: f.type });
    }
  }
  const app = await submitKyc(user._id, data, files);
  return { ok: true, status: app.status };
});
