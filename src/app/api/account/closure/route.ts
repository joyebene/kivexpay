import { api, body, limit } from "@/lib/utils/api";
import { closureSchema } from "@/lib/validation/schemas";
import { requireAuth } from "@/lib/auth/session";
import { Wallet } from "@/models/Wallet";
import { Transaction } from "@/models/Transaction";
import { SupportTicket } from "@/models/SupportTicket";
import { AccountClosureRequest } from "@/models/AccountClosureRequest";
import { AppError, conflict } from "@/lib/utils/errors";
import { notify } from "@/lib/notifications/service";

async function checks(userId: import("mongoose").Types.ObjectId) {
  const [wallets, pending, disputes] = await Promise.all([
    Wallet.find({ user: userId }),
    Transaction.countDocuments({ status: { $in: ["pending", "processing"] }, $or: [{ sender: userId }, { recipient: userId }] }),
    SupportTicket.countDocuments({ user: userId, category: { $in: ["unauthorized_transaction", "fraud", "payment_problem"] }, status: { $in: ["open", "in_progress", "waiting_for_customer"] } }),
  ]);
  // Any non-zero balance, in any currency, blocks closure.
  return { balanceCents: wallets.reduce((s, w) => s + w.availableBalance + w.pendingBalance, 0), pendingTransactions: pending, openDisputes: disputes };
}

export const GET = api(async () => {
  const { user } = await requireAuth();
  const [c, existing] = await Promise.all([checks(user._id), AccountClosureRequest.findOne({ user: user._id }).sort({ createdAt: -1 }).lean()]);
  return { checks: c, eligible: c.balanceCents === 0 && c.pendingTransactions === 0 && c.openDisputes === 0, request: existing ? { status: existing.status, createdAt: existing.createdAt, reviewNote: existing.reviewNote } : null };
});

export const POST = api(async (req) => {
  const { user } = await requireAuth();
  limit(req, "closure", 3, 3600_000, String(user._id));
  const { reason } = await body(req, closureSchema);
  const c = await checks(user._id);
  if (c.balanceCents > 0) throw new AppError(422, "Your wallet still has a balance. Account closure requires a zero balance — contact support to resolve it.", "balance_remaining");
  if (c.pendingTransactions > 0) throw new AppError(422, "You have transactions still processing. Try again once they complete.", "pending_transactions");
  if (c.openDisputes > 0) throw new AppError(422, "You have an open dispute. Closure is available after it is resolved.", "open_disputes");
  if (await AccountClosureRequest.exists({ user: user._id, status: "pending" })) throw conflict("A closure request is already pending");
  await AccountClosureRequest.create({ user: user._id, reason, checks: c });
  await notify({ userId: user._id, category: "account", title: "Closure request received", message: "Our team will review your request. Financial records are retained as required." });
  return { ok: true };
});
