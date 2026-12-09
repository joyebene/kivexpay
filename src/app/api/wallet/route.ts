import { api } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { Wallet } from "@/models/Wallet";
import { notFound } from "@/lib/utils/errors";

export const GET = api(async () => {
  const { user } = await requireAuth();
  const w = await Wallet.findOne({ user: user._id }).lean();
  if (!w) throw notFound("Wallet not found");
  return { wallet: { walletId: w.walletId, currency: w.currency, availableBalance: w.availableBalance, pendingBalance: w.pendingBalance, ledgerBalance: w.ledgerBalance, status: w.status, createdAt: w.createdAt, updatedAt: w.updatedAt, accountId: user.accountId, username: user.username } };
});
