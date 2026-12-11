import { api, limit } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { Wallet } from "@/models/Wallet";
import { Transaction } from "@/models/Transaction";
import { KYCApplication } from "@/models/KYCApplication";

/** Personal-data export. Sensitive identity numbers are never included (only the last 4 digits). */
export const GET = api(async (req) => {
  const { user: u } = await requireAuth();
  limit(req, "export", 5, 3600_000, String(u._id));
  const [wallets, txs, kyc] = await Promise.all([Wallet.find({ user: u._id }).lean(), Transaction.find({ $or: [{ sender: u._id }, { recipient: u._id }] }).sort({ createdAt: -1 }).limit(5000).lean(), KYCApplication.findOne({ user: u._id }).sort({ createdAt: -1 }).lean()]);
  const data = {
    exportedAt: new Date().toISOString(),
    profile: { customerId: u.customerId, accountId: u.accountId, username: u.username, firstName: u.firstName, lastName: u.lastName, email: u.email, phone: u.phone, country: u.country, address: u.address, dateOfBirth: u.dateOfBirth, createdAt: u.createdAt, kycStatus: u.kycStatus },
    wallets: wallets.map((w) => ({ walletId: w.walletId, currency: w.currency, totalBalanceMinor: w.availableBalance, personalBalanceMinor: w.personalBalance ?? 0, kivexPayBalanceMinor: w.kivexPayBalance ?? 0, status: w.status })),
    kyc: kyc ? { status: kyc.status, documentType: kyc.documentType, documentNumberLast4: kyc.documentNumberLast4, submittedAt: kyc.submittedAt } : null,
    transactions: txs.map((t) => ({ reference: t.reference, type: t.type, status: t.status, currency: t.currency, fundingSource: t.fundingSource, amountMinor: t.amount, feeMinor: t.fee, description: t.description, createdAt: t.createdAt })),
  };
  return new Response(JSON.stringify(data, null, 2), { headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="kivexpay-personal-data.json"', "Cache-Control": "private, no-store" } });
});
