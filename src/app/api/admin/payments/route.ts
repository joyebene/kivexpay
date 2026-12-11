import { api, escapeRegex, pageParams } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { Payment, PAYMENT_STATUSES } from "@/models/Payment";

export const GET = api(async (req) => {
  await requireStaff("payments:read");
  const { page, pageSize, skip, sp } = pageParams(req);
  const f: Record<string, unknown> = {};
  const s = sp.get("status"); if (s && (PAYMENT_STATUSES as readonly string[]).includes(s)) f.status = s;
  const r = sp.get("reconciliation"); if (r && ["unreconciled", "reconciled", "mismatch"].includes(r)) f.reconciliationStatus = r;
  const q = sp.get("q")?.trim(); if (q) f.reference = new RegExp(escapeRegex(q), "i");
  const [items, total] = await Promise.all([Payment.find(f).sort({ createdAt: -1 }).skip(skip).limit(pageSize).populate("user", "email").lean(), Payment.countDocuments(f)]);
  return { payments: items.map((p) => ({ id: p._id, reference: p.reference, provider: p.provider, providerPaymentId: p.providerPaymentId, customer: (p.user as unknown as { email: string })?.email, currency: p.currency, amount: p.amount, fee: p.fee, status: p.status, webhookStatus: p.webhookStatus, reconciliationStatus: p.reconciliationStatus, failureReason: p.failureReason, createdAt: p.createdAt })), total, page, pageSize };
});
