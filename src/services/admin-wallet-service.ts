import type { Types } from "mongoose";
import { User, type Role } from "@/models/User";
import { creditByAdmin } from "@/lib/ledger/ledger";
import { formatMoney, isCurrency, toMinorUnits, type Currency } from "@/lib/utils/money";
import { badRequest, notFound } from "@/lib/utils/errors";
import { audit } from "@/lib/security/audit";
import { notify } from "@/lib/notifications/service";
import { escapeRegex } from "@/lib/utils/api";
import { getUserWallets } from "./wallet-service";

/** Search registered users by email, username, account id (KVX…) or user id. Returns zero-balance users too. */
export async function searchUsers(q: string, limit = 10) {
  const term = q.trim();
  if (term.length < 2) return [];
  const re = new RegExp(escapeRegex(term), "i");
  const or: Record<string, unknown>[] = [{ email: re }, { username: re }, { accountId: re }, { firstName: re }, { lastName: re }];
  if (/^[a-f0-9]{24}$/i.test(term)) or.push({ _id: term });
  const users = await User.find({ $or: or, status: { $ne: "closed" } }).select("firstName lastName email username accountId status").limit(limit).lean();
  return users.map((u) => ({ id: u._id, name: `${u.firstName} ${u.lastName}`, email: u.email, username: u.username, accountId: u.accountId, status: u.status }));
}

export async function sendMoneyAsAdmin(actor: { _id: Types.ObjectId; role: Role }, input: { recipientUserId: string; currency: string; amount: string; reason: string; idempotencyKey: string }) {
  const currency = input.currency.toUpperCase();
  if (!isCurrency(currency)) throw badRequest("Unsupported currency", "unsupported_currency");
  let cents: number;
  try { cents = toMinorUnits(input.amount); } catch { throw badRequest("Invalid amount"); }
  const recipient = await User.findById(input.recipientUserId).select("firstName status");
  if (!recipient || recipient.status === "closed") throw notFound("Recipient not found");

  const { transaction, duplicate } = await creditByAdmin({ actorId: actor._id, recipientUserId: recipient._id, currency, amountCents: cents, reason: input.reason, idempotencyKey: input.idempotencyKey });
  if (!duplicate) {
    await audit(actor, "wallet.admin_credit", { type: "transaction", id: transaction.reference }, {
      adminId: String(actor._id), recipientUserId: String(recipient._id), amount: cents, currency, reason: input.reason, transactionId: String(transaction._id), status: transaction.status, at: new Date().toISOString(),
    });
    await Promise.allSettled([notify({
      userId: recipient._id, category: "account", title: "Wallet credited", message: `Your KivexPay wallet has been credited with ${formatMoney(cents, currency as Currency)} by KivexPay Administration.`, link: `/dashboard/transactions?ref=${transaction.reference}`,
      email: { template: "adminCredit", data: { name: recipient.firstName, reference: transaction.reference, amount: cents, currency: currency as Currency } },
    })]);
  }
  return { transaction, duplicate };
}

/** Full per-currency wallet view for one user (admin). */
export async function walletsForUser(userId: string) {
  const user = await User.findById(userId).select("firstName lastName email accountId username status");
  if (!user) throw notFound("User not found");
  return { user: { id: user._id, name: `${user.firstName} ${user.lastName}`, email: user.email, accountId: user.accountId, username: user.username, status: user.status }, wallets: await getUserWallets(user._id) };
}

