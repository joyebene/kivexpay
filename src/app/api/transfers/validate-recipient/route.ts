import { api, body, limit } from "@/lib/utils/api";
import { validateRecipientSchema } from "@/lib/validation/schemas";
import { requireFinancialAccess } from "@/lib/auth/session";
import { previewTransfer } from "@/services/transfer-service";

export const POST = api(async (req) => {
  const { user } = await requireFinancialAccess();
  limit(req, "validate-recipient", 30, 3600_000, String(user._id)); // throttle account enumeration
  const { recipient, amount, currency } = await body(req, validateRecipientSchema);
  return await previewTransfer(user._id, recipient, amount, currency);
});
