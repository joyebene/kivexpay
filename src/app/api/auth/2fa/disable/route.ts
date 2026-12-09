import { api, body, limit } from "@/lib/utils/api";
import { disable2faSchema } from "@/lib/validation/schemas";
import { requireAuth } from "@/lib/auth/session";
import { TwoFactorAuthentication } from "@/models/TwoFactorAuthentication";
import { RecoveryCode } from "@/models/RecoveryCode";
import { User } from "@/models/User";
import { verifyPassword } from "@/lib/security/password";
import { verifySecondFactor } from "@/lib/security/step-up";
import { AppError, forbidden } from "@/lib/utils/errors";
import { notify } from "@/lib/notifications/service";
import { isStaff } from "@/lib/auth/rbac";

export const POST = api(async (req) => {
  const { user } = await requireAuth();
  limit(req, "2fa-disable", 5, 3600_000, String(user._id));
  const { password, code } = await body(req, disable2faSchema);
  if (isStaff(user.role)) throw forbidden("Staff accounts must keep two-factor authentication enabled", "staff_2fa_required");
  const full = await User.findById(user._id).select("+passwordHash");
  if (!full || !(await verifyPassword(full.passwordHash, password))) throw new AppError(401, "Password is incorrect", "invalid_credentials");
  if (!(await verifySecondFactor(user._id, code))) throw new AppError(403, "Verification code is invalid", "step_up_invalid");
  await TwoFactorAuthentication.deleteOne({ user: user._id });
  await RecoveryCode.deleteMany({ user: user._id });
  await User.updateOne({ _id: user._id }, { $set: { twoFactorEnabled: false, twoFactorMethod: null } });
  await notify({ userId: user._id, category: "security", title: "Two-factor authentication disabled", message: "2FA was turned off on your account.", email: { template: "twoFaDisabled", data: { name: user.firstName } } });
  return { ok: true };
});
