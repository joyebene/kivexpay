import { api, body, limit, pageParams } from "@/lib/utils/api";
import { transferSchema } from "@/lib/validation/schemas";
import { requireFinancialAccess } from "@/lib/auth/session";
import { sendMoney } from "@/services/transfer-service";
import { Transaction } from "@/models/Transaction";
import { serializeTransactions } from "@/services/queries";

export const POST = api(async (req) => {
  const { user } = await requireFinancialAccess();
  limit(req, "transfer", 20, 3600_000, String(user._id));
  const input = await body(req, transferSchema);
  const { transaction, duplicate, recipientName } = await sendMoney(user, input);
  const [tx] = await serializeTransactions([transaction as never], user._id);
  return { transaction: tx, duplicate, recipientName };
});

export const GET = api(async (req) => {
  const { user } = await requireFinancialAccess();
  const { page, pageSize, skip } = pageParams(req);
  const f = { type: "transfer" as const, $or: [{ sender: user._id }, { recipient: user._id }] };
  const [docs, total] = await Promise.all([Transaction.find(f).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean(), Transaction.countDocuments(f)]);
  return { transfers: await serializeTransactions(docs as never, user._id), total, page, pageSize };
});
