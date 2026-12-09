import { z } from "zod";
import { api, body } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { FeeConfiguration } from "@/models/FeeConfiguration";
import { TransferLimit } from "@/models/TransferLimit";
import { audit } from "@/lib/security/audit";
import { requireSensitiveConfirmation, sensitiveSchema } from "@/services/admin-guard";
import { getLimits } from "@/lib/ledger/fees";

export const GET = api(async () => {
  await requireStaff("settings:manage");
  const [fees, verified, unverified] = await Promise.all([FeeConfiguration.find({ active: true }).lean(), getLimits(true), getLimits(false)]);
  return { fees, limits: { kyc_verified: verified, kyc_unverified: unverified } };
});

const schema = sensitiveSchema.extend({
  fees: z.array(z.object({ operation: z.enum(["funding", "transfer"]), percentBps: z.number().int().min(0).max(5000), flatCents: z.number().int().min(0), minFeeCents: z.number().int().min(0).default(0), maxFeeCents: z.number().int().min(0).optional() })).optional(),
  limits: z.array(z.object({ scope: z.enum(["kyc_verified", "kyc_unverified"]), minPerTransferCents: z.number().int().min(1), maxPerTransferCents: z.number().int().min(1), dailyLimitCents: z.number().int().min(1), monthlyLimitCents: z.number().int().min(1), twoFactorThresholdCents: z.number().int().min(0) })).optional(),
});

export const PUT = api(async (req) => {
  const { user: actor } = await requireStaff("settings:manage");
  const d = await body(req, schema);
  await requireSensitiveConfirmation(actor._id, d.verificationCode);
  for (const f of d.fees ?? []) {
    await FeeConfiguration.updateMany({ operation: f.operation, active: true }, { $set: { active: false } });
    await FeeConfiguration.create({ ...f, active: true, updatedBy: actor._id });
  }
  for (const l of d.limits ?? []) await TransferLimit.findOneAndUpdate({ scope: l.scope }, { $set: l }, { upsert: true });
  await audit(actor, "settings.update", { type: "settings", id: "fees_limits" }, { fees: d.fees, limits: d.limits, reason: d.reason });
  return { ok: true };
});
