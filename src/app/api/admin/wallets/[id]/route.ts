import { Types } from "mongoose";
import { z } from "zod";
import { api, body, pageParams } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { Wallet } from "@/models/Wallet";
import { LedgerEntry } from "@/models/LedgerEntry";
import { audit } from "@/lib/security/audit";
import { notFound } from "@/lib/utils/errors";
import { requireSensitiveConfirmation, sensitiveSchema } from "@/services/admin-guard";
import { verifyWalletAgainstLedger } from "@/lib/ledger/ledger";

export const GET = api(async (req, ctx) => {
  await requireStaff("wallets:read");
  const { id } = await ctx.params;
  if (!Types.ObjectId.isValid(id)) throw notFound();
  const { page, pageSize, skip } = pageParams(req);
  const w = await Wallet.findById(id).lean();
  if (!w) throw notFound("Wallet not found");
  const [entries, total, integrity] = await Promise.all([LedgerEntry.find({ wallet: w._id }).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(pageSize).lean(), LedgerEntry.countDocuments({ wallet: w._id }), verifyWalletAgainstLedger(w._id)]);
  return { wallet: { id: w._id, walletId: w.walletId, currency: w.currency, personalBalance: w.personalBalance ?? 0, kivexPayBalance: w.kivexPayBalance ?? 0, availableBalance: w.availableBalance, pendingBalance: w.pendingBalance, ledgerBalance: w.ledgerBalance, status: w.status, statusReason: w.statusReason }, integrity, entries: entries.map((e) => ({ id: e._id, reference: e.reference, direction: e.direction, amount: e.amount, balanceAfter: e.balanceAfter, memo: e.memo, fundingSource: e.fundingSource ?? null, isReversal: e.isReversal, createdAt: e.createdAt })), total, page, pageSize };
});

const schema = sensitiveSchema.extend({ status: z.enum(["active", "restricted", "suspended"]) });

/** Freeze / restrict / reopen a wallet. Balances can never be edited here. */
export const PATCH = api(async (req, ctx) => {
  const { user: actor } = await requireStaff("wallets:manage");
  const { id } = await ctx.params;
  if (!Types.ObjectId.isValid(id)) throw notFound();
  const { status, reason, verificationCode } = await body(req, schema);
  await requireSensitiveConfirmation(actor._id, verificationCode);
  const w = await Wallet.findOneAndUpdate({ _id: id, status: { $ne: "closed" } }, { $set: { status, statusReason: reason } }, { returnDocument: "before" });
  if (!w) throw notFound("Wallet not found or closed");
  await audit(actor, `wallet.status.${status}`, { type: "wallet", id }, { before: w.status, after: status, reason });
  return { ok: true };
});
