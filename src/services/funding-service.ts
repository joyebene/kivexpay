import { Types } from "mongoose";
import { Payment, type PaymentDoc } from "@/models/Payment";
import { User } from "@/models/User";
import { WebhookEvent } from "@/models/WebhookEvent";
import { creditFunding, ensureWallet, reverseTransaction } from "@/lib/ledger/ledger";
import { calculateFee } from "@/lib/ledger/fees";
import { getProvider } from "@/lib/payments";
import type { ProviderEvent } from "@/lib/payments/types";
import { toMinorUnits, formatMoney, isCurrency, type Currency } from "@/lib/utils/money";
import { badRequest, forbidden } from "@/lib/utils/errors";
import { newReference } from "@/lib/security/ids";
import { notify } from "@/lib/notifications/service";
import { env, fundingCurrencies } from "@/config/env";
import { logger } from "@/lib/security/logger";

const MIN_FUNDING = 500; // 5.00 in the selected currency
const MAX_FUNDING = 1_000_000; // 10,000.00 in the selected currency

export async function createFunding(user: InstanceType<typeof User>, input: { amount: string; currency?: string; idempotencyKey: string }) {
  const currency = (input.currency ?? "USD").toUpperCase();
  if (!isCurrency(currency) || !fundingCurrencies().includes(currency)) throw badRequest(`Funding in ${currency} is not available`, "currency_unavailable");
  if (!user.emailVerified) throw forbidden("Verify your email before funding your wallet", "email_unverified");
  if (user.status === "suspended") throw forbidden("Your account is suspended", "account_suspended");
  const wallet = await ensureWallet(user._id, currency);
  if (wallet.status === "suspended" || wallet.status === "closed") throw forbidden("Your wallet cannot be funded right now", "wallet_unavailable");

  let cents: number;
  try { cents = toMinorUnits(input.amount); } catch { throw badRequest("Invalid amount"); }
  if (cents < MIN_FUNDING || cents > MAX_FUNDING) throw badRequest(`Funding must be between ${formatMoney(MIN_FUNDING, currency)} and ${formatMoney(MAX_FUNDING, currency)}`);

  const existing = await Payment.findOne({ user: user._id, idempotencyKey: input.idempotencyKey });
  if (existing) return { payment: existing, redirectUrl: null as string | null, duplicate: true };

  const provider = getProvider(); // throws a clear 503 if funding is not configured
  const fee = await calculateFee("funding", cents);
  const reference = newReference("PAY");
  const payment = await Payment.create({ reference, user: user._id, wallet: wallet._id, provider: provider.name, currency, amount: cents, fee, status: "initiated", idempotencyKey: input.idempotencyKey, logs: [{ event: "created", detail: "Funding request created" }] });
  try {
    const base = env().NEXT_PUBLIC_APP_URL;
    const { providerPaymentId, redirectUrl } = await provider.createCheckout({ reference, currency, amountCents: cents, feeCents: fee, customerEmail: user.email, successUrl: `${base}/dashboard/add-money?status=return&ref=${reference}`, cancelUrl: `${base}/dashboard/add-money?status=cancelled&ref=${reference}` });
    payment.providerPaymentId = providerPaymentId;
    payment.status = "pending";
    payment.logs.push({ event: "provider_session", detail: "Hosted checkout created", at: new Date() });
    await payment.save();
    await notify({ userId: user._id, category: "funding", title: "Funding initiated", message: `Funding of ${formatMoney(cents, currency)} started. Your wallet is credited after payment confirmation.`, email: { template: "fundingInitiated", data: { name: user.firstName, reference, amount: cents, fee, currency } } });
    return { payment, redirectUrl, duplicate: false };
  } catch (e) {
    payment.status = "failed";
    payment.failureReason = "Could not start provider checkout";
    await payment.save();
    logger.error("createCheckout failed", { reference, error: String(e) });
    throw e;
  }
}

/** Server-side confirmation: re-asks the provider, checks amount+currency, then credits idempotently. */
export async function confirmAndCredit(payment: PaymentDoc) {
  const provider = getProvider();
  if (!payment.providerPaymentId) throw badRequest("Payment has no provider reference");
  const v = await provider.retrieve(payment.providerPaymentId);
  if (!v.paid) return { credited: false };
  const payCurrency = (payment.currency ?? "USD") as Currency;
  if (v.currency.toLowerCase() !== payCurrency.toLowerCase() || v.amountCents !== payment.amount + payment.fee) {
    await Payment.updateOne({ _id: payment._id }, { $set: { reconciliationStatus: "mismatch", status: "failed", failureReason: "Amount/currency mismatch" }, $push: { logs: { event: "mismatch", detail: `provider=${v.amountCents} expected=${payment.amount + payment.fee}` } } });
    throw badRequest("Payment amount did not match. Wallet not credited.", "amount_mismatch");
  }
  const { transaction, alreadyProcessed } = await creditFunding(payment._id);
  if (!alreadyProcessed) {
    await notify({ userId: payment.user, category: "funding", title: "Wallet funded", message: `${formatMoney(payment.amount, payCurrency)} was added to your wallet as personal funds.`, link: `/dashboard/transactions?ref=${transaction.reference}`, email: { template: "fundingSuccess", data: { name: (await User.findById(payment.user).select("firstName").lean())?.firstName ?? "there", reference: transaction.reference, amount: payment.amount, currency: payCurrency } } });
  }
  return { credited: !alreadyProcessed };
}

export async function handleProviderEvent(event: ProviderEvent, raw: unknown) {
  const provider = getProvider().name;
  if (event.kind === "ignored") return { status: "ignored" };
  try {
    await WebhookEvent.create({ provider, eventId: event.eventId, type: event.kind, payload: raw, status: "received" });
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return { status: "duplicate" }; // replayed event: acknowledge, do nothing
    throw e;
  }
  const payment = await Payment.findOne({ provider, providerPaymentId: event.providerPaymentId });
  try {
    if (!payment) throw new Error("Unknown payment for event");
    await Payment.updateOne({ _id: payment._id }, { $set: { webhookStatus: "received" }, $push: { logs: { event: event.kind, detail: event.eventId } } });
    if (event.kind === "payment_succeeded") await confirmAndCredit(payment);
    else if (event.kind === "payment_failed") {
      await Payment.updateOne({ _id: payment._id, status: { $in: ["initiated", "pending", "processing"] } }, { $set: { status: "failed", failureReason: event.reason } });
      const u = await User.findById(payment.user).select("firstName").lean();
      await notify({ userId: payment.user, category: "funding", title: "Funding failed", message: "Your payment could not be completed. Your wallet was not charged.", email: { template: "fundingFailed", data: { name: u?.firstName ?? "there", reference: payment.reference, reason: event.reason } } });
    } else if (event.kind === "payment_cancelled") {
      await Payment.updateOne({ _id: payment._id, status: { $in: ["initiated", "pending", "processing"] } }, { $set: { status: "cancelled" } });
    } else if (event.kind === "payment_refunded") {
      await handleRefund(payment, event.amountCents);
    }
    await WebhookEvent.updateOne({ provider, eventId: event.eventId }, { $set: { status: "processed", processedAt: new Date() } });
    return { status: "processed" };
  } catch (e) {
    await WebhookEvent.updateOne({ provider, eventId: event.eventId }, { $set: { status: "failed", error: String(e).slice(0, 500) } });
    if (payment) await Payment.updateOne({ _id: payment._id }, { $set: { webhookStatus: "failed" } });
    throw e;
  }
}

async function handleRefund(payment: PaymentDoc, refundedCents: number) {
  const user = await User.findById(payment.user).select("firstName").lean();
  if (payment.transaction) {
    try {
      await reverseTransaction(payment.transaction, "Payment refunded at provider");
    } catch {
      // Customer already spent the funds: flag for manual finance review rather than driving the wallet negative.
      await Payment.updateOne({ _id: payment._id }, { $set: { reconciliationStatus: "mismatch" }, $push: { logs: { event: "refund_unreversible", detail: "Funds already spent; manual review required" } } });
    }
  }
  await Payment.updateOne({ _id: payment._id }, { $set: { status: "refunded" }, $push: { logs: { event: "refunded", detail: String(refundedCents) } } });
  await notify({ userId: payment.user, category: "funding", title: "Refund processed", message: `A refund of ${formatMoney(refundedCents, (payment.currency ?? "USD") as Currency)} was processed.`, email: { template: "refund", data: { name: user?.firstName ?? "there", reference: payment.reference, amount: refundedCents, currency: (payment.currency ?? "USD") as Currency } } });
}

export const userObjectId = (id: string) => new Types.ObjectId(id);
