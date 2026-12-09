import { api } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { Payment } from "@/models/Payment";
import { confirmAndCredit } from "@/services/funding-service";
import { notFound } from "@/lib/utils/errors";

/** `id` may be the payment reference. ?sync=1 asks the provider server-side (used when the customer returns from checkout). */
export const GET = api(async (req, ctx) => {
  const { user } = await requireAuth();
  const { id } = await ctx.params;
  let p = await Payment.findOne({ reference: id, user: user._id });
  if (!p) throw notFound("Payment not found");
  if (new URL(req.url).searchParams.get("sync") === "1" && ["pending", "initiated", "processing"].includes(p.status)) {
    try { await confirmAndCredit(p); } catch { /* surfaced through status */ }
    p = (await Payment.findById(p._id)) ?? p;
  }
  return { payment: { reference: p.reference, provider: p.provider, amount: p.amount, fee: p.fee, status: p.status, failureReason: p.failureReason, createdAt: p.createdAt } };
});
