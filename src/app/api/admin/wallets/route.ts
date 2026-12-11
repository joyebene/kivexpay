import { api, escapeRegex, pageParams } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { Wallet } from "@/models/Wallet";
import { User } from "@/models/User";

export const GET = api(async (req) => {
  await requireStaff("wallets:read");
  const { page, pageSize, skip, sp } = pageParams(req);
  const f: Record<string, unknown> = {};
  const status = sp.get("status"); if (status && ["active", "restricted", "suspended", "closed"].includes(status)) f.status = status;
  const cur = sp.get("currency"); if (cur && ["USD", "GBP", "EUR"].includes(cur)) f.currency = cur;
  const q = sp.get("q")?.trim();
  if (q) { const re = new RegExp(escapeRegex(q), "i"); const ids = await User.find({ $or: [{ email: re }, { username: re }, { accountId: re }, { firstName: re }, { lastName: re }] }).limit(200).distinct("_id"); f.$or = [{ walletId: re }, { user: { $in: ids } }]; }
  const [wallets, total] = await Promise.all([Wallet.find(f).sort({ availableBalance: -1 }).skip(skip).limit(pageSize).populate("user", "firstName lastName email accountId").lean(), Wallet.countDocuments(f)]);
  return { wallets: wallets.map((w) => { const u = w.user as unknown as { _id: string; firstName: string; lastName: string; email: string; accountId: string }; return { id: w._id, walletId: w.walletId, userId: u?._id, owner: u ? `${u.firstName} ${u.lastName}` : "-", email: u?.email, accountId: u?.accountId, currency: w.currency, totalBalance: (w.personalBalance ?? 0) + (w.kivexPayBalance ?? 0), personalBalance: w.personalBalance ?? 0, kivexPayBalance: w.kivexPayBalance ?? 0, availableBalance: w.availableBalance, pendingBalance: w.pendingBalance, status: w.status, updatedAt: w.updatedAt }; }), total, page, pageSize };
});
