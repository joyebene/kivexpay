import { api, body, limit } from "@/lib/utils/api";
import { changePasswordSchema } from "@/lib/validation/schemas";
import { requireAuth } from "@/lib/auth/session";
import { changePassword } from "@/services/auth-service";
import { verifySecondFactor } from "@/lib/security/step-up";
import { AppError } from "@/lib/utils/errors";

export const POST = api(async (req) => {
  const { user, session } = await requireAuth();
  limit(req, "change-pw", 5, 3600_000, String(user._id));
  const { currentPassword, newPassword, verificationCode } = await body(req, changePasswordSchema);
  if (user.twoFactorEnabled) {
    if (!verificationCode) throw new AppError(403, "Enter your 2FA code to change your password", "step_up_required");
    if (!(await verifySecondFactor(user._id, verificationCode))) throw new AppError(403, "Verification code is invalid", "step_up_invalid");
  }
  await changePassword(user._id, currentPassword, newPassword, session._id);
  return { ok: true };
});
