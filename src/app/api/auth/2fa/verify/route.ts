import { api, body, limit } from "@/lib/utils/api";
import { codeSchema } from "@/lib/validation/schemas";
import { requireAuth } from "@/lib/auth/session";
import { TwoFactorAuthentication } from "@/models/TwoFactorAuthentication";
import { RecoveryCode } from "@/models/RecoveryCode";
import { User } from "@/models/User";
import { decrypt } from "@/lib/security/crypto";
import { currentStep, generateRecoveryCodes, verifyTotp } from "@/lib/security/totp";
import { verifyEmailOtp } from "@/lib/security/step-up";
import { AppError, badRequest } from "@/lib/utils/errors";
import { notify } from "@/lib/notifications/service";

/** Confirms enrolment with a valid code, turns 2FA on, and returns one-time recovery codes (shown once). */
export const POST = api(async (req) => {
  const { user } = await requireAuth();
  limit(req, "2fa-verify", 10, 15 * 60_000, String(user._id));
  const { code } = await body(req, codeSchema);
  const tfa = await TwoFactorAuthentication.findOne({ user: user._id }).select("+secretEnc");
  if (!tfa) throw badRequest("Start two-factor setup first");
  if (tfa.enabled) throw badRequest("Two-factor authentication is already enabled");
  const ok = tfa.method === "totp" ? !!tfa.secretEnc && verifyTotp(code, decrypt(tfa.secretEnc)) : await verifyEmailOtp(user._id, code, "2fa_enable");
  if (!ok) throw new AppError(400, "That code is not valid", "invalid_code");

  await TwoFactorAuthentication.updateOne({ _id: tfa._id }, { $set: { enabled: true, enabledAt: new Date(), ...(tfa.method === "totp" ? { lastUsedStep: currentStep() } : {}) } });
  await User.updateOne({ _id: user._id }, { $set: { twoFactorEnabled: true, twoFactorMethod: tfa.method } });
  const { codes, hashes } = generateRecoveryCodes();
  await RecoveryCode.deleteMany({ user: user._id });
  await RecoveryCode.insertMany(hashes.map((codeHash) => ({ user: user._id, codeHash })));
  await notify({ userId: user._id, category: "security", title: "Two-factor authentication enabled", message: "2FA is now protecting your account.", email: { template: "twoFaEnabled", data: { name: user.firstName } } });
  return { ok: true, recoveryCodes: codes };
});
