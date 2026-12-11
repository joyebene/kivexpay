import { api, body, limit, pageParams } from "@/lib/utils/api";
import { withdrawalSchema } from "@/lib/validation/schemas";
import { requireFinancialAccess } from "@/lib/auth/session";
import { withdraw, listWithdrawals } from "@/services/withdrawal-service";

export const POST = api(async (req) => {
  const { user } = await requireFinancialAccess();
  limit(req, "withdraw", 10, 3600_000, String(user._id));
  const input = await body(req, withdrawalSchema);
  const { withdrawal, transaction, duplicate } = await withdraw(user, input);
  return { reference: withdrawal.reference, transactionReference: transaction.reference, status: withdrawal.status, currency: withdrawal.currency, amount: withdrawal.amount, duplicate };
});

export const GET = api(async (req) => {
  const { user } = await requireFinancialAccess();
  const { page, pageSize, skip } = pageParams(req);
  const { rows, total } = await listWithdrawals({ user: user._id }, skip, pageSize);
  return { withdrawals: rows.map(({ email: _e, accountId: _a, owner: _o, ...r }) => r), total, page, pageSize };
});
