import { api, pageParams } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { Transaction } from "@/models/Transaction";
import { serializeTransactions, sortSpec, transactionFilter } from "@/services/queries";

export const GET = api(async (req) => {
  const { user } = await requireAuth();
  const { page, pageSize, skip, sp } = pageParams(req);
  const f = transactionFilter(sp, { $or: [{ sender: user._id }, { recipient: user._id }] });
  const [docs, total] = await Promise.all([Transaction.find(f).sort(sortSpec(sp)).skip(skip).limit(pageSize).lean(), Transaction.countDocuments(f)]);
  return { transactions: await serializeTransactions(docs as never, user._id), total, page, pageSize };
});
