import { api } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { User } from "@/models/User";
import { Wallet } from "@/models/Wallet";
import { Transaction } from "@/models/Transaction";
import { Payment } from "@/models/Payment";
import { KYCApplication } from "@/models/KYCApplication";
import { SupportTicket } from "@/models/SupportTicket";
import { can } from "@/lib/auth/rbac";

export const GET = api(async () => {
  const { user } = await requireStaff("admin:access");
  const role = user.role;
  const now = new Date();
  const sum = async (match: Record<string, unknown>) => (await Transaction.aggregate([{ $match: match }, { $group: { _id: null, t: { $sum: "$amount" }, n: { $sum: 1 } } }]))[0] ?? { t: 0, n: 0 };
  const [users, verified, kycPending, activeWallets, balances, funding, transfers, pendingPay, failedPay, openTickets, locked, mismatch, urgent] = await Promise.all([
    can(role, "users:read") ? User.countDocuments({ role: "customer" }) : null,
    can(role, "users:read") ? User.countDocuments({ role: "customer", kycStatus: "verified" }) : null,
    can(role, "kyc:read") ? KYCApplication.countDocuments({ status: { $in: ["pending", "under_review"] } }) : null,
    can(role, "wallets:read") ? Wallet.countDocuments({ status: "active" }) : null,
    can(role, "wallets:read") ? Wallet.aggregate([{ $group: { _id: "$currency", total: { $sum: "$availableBalance" } } }]) : null,
    can(role, "payments:read") || can(role, "transactions:read") ? sum({ type: "funding", status: "successful" }) : null,
    can(role, "transactions:read") ? sum({ type: "transfer", status: "successful" }) : null,
    can(role, "payments:read") ? Payment.countDocuments({ status: { $in: ["initiated", "pending", "processing"] } }) : null,
    can(role, "payments:read") ? Payment.countDocuments({ status: "failed" }) : null,
    can(role, "support:read") ? SupportTicket.countDocuments({ status: { $in: ["open", "in_progress", "waiting_for_customer"] } }) : null,
    can(role, "users:read") ? User.countDocuments({ lockedUntil: { $gt: now } }) : null,
    can(role, "payments:read") ? Payment.countDocuments({ reconciliationStatus: "mismatch" }) : null,
    can(role, "support:read") ? SupportTicket.countDocuments({ priority: "urgent", status: { $in: ["open", "in_progress"] } }) : null,
  ]);
  return {
    role,
    stats: {
      totalUsers: users, verifiedCustomers: verified, pendingKyc: kycPending, activeWallets, // Currencies are never summed together: the headline figure is USD, and every currency is listed separately.
      totalWalletBalance: balances ? (balances.find((b) => b._id === "USD")?.total ?? 0) : null,
      balancesByCurrency: balances ? Object.fromEntries(balances.map((b) => [b._id ?? "USD", b.total])) : null,
      fundingVolume: funding?.t ?? null, transferVolume: transfers?.t ?? null, transferCount: transfers?.n ?? null, pendingPayments: pendingPay, failedPayments: failedPay, openTickets,
      suspiciousAlerts: locked == null && mismatch == null && urgent == null ? null : (locked ?? 0) + (mismatch ?? 0) + (urgent ?? 0),
    },
    alerts: { lockedAccounts: locked, reconciliationMismatches: mismatch, urgentTickets: urgent },
  };
});
