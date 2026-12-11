import { api, pageParams } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { listWithdrawals } from "@/services/withdrawal-service";

export const GET = api(async (req) => {
  await requireStaff("withdrawals:read");
  const { page, pageSize, skip, sp } = pageParams(req);
  const f: Record<string, unknown> = {};
  const status = sp.get("status"); if (status && ["pending", "completed", "rejected"].includes(status)) f.status = status;
  const currency = sp.get("currency"); if (currency && ["USD", "GBP", "EUR"].includes(currency)) f.currency = currency;
  const { rows, total } = await listWithdrawals(f, skip, pageSize);
  return { withdrawals: rows, total, page, pageSize };
});
