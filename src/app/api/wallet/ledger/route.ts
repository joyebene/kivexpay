import { api, pageParams } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { Wallet } from "@/models/Wallet";
import { LedgerEntry } from "@/models/LedgerEntry";
import { isCurrency } from "@/lib/utils/money";

export const GET = api(async (req) => {
  const { user } = await requireAuth();
  const { page, pageSize, skip } = pageParams(req);
  const asked = new URL(req.url).searchParams.get("currency")?.toUpperCase();
  const w = await Wallet.findOne({ user: user._id, currency: isCurrency(asked) ? asked : "USD" });
  if (!w) return { entries: [], total: 0, page, pageSize };
  const [entries, total] = await Promise.all([
    LedgerEntry.find({ wallet: w._id }).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(pageSize).lean(),
    LedgerEntry.countDocuments({ wallet: w._id }),
  ]);
  return { entries: entries.map((e) => ({ id: e._id, reference: e.reference, direction: e.direction, amount: e.amount, balanceAfter: e.balanceAfter, memo: e.memo, fundingSource: e.fundingSource ?? null, currency: e.currency ?? "USD", isReversal: e.isReversal, createdAt: e.createdAt })), total, page, pageSize };
});
