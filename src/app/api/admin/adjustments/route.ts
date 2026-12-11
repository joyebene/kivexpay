import { z } from "zod";
import { api, body, limit } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { postAdjustment } from "@/lib/ledger/ledger";
import { toMinorUnits, formatMoney, type Currency } from "@/lib/utils/money";
import { audit } from "@/lib/security/audit";
import { requireSensitiveConfirmation, sensitiveSchema } from "@/services/admin-guard";
import { Wallet } from "@/models/Wallet";
import { notFound } from "@/lib/utils/errors";
import { notify } from "@/lib/notifications/service";

const schema = sensitiveSchema.extend({ walletId: z.string().min(8), direction: z.enum(["credit", "debit"]), amount: z.string().regex(/^\d{1,9}(\.\d{1,2})?$/) });

/** The ONLY way staff can change a balance: a balanced, ledgered, 2FA-confirmed, audited adjustment with a stated reason. */
export const POST = api(async (req) => {
  const { user: actor } = await requireStaff("adjustments:create");
  limit(req, "adjustment", 20, 3600_000, String(actor._id));
  const { walletId, direction, amount, reason, verificationCode } = await body(req, schema);
  await requireSensitiveConfirmation(actor._id, verificationCode);
  const wallet = await Wallet.findOne({ walletId });
  if (!wallet) throw notFound("Wallet not found");
  const cents = toMinorUnits(amount);
  const tx = await postAdjustment({ walletId: wallet._id, direction, amountCents: cents, reason });
  await audit(actor, `adjustment.${direction}`, { type: "transaction", id: tx.reference }, { walletId, cents, reason });
  await notify({ userId: wallet.user, category: "account", title: "Account adjustment", message: `A ${direction} adjustment of ${formatMoney(cents, wallet.currency as Currency)} was applied to your wallet. Reference ${tx.reference}.` });
  return { ok: true, reference: tx.reference };
});
