import { Types } from "mongoose";
import { User } from "@/models/User";
import { Wallet } from "@/models/Wallet";
import { Transaction } from "@/models/Transaction";
import { executeTransfer } from "@/lib/ledger/ledger";
import { calculateFee, getLimits } from "@/lib/ledger/fees";
import { dollarsToCents, formatUSD } from "@/lib/utils/money";
import { badRequest, forbidden, notFound, AppError } from "@/lib/utils/errors";
import { notify } from "@/lib/notifications/service";
import { verifySecondFactor } from "@/lib/security/step-up";
import { escapeRegex } from "@/lib/utils/api";

export async function findRecipient(identifier: string) {
  const id = identifier.trim().replace(/^@/, "");
  const query = id.includes("@")
    ? { email: id.toLowerCase() }
    : /^KVX\d{10}$/i.test(id) ? { accountId: id.toUpperCase() } : { username: id.toLowerCase() };
  const user = await User.findOne({ ...query, status: { $in: ["active", "restricted"] } });
  return user;
}

export function displayName(u: { firstName: string; lastName: string }) {
  return `${u.firstName} ${u.lastName.charAt(0)}.`; // privacy-preserving verified display name
}

export async function previewTransfer(senderId: Types.ObjectId, recipientIdentifier: string, amount?: string) {
  const recipient = await findRecipient(recipientIdentifier);
  if (!recipient || recipient._id.equals(senderId)) throw notFound("No KivexPay account found for that recipient");
  const out: Record<string, unknown> = { recipient: { displayName: displayName(recipient), accountId: recipient.accountId, username: recipient.username } };
  if (amount) {
    const cents = dollarsToCents(amount);
    const fee = await calculateFee("transfer", cents);
    Object.assign(out, { amountCents: cents, feeCents: fee, totalCents: cents + fee });
  }
  return out;
}

async function sumSent(userId: Types.ObjectId, since: Date) {
  const r = await Transaction.aggregate([
    { $match: { sender: userId, type: "transfer", status: "successful", createdAt: { $gte: since } } },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);
  return (r[0]?.total as number) ?? 0;
}

export async function sendMoney(sender: InstanceType<typeof User>, input: { recipient: string; amount: string; description?: string; idempotencyKey: string; verificationCode?: string }) {
  if (!sender.emailVerified) throw forbidden("Verify your email before sending money", "email_unverified");
  if (sender.status !== "active") throw forbidden("Your account is restricted and cannot send money", "account_restricted");
  const wallet = await Wallet.findOne({ user: sender._id });
  if (!wallet || wallet.status !== "active") throw forbidden("Your wallet cannot send money right now", "wallet_restricted");

  const recipient = await findRecipient(input.recipient);
  if (!recipient) throw notFound("No KivexPay account found for that recipient");
  if (recipient._id.equals(sender._id)) throw badRequest("You cannot send money to yourself", "self_transfer");

  let cents: number;
  try { cents = dollarsToCents(input.amount); } catch { throw badRequest("Invalid amount"); }
  const limits = await getLimits(sender.kycStatus === "verified");
  if (cents < limits.minPerTransferCents) throw badRequest(`Minimum transfer is ${formatUSD(limits.minPerTransferCents)}`, "below_min");
  if (cents > limits.maxPerTransferCents) throw new AppError(422, `Maximum per transfer is ${formatUSD(limits.maxPerTransferCents)}${sender.kycStatus === "verified" ? "" : ". Verify your identity for higher limits."}`, "above_max");

  const now = new Date();
  const [day, month] = await Promise.all([
    sumSent(sender._id, new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))),
    sumSent(sender._id, new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))),
  ]);
  if (day + cents > limits.dailyLimitCents) throw new AppError(422, "Daily transfer limit exceeded", "daily_limit");
  if (month + cents > limits.monthlyLimitCents) throw new AppError(422, "Monthly transfer limit exceeded", "monthly_limit");

  // High-risk step-up: large transfers need a second factor (TOTP / recovery / emailed OTP).
  if (cents >= limits.twoFactorThresholdCents) {
    if (!input.verificationCode) throw new AppError(403, "Additional verification is required for this transfer", "step_up_required");
    if (!(await verifySecondFactor(sender._id, input.verificationCode, "step_up"))) throw new AppError(403, "Verification code is invalid or expired", "step_up_invalid");
  }

  const { transaction, duplicate } = await executeTransfer({ senderUserId: sender._id, recipientUserId: recipient._id, amountCents: cents, description: input.description, idempotencyKey: input.idempotencyKey });

  if (!duplicate) {
    await Promise.allSettled([
      notify({ userId: sender._id, category: "transfers", title: "Money sent", message: `You sent ${formatUSD(cents)} to ${displayName(recipient)}.`, link: `/dashboard/transactions?ref=${transaction.reference}`, email: { template: "moneySent", data: { name: sender.firstName, reference: transaction.reference, recipient: displayName(recipient), amount: cents, fee: transaction.fee } } }),
      notify({ userId: recipient._id, category: "transfers", title: "Money received", message: `${displayName(sender)} sent you ${formatUSD(cents)}.`, link: `/dashboard/transactions?ref=${transaction.reference}`, email: { template: "moneyReceived", data: { name: recipient.firstName, reference: transaction.reference, sender: displayName(sender), amount: cents } } }),
    ]);
  }
  return { transaction, duplicate, recipientName: displayName(recipient) };
}

export const searchRegex = (s: string) => new RegExp(escapeRegex(s), "i");
