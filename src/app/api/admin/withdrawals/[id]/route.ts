import { Types } from "mongoose";
import { z } from "zod";
import { api, body, limit } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { notFound } from "@/lib/utils/errors";
import { requireSensitiveConfirmation, sensitiveSchema } from "@/services/admin-guard";
import { reviewWithdrawal } from "@/services/withdrawal-service";

const schema = sensitiveSchema.extend({ decision: z.enum(["complete", "reject"]) });

export const POST = api(async (req, ctx) => {
  const { user: actor } = await requireStaff("withdrawals:review");
  limit(req, "withdrawal-review", 60, 3600_000, String(actor._id));
  const { id } = await ctx.params;
  if (!Types.ObjectId.isValid(id)) throw notFound();
  const { decision, reason, verificationCode } = await body(req, schema);
  await requireSensitiveConfirmation(actor._id, verificationCode);
  const r = await reviewWithdrawal(actor, id, decision, reason);
  return { ok: true, status: r.withdrawal.status };
});
