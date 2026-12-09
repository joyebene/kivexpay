import type { Types } from "mongoose";
import { TwoFactorAuthentication, EmailOtp } from "@/models/TwoFactorAuthentication";
import { RecoveryCode } from "@/models/RecoveryCode";
import { decrypt, randomDigits, sha256 } from "./crypto";
import { currentStep, hashRecoveryCode, verifyTotp } from "./totp";
import { queueEmail } from "@/lib/email/send";
import { User } from "@/models/User";

/** Verify a TOTP / recovery code / email OTP for `userId`. Consumes recovery codes + OTPs. TOTP codes cannot be replayed. */
export async function verifySecondFactor(userId: Types.ObjectId, code: string, purpose = "step_up"): Promise<boolean> {
  const clean = code.trim();
  if (!clean) return false;
  const tfa = await TwoFactorAuthentication.findOne({ user: userId, enabled: true }).select("+secretEnc");
  if (tfa?.method === "totp" && tfa.secretEnc && /^\d{6}$/.test(clean)) {
    if (verifyTotp(clean, decrypt(tfa.secretEnc))) {
      const step = currentStep();
      const claimed = await TwoFactorAuthentication.updateOne({ _id: tfa._id, $or: [{ lastUsedStep: { $lt: step } }, { lastUsedStep: { $exists: false } }] }, { $set: { lastUsedStep: step } });
      return claimed.modifiedCount === 1;
    }
  }
  if (/^[A-Za-z0-9]{5}-?[A-Za-z0-9]{5}$/.test(clean)) {
    const normalized = clean.includes("-") ? clean : `${clean.slice(0, 5)}-${clean.slice(5)}`;
    const used = await RecoveryCode.updateOne({ user: userId, codeHash: hashRecoveryCode(normalized), usedAt: { $exists: false } }, { $set: { usedAt: new Date() } });
    if (used.modifiedCount === 1) return true;
  }
  if (/^\d{6}$/.test(clean)) return verifyEmailOtp(userId, clean, purpose);
  return false;
}

export async function sendEmailOtp(userId: Types.ObjectId, purpose: string, reasonText: string) {
  const user = await User.findById(userId);
  if (!user) return;
  const code = randomDigits(6);
  await EmailOtp.deleteMany({ user: userId, purpose });
  await EmailOtp.create({ user: userId, purpose, codeHash: sha256(`${userId}:${purpose}:${code}`), expiresAt: new Date(Date.now() + 10 * 60_000) });
  await queueEmail({ to: user.email, user: user._id, template: "otp", data: { name: user.firstName, code, purpose: reasonText } });
}

export async function verifyEmailOtp(userId: Types.ObjectId, code: string, purpose: string): Promise<boolean> {
  const otp = await EmailOtp.findOne({ user: userId, purpose, expiresAt: { $gt: new Date() } });
  if (!otp) return false;
  if (otp.attempts >= 5) return false;
  if (otp.codeHash !== sha256(`${userId}:${purpose}:${code}`)) {
    await EmailOtp.updateOne({ _id: otp._id }, { $inc: { attempts: 1 } });
    return false;
  }
  const del = await EmailOtp.deleteOne({ _id: otp._id });
  return del.deletedCount === 1;
}
