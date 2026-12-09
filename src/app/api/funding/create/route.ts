import { api, body, limit } from "@/lib/utils/api";
import { fundingSchema } from "@/lib/validation/schemas";
import { requireFinancialAccess } from "@/lib/auth/session";
import { createFunding } from "@/services/funding-service";

export const POST = api(async (req) => {
  const { user } = await requireFinancialAccess();
  limit(req, "funding", 10, 3600_000, String(user._id));
  const input = await body(req, fundingSchema);
  const { payment, redirectUrl, duplicate } = await createFunding(user, input);
  return { reference: payment.reference, status: payment.status, redirectUrl, duplicate };
});
