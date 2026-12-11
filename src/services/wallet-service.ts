import type { Types } from "mongoose";
import { Wallet } from "@/models/Wallet";
import { ensureAllWallets } from "@/lib/ledger/ledger";
import { CURRENCIES, type Currency } from "@/lib/utils/money";

type WalletLike = {
  walletId: string; currency: string; availableBalance: number; personalBalance?: number | null; kivexPayBalance?: number | null;
  pendingBalance?: number | null; ledgerBalance: number; status: string; createdAt?: Date; updatedAt?: Date;
};

/**
 * Public shape of a wallet. `totalBalance` is derived (personal + KivexPay) and `withdrawableBalance` is the personal
 * bucket ONLY. Neither is ever accepted from a client.
 */
export function serializeWallet(w: WalletLike) {
  const personal = w.personalBalance ?? 0;
  const kivexPay = w.kivexPayBalance ?? 0;
  return {
    walletId: w.walletId, currency: w.currency as Currency, status: w.status,
    totalBalance: personal + kivexPay, personalBalance: personal, kivexPayBalance: kivexPay, withdrawableBalance: personal,
    availableBalance: w.availableBalance, pendingBalance: w.pendingBalance ?? 0, ledgerBalance: w.ledgerBalance, createdAt: w.createdAt, updatedAt: w.updatedAt,
  };
}

/** All three currency wallets for a user (created on demand with zero balance), in USD/GBP/EUR order. */
export async function getUserWallets(userId: Types.ObjectId) {
  await ensureAllWallets(userId);
  const wallets = await Wallet.find({ user: userId }).lean();
  return CURRENCIES.map((c) => wallets.find((w) => w.currency === c)).filter((w): w is NonNullable<typeof w> => !!w).map(serializeWallet);
}
