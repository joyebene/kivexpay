import { api, escapeRegex, pageParams } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { Transaction } from "@/models/Transaction";
import { User } from "@/models/User";
import { serializeTransactions, sortSpec, transactionFilter } from "@/services/queries";

export const GET = api(async (req) => {
  await requireStaff("transactions:read");
  const { page, pageSize, skip, sp } = pageParams(req);
  const base: Record<string, unknown> = {};
  const customer = sp.get("customer")?.trim();
  if (customer) {
    const re = new RegExp(escapeRegex(customer), "i");
    const ids = await User.find({ $or: [{ email: re }, { username: re }, { accountId: re }] }).limit(100).distinct("_id");
    base.$or = [{ sender: { $in: ids } }, { recipient: { $in: ids } }];
  }
  const f = transactionFilter(sp, base);
  const [docs, total] = await Promise.all([Transaction.find(f).sort(sortSpec(sp)).skip(skip).limit(pageSize).lean(), Transaction.countDocuments(f)]);
  return { transactions: await serializeTransactions(docs as never), total, page, pageSize };
});
