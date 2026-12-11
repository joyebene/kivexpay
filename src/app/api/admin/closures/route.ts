import { Types } from "mongoose";
import { z } from "zod";
import { api, body, pageParams } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { AccountClosureRequest } from "@/models/AccountClosureRequest";
import { User } from "@/models/User";
import { Wallet } from "@/models/Wallet";
import { audit } from "@/lib/security/audit";
import { notFound, badRequest, conflict } from "@/lib/utils/errors";
import { requireSensitiveConfirmation, sensitiveSchema } from "@/services/admin-guard";
import { revokeAllSessions } from "@/lib/auth/session";

export const GET = api(async (req) => {
  await requireStaff("users:manage");
  const { page, pageSize, skip } = pageParams(req);
  const [items, total] = await Promise.all([AccountClosureRequest.find({}).sort({ createdAt: -1 }).skip(skip).limit(pageSize).populate("user", "email accountId").lean(), AccountClosureRequest.countDocuments({})]);
  return { requests: items.map((r) => ({ id: r._id, email: (r.user as unknown as { email: string })?.email, status: r.status, reason: r.reason, checks: r.checks, createdAt: r.createdAt })), total, page, pageSize };
});

const schema = sensitiveSchema.extend({ id: z.string(), decision: z.enum(["approve", "reject"]) });

/** Approving closes the account but NEVER deletes financial records (transactions and ledger entries are retained). */
export const POST = api(async (req) => {
  const { user: actor } = await requireStaff("users:manage");
  const d = await body(req, schema);
  if (!Types.ObjectId.isValid(d.id)) throw notFound();
  await requireSensitiveConfirmation(actor._id, d.verificationCode);
  const r = await AccountClosureRequest.findById(d.id);
  if (!r) throw notFound("Request not found");
  if (r.status !== "pending") throw conflict("Request already reviewed");
  if (d.decision === "approve") {
    const held = await Wallet.countDocuments({ user: r.user, $or: [{ availableBalance: { $gt: 0 } }, { pendingBalance: { $gt: 0 } }] });
    if (held > 0) throw badRequest("A wallet still holds funds; cannot close");
    await User.updateOne({ _id: r.user }, { $set: { status: "closed", statusReason: d.reason } });
    await Wallet.updateMany({ user: r.user }, { $set: { status: "closed" } });
    await revokeAllSessions(r.user);
  }
  await AccountClosureRequest.updateOne({ _id: r._id }, { $set: { status: d.decision === "approve" ? "completed" : "rejected", reviewedBy: actor._id, reviewNote: d.reason, reviewedAt: new Date() } });
  await audit(actor, `closure.${d.decision}`, { type: "closure", id: d.id }, { reason: d.reason });
  return { ok: true };
});
