import { api } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { Wallet } from "@/models/Wallet";

export const GET = api(async () => {
  const { user } = await requireAuth();
  const w = await Wallet.findOne({ user: user._id }).select("availableBalance pendingBalance currency").lean();
  return { currency: "USD", availableBalance: w?.availableBalance ?? 0, pendingBalance: w?.pendingBalance ?? 0 };
});
