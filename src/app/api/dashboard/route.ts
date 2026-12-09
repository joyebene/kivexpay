import { api } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { Wallet } from "@/models/Wallet";
import { Transaction } from "@/models/Transaction";
import { serializeTransactions } from "@/services/queries";

export const GET = api(async (req) => {
  const { user } = await requireAuth();
  const days = Math.min(365, Math.max(7, Number(new URL(req.url).searchParams.get("days") ?? 180) || 180));
  const since = new Date(Date.now() - days * 86400_000);
  const wallet = await Wallet.findOne({ user: user._id }).lean();
  const [recent, agg, monthly] = await Promise.all([
    Transaction.find({ $or: [{ sender: user._id }, { recipient: user._id }] }).sort({ createdAt: -1 }).limit(6).lean(),
    Transaction.aggregate([
      { $match: { status: "successful", createdAt: { $gte: since }, $or: [{ sender: user._id }, { recipient: user._id }] } },
      { $group: { _id: { dir: { $cond: [{ $eq: ["$sender", user._id] }, "sent", "received"] } }, total: { $sum: "$amount" } } },
    ]),
    Transaction.aggregate([
      { $match: { status: "successful", createdAt: { $gte: since }, type: { $in: ["funding", "transfer"] }, $or: [{ sender: user._id }, { recipient: user._id }] } },
      { $group: { _id: { m: { $dateToString: { format: "%Y-%m", date: "$createdAt" } }, dir: { $cond: [{ $eq: ["$sender", user._id] }, "sent", "received"] } }, total: { $sum: "$amount" } } },
      { $sort: { "_id.m": 1 } },
    ]),
  ]);
  const months = new Map<string, { month: string; received: number; sent: number }>();
  for (const r of monthly) { const m = months.get(r._id.m) ?? { month: r._id.m, received: 0, sent: 0 }; m[r._id.dir as "sent" | "received"] = r.total; months.set(r._id.m, m); }
  return {
    wallet: wallet ? { walletId: wallet.walletId, availableBalance: wallet.availableBalance, pendingBalance: wallet.pendingBalance, ledgerBalance: wallet.ledgerBalance, status: wallet.status, accountId: user.accountId } : null,
    totals: { received: agg.find((a) => a._id.dir === "received")?.total ?? 0, sent: agg.find((a) => a._id.dir === "sent")?.total ?? 0 },
    monthly: [...months.values()], recent: await serializeTransactions(recent as never, user._id),
    kycStatus: user.kycStatus, emailVerified: user.emailVerified, twoFactorEnabled: user.twoFactorEnabled, days,
  };
});
