import { z } from "zod";
import type { Types } from "mongoose";
import { verifySecondFactor } from "@/lib/security/step-up";
import { AppError } from "@/lib/utils/errors";

export const sensitiveSchema = z.object({ confirm: z.literal(true, { error: "Explicit confirmation required" }), verificationCode: z.string().trim().min(6).max(12), reason: z.string().trim().min(10).max(500) });

/** Sensitive admin operations require explicit confirmation + a fresh second factor + a written reason. */
export async function requireSensitiveConfirmation(actorId: Types.ObjectId, code: string) {
  if (!(await verifySecondFactor(actorId, code, "admin_sensitive"))) throw new AppError(403, "Verification code is invalid or expired", "step_up_invalid");
}
