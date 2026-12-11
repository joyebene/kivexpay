import { Types } from "mongoose";
import { api, body, limit } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { reverseTransaction } from "@/lib/ledger/ledger";
import { Transaction } from "@/models/Transaction";
import { audit } from "@/lib/security/audit";
import { notFound } from "@/lib/utils/errors";
import { requireSensitiveConfirmation, sensitiveSchema } from "@/services/admin-guard";
import { notify } from "@/lib/notifications/service";

export const POST = api(async (req, ctx) => {
  const { user: actor } = await requireStaff("transactions:reverse");
  limit(req, "reverse", 20, 3600_000, String(actor._id));
  const { id } = await ctx.params;
  if (!Types.ObjectId.isValid(id)) throw notFound();
  const { reason, verificationCode } = await body(req, sensitiveSchema);
  await requireSensitiveConfirmation(actor._id, verificationCode);
  const original = await Transaction.findById(id);
  if (!original) throw notFound("Transaction not found");
  const rev = await reverseTransaction(id, reason, actor._id);
  await audit(actor, "transaction.reverse", { type: "transaction", id }, { original: original.reference, reversal: rev.reference, reason });
  for (const [uid, name] of [[original.sender, "sender"], [original.recipient, "recipient"]] as const) {
    if (uid) await notify({ userId: uid, category: "transfers", title: "Transaction reversed", message: `Transaction ${original.reference} was reversed (${name} side).`, forceEmail: true, email: { template: "transferReversed", data: { name: "customer", reference: original.reference, amount: original.amount, currency: (original.currency ?? "USD") as "USD" | "GBP" | "EUR" } } });
  }
  return { ok: true, reversalReference: rev.reference };
});
