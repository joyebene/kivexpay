import { api, body, limit } from "@/lib/utils/api";
import { codeSchema } from "@/lib/validation/schemas";
import { requireAuth } from "@/lib/auth/session";
import { RecoveryCode } from "@/models/RecoveryCode";
import { generateRecoveryCodes } from "@/lib/security/totp";
import { verifySecondFactor } from "@/lib/security/step-up";
import { AppError, badRequest } from "@/lib/utils/errors";
import { notify } from "@/lib/notifications/service";

/** GET-like status via POST is avoided; this regenerates recovery codes after a second-factor check. */
export const POST = api(async (req) => {
  const { user } = await requireAuth();
  limit(req, "2fa-recovery", 5, 3600_000, String(user._id));
  if (!user.twoFactorEnabled) throw badRequest("Enable two-factor authentication first");
  const { code } = await body(req, codeSchema);
  if (!(await verifySecondFactor(user._id, code))) throw new AppError(403, "Verification code is invalid", "step_up_invalid");
  const { codes, hashes } = generateRecoveryCodes();
  await RecoveryCode.deleteMany({ user: user._id });
  await RecoveryCode.insertMany(hashes.map((codeHash) => ({ user: user._id, codeHash })));
  await notify({ userId: user._id, category: "security", title: "Recovery codes regenerated", message: "New 2FA recovery codes were issued; old codes no longer work.", email: { template: "recoveryRegenerated", data: { name: user.firstName } } });
  return { ok: true, recoveryCodes: codes };
});

export const GET = api(async () => {
  const { user } = await requireAuth();
  const remaining = await RecoveryCode.countDocuments({ user: user._id, usedAt: { $exists: false } });
  return { twoFactorEnabled: user.twoFactorEnabled, method: user.twoFactorMethod, recoveryCodesRemaining: remaining };
});
