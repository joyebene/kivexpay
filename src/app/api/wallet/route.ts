import { api } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { getUserWallets } from "@/services/wallet-service";
import { fundingCurrencies } from "@/config/env";
import { isCurrency } from "@/lib/utils/money";

export const GET = api(async (req) => {
  const { user } = await requireAuth();
  const wallets = await getUserWallets(user._id);
  const asked = new URL(req.url).searchParams.get("currency")?.toUpperCase();
  const selected = wallets.find((w) => w.currency === (isCurrency(asked) ? asked : "USD")) ?? wallets[0];
  return { wallets, wallet: { ...selected, accountId: user.accountId, username: user.username }, fundingCurrencies: fundingCurrencies() };
});
