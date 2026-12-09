import { Types } from "mongoose";
import { z } from "zod";
import { api, body } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { User } from "@/models/User";
import { Wallet } from "@/models/Wallet";
import { Transaction } from "@/models/Transaction";
import { KYCApplication } from "@/models/KYCApplication";
import { serializeTransactions } from "@/services/queries";
import { audit } from "@/lib/security/audit";
import { can } from "@/lib/auth/rbac";
import { forbidden, notFound, badRequest } from "@/lib/utils/errors";
import { revokeAllSessions } from "@/lib/auth/session";
import { notify } from "@/lib/notifications/service";
import { requireSensitiveConfirmation, sensitiveSchema } from "@/services/admin-guard";

export const GET = api(async (_req, ctx) => {
  const { user: actor } = await requireStaff("users:read");
  const { id } = await ctx.params;
  if (!Types.ObjectId.isValid(id)) throw notFound();
  const u = await User.findById(id).lean();
  if (!u) throw notFound("User not found");
  const [wallet, txs, kyc] = await Promise.all([Wallet.findOne({ user: u._id }).lean(), can(actor.role, "transactions:read") ? Transaction.find({ $or: [{ sender: u._id }, { recipient: u._id }] }).sort({ createdAt: -1 }).limit(25).lean() : [], KYCApplication.findOne({ user: u._id }).sort({ createdAt: -1 }).select("status documentType documentNumberLast4 submittedAt").lean()]);
  await audit(actor, "user.view", { type: "user", id });
  return {
    user: { id: u._id, customerId: u.customerId, accountId: u.accountId, username: u.username, firstName: u.firstName, lastName: u.lastName, email: u.email, phone: u.phone, country: u.country, address: u.address, role: u.role, status: u.status, statusReason: u.statusReason, kycStatus: u.kycStatus, emailVerified: u.emailVerified, twoFactorEnabled: u.twoFactorEnabled, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt },
    wallet: wallet && can(actor.role, "wallets:read") ? { id: wallet._id, walletId: wallet.walletId, availableBalance: wallet.availableBalance, pendingBalance: wallet.pendingBalance, status: wallet.status } : null,
    kyc, transactions: await serializeTransactions(txs as never),
  };
});

const patchSchema = sensitiveSchema.extend({ status: z.enum(["active", "restricted", "suspended"]) });

/** Suspend / restrict / restore a customer. Sensitive: confirmation + 2FA + reason, fully audited. */
export const PATCH = api(async (req, ctx) => {
  const { user: actor } = await requireStaff("users:manage");
  const { id } = await ctx.params;
  if (!Types.ObjectId.isValid(id)) throw notFound();
  const { status, reason, verificationCode } = await body(req, patchSchema);
  await requireSensitiveConfirmation(actor._id, verificationCode);
  const target = await User.findById(id);
  if (!target) throw notFound("User not found");
  if (target._id.equals(actor._id)) throw badRequest("You cannot change your own account status");
  if (target.role !== "customer" && actor.role !== "super_admin") throw forbidden("Only a super admin can change staff accounts");
  if (target.status === "closed") throw badRequest("Closed accounts cannot be changed");
  if (status === "active" && !can(actor.role, "users:restore")) throw forbidden("You are not authorised to restore accounts");
  const before = target.status;
  await User.updateOne({ _id: target._id }, { $set: { status, statusReason: reason } });
  // Mirror to the wallet so the ledger layer enforces it (suspended wallets cannot send or receive).
  await Wallet.updateOne({ user: target._id }, { $set: { status, statusReason: reason } });
  if (status === "suspended") await revokeAllSessions(target._id);
  await audit(actor, `user.status.${status}`, { type: "user", id }, { before, after: status, reason });
  await notify({ userId: target._id, category: "account", title: "Account status changed", message: `Your account is now ${status}.`, email: { template: "accountStatus", data: { name: target.firstName, status } }, forceEmail: true });
  return { ok: true, status };
});
