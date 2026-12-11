import { api, pageParams } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { Payment } from "@/models/Payment";

export const GET = api(async (req) => {
  const { user } = await requireAuth();
  const { page, pageSize, skip } = pageParams(req);
  const [items, total] = await Promise.all([Payment.find({ user: user._id }).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean(), Payment.countDocuments({ user: user._id })]);
  return { payments: items.map((p) => ({ id: p._id, reference: p.reference, provider: p.provider, amount: p.amount, fee: p.fee, currency: p.currency, status: p.status, createdAt: p.createdAt })), total, page, pageSize };
});
