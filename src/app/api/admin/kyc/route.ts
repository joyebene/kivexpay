import { api, pageParams } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { KYCApplication } from "@/models/KYCApplication";

export const GET = api(async (req) => {
  await requireStaff("kyc:read");
  const { page, pageSize, skip, sp } = pageParams(req);
  const f: Record<string, unknown> = {};
  const s = sp.get("status"); if (s && ["pending", "under_review", "verified", "rejected", "requires_info"].includes(s)) f.status = s;
  const [apps, total] = await Promise.all([KYCApplication.find(f).sort({ submittedAt: 1 }).skip(skip).limit(pageSize).populate("user", "email accountId").lean(), KYCApplication.countDocuments(f)]);
  return { applications: apps.map((a) => { const u = a.user as unknown as { email: string; accountId: string }; return { id: a._id, name: a.fullLegalName, email: u?.email, accountId: u?.accountId, country: a.country, documentType: a.documentType, status: a.status, submittedAt: a.submittedAt }; }), total, page, pageSize };
});
