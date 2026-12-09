import { api, pageParams } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { Wallet } from "@/models/Wallet";
import { LedgerEntry } from "@/models/LedgerEntry";

export const GET = api(async (req) => {
  const { user } = await requireAuth();
  const { page, pageSize, skip } = pageParams(req);
  const w = await Wallet.findOne({ user: user._id });
  if (!w) return { entries: [], total: 0, page, pageSize };
  const [entries, total] = await Promise.all([
    LedgerEntry.find({ wallet: w._id }).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(pageSize).lean(),
    LedgerEntry.countDocuments({ wallet: w._id }),
  ]);
  return { entries: entries.map((e) => ({ id: e._id, reference: e.reference, direction: e.direction, amount: e.amount, balanceAfter: e.balanceAfter, memo: e.memo, isReversal: e.isReversal, createdAt: e.createdAt })), total, page, pageSize };
});
