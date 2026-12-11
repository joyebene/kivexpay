import { api } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { getUserWallets } from "@/services/wallet-service";
import { isCurrency } from "@/lib/utils/money";

export const GET = api(async (req) => {
  const { user } = await requireAuth();
  const asked = new URL(req.url).searchParams.get("currency")?.toUpperCase();
  const currency = isCurrency(asked) ? asked : "USD";
  const wallets = await getUserWallets(user._id);
  const w = wallets.find((x) => x.currency === currency)!;
  return { currency, availableBalance: w.availableBalance, pendingBalance: w.pendingBalance, totalBalance: w.totalBalance, personalBalance: w.personalBalance, kivexPayBalance: w.kivexPayBalance, withdrawableBalance: w.withdrawableBalance, wallets };
});
