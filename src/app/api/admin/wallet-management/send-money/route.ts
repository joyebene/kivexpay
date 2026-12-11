import { api, body, limit } from "@/lib/utils/api";
import { adminSendMoneySchema } from "@/lib/validation/schemas";
import { requireStaff } from "@/lib/auth/session";
import { requireSensitiveConfirmation } from "@/services/admin-guard";
import { sendMoneyAsAdmin } from "@/services/admin-wallet-service";

/**
 * WALLET MANAGEMENT -> SEND MONEY. Only roles holding `wallets:fund` (finance, super_admin), with 2FA, a fresh second factor,
 * explicit confirmation and a written reason. Credits restricted KivexPay funds; always ledgered and audited.
 */
export const POST = api(async (req) => {
  const { user: actor } = await requireStaff("wallets:fund");
  limit(req, "admin-send-money", 30, 3600_000, String(actor._id));
  const input = await body(req, adminSendMoneySchema);
  await requireSensitiveConfirmation(actor._id, input.verificationCode);
  const { transaction, duplicate } = await sendMoneyAsAdmin(actor, input);
  return { ok: true, duplicate, reference: transaction.reference, status: transaction.status, currency: transaction.currency, amount: transaction.amount };
});
