import { api } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { KYCApplication } from "@/models/KYCApplication";

export const GET = api(async () => {
  const { user } = await requireAuth();
  const app = await KYCApplication.findOne({ user: user._id }).sort({ createdAt: -1 }).lean();
  return {
    status: user.kycStatus,
    application: app ? { submittedAt: app.submittedAt, documentType: app.documentType, documentNumberLast4: app.documentNumberLast4, rejectionReason: app.status === "rejected" ? app.rejectionReason : undefined, infoRequested: app.status === "requires_info" ? app.infoRequested : undefined, provider: app.provider } : null,
    automated: false, // identity checks are reviewed by staff until a provider is connected
  };
});
