import { Types } from "mongoose";
import { User } from "@/models/User";
import { Withdrawal } from "@/models/Withdrawal";
import { completeWithdrawal, ensureWallet, rejectWithdrawal, requestWithdrawal, withdrawalRejection, restrictedWithdrawalError } from "@/lib/ledger/ledger";
import { getLimits } from "@/lib/ledger/fees";
import { toMinorUnits, formatMoney, isCurrency, type Currency } from "@/lib/utils/money";
import { AppError, badRequest, forbidden } from "@/lib/utils/errors";
import { encrypt } from "@/lib/security/crypto";
import { verifySecondFactor } from "@/lib/security/step-up";
import { notify } from "@/lib/notifications/service";
import { WITHDRAWAL_RESTRICTED_NOTIFICATION } from "@/lib/wallet/messages";
import { audit } from "@/lib/security/audit";

export type WithdrawInput = { amount: string; currency: string; payoutLabel: string; payoutDetails: string; idempotencyKey: string; verificationCode?: string };

/**
 * Customer withdrawal. The backend decides eligibility from the PERSONAL bucket only; the combined balance is never used.
 * Restricted (KivexPay) funds are never touched, whatever the client sends.
 */
export async function withdraw(user: InstanceType<typeof User>, input: WithdrawInput) {
  if (!user.emailVerified) throw forbidden("Verify your email before withdrawing", "email_unverified");
  if (user.status !== "active") throw forbidden("Your account is restricted and cannot withdraw", "account_restricted");
  // if (user.kycStatus !== "verified") throw forbidden("Complete identity verification before withdrawing", "kyc_required");
  const currency = input.currency.toUpperCase();
  if (!isCurrency(currency)) throw badRequest("Unsupported currency", "unsupported_currency");
  let cents: number;
  try { cents = toMinorUnits(input.amount); } catch { throw badRequest("Invalid amount"); }
  const limits = await getLimits(true);
  if (cents < limits.minPerTransferCents) throw badRequest(`Minimum withdrawal is ${formatMoney(limits.minPerTransferCents, currency)}`, "below_min");
  if (cents > limits.maxPerTransferCents) throw new AppError(422, `Maximum per withdrawal is ${formatMoney(limits.maxPerTransferCents, currency)}`, "above_max");

  // Fail fast (and notify) on restricted funds before asking for a second factor; the atomic guard in the ledger re-checks.
  const wallet = await ensureWallet(user._id, currency as Currency);
  if (wallet.status !== "active") throw forbidden("Your wallet cannot make withdrawals right now", "wallet_restricted");
  const early = (cents > (wallet.personalBalance ?? 0)) ? withdrawalRejection(wallet, cents) : null;
  if (early) {
    if (early.code === "withdrawal_restricted") await notify({ userId: user._id, category: "account", title: "Withdrawal restricted", message: WITHDRAWAL_RESTRICTED_NOTIFICATION });
    throw early;
  }

  if (cents >= limits.twoFactorThresholdCents) {
    if (!input.verificationCode) throw new AppError(403, "Additional verification is required for this withdrawal", "step_up_required");
    if (!(await verifySecondFactor(user._id, input.verificationCode, "step_up"))) throw new AppError(403, "Verification code is invalid or expired", "step_up_invalid");
  }

  try {
    const r = await requestWithdrawal({ userId: user._id, currency: currency as Currency, amountCents: cents, payoutLabel: input.payoutLabel.slice(0, 80), payoutDetailsEnc: encrypt(input.payoutDetails), idempotencyKey: input.idempotencyKey });
    if (!r.duplicate) await notify({ userId: user._id, category: "funding", title: "Withdrawal requested", message: `Your withdrawal of ${formatMoney(cents, currency as Currency)} was received and is being processed.`, link: `/dashboard/transactions?ref=${r.transaction.reference}` });
    return r;
  } catch (e) {
    // A concurrent request may have consumed the funds between the early check and the atomic guard.
    if (e instanceof AppError && e.code === "withdrawal_restricted") await notify({ userId: user._id, category: "account", title: "Withdrawal restricted", message: WITHDRAWAL_RESTRICTED_NOTIFICATION });
    throw e;
  }
}

export { restrictedWithdrawalError };

export async function listWithdrawals(filter: Record<string, unknown>, skip: number, limit: number) {
  const [rows, total] = await Promise.all([
    Withdrawal.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate("user", "firstName lastName email accountId").lean(),
    Withdrawal.countDocuments(filter),
  ]);
  return { total, rows: rows.map((w) => { const u = w.user as unknown as { _id: Types.ObjectId; firstName: string; lastName: string; email: string; accountId: string } | null; return { id: w._id, reference: w.reference, status: w.status, currency: w.currency, amount: w.amount, payoutLabel: w.payoutLabel, owner: u ? `${u.firstName} ${u.lastName}` : "-", email: u?.email, accountId: u?.accountId, createdAt: w.createdAt, reviewNote: w.reviewNote }; }) };
}

export async function reviewWithdrawal(actor: { _id: Types.ObjectId; role: import("@/models/User").Role }, id: string, decision: "complete" | "reject", note: string) {
  const r = decision === "complete" ? await completeWithdrawal(id, actor._id, note) : await rejectWithdrawal(id, actor._id, note);
  await audit(actor, `withdrawal.${decision}`, { type: "withdrawal", id: r.withdrawal.reference }, { userId: String(r.withdrawal.user), amount: r.withdrawal.amount, currency: r.withdrawal.currency, note });
  const u = await User.findById(r.withdrawal.user).select("firstName").lean();
  const status = decision === "complete" ? "completed" : "rejected";
  await notify({ userId: r.withdrawal.user, category: "funding", title: `Withdrawal ${status}`, message: `Your withdrawal of ${formatMoney(r.withdrawal.amount, r.withdrawal.currency as Currency)} was ${status}.`, email: { template: "withdrawalUpdate", data: { name: u?.firstName ?? "there", reference: r.transaction.reference, amount: r.withdrawal.amount, currency: r.withdrawal.currency as Currency, status } } });
  return r;
}