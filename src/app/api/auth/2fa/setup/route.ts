import { z } from "zod";
import { api, body, limit } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { TwoFactorAuthentication } from "@/models/TwoFactorAuthentication";
import { generateTotpSecret, totpQrDataUrl, totpUri } from "@/lib/security/totp";
import { encrypt } from "@/lib/security/crypto";
import { sendEmailOtp } from "@/lib/security/step-up";
import { conflict } from "@/lib/utils/errors";

const schema = z.object({ method: z.enum(["totp", "email"]).default("totp") });

/** Begins 2FA enrolment. 2FA is not active until /verify confirms a real code. */
export const POST = api(async (req) => {
  const { user } = await requireAuth();
  limit(req, "2fa-setup", 10, 3600_000, String(user._id));
  const { method } = await body(req, schema);
  if (user.twoFactorEnabled) throw conflict("Two-factor authentication is already enabled", "already_enabled");
  if (method === "email") {
    await TwoFactorAuthentication.findOneAndUpdate({ user: user._id }, { $set: { method: "email", enabled: false }, $unset: { secretEnc: "" } }, { upsert: true });
    await sendEmailOtp(user._id, "2fa_enable", "turn on two-factor authentication");
    return { method: "email" };
  }
  const secret = generateTotpSecret();
  await TwoFactorAuthentication.findOneAndUpdate({ user: user._id }, { $set: { method: "totp", enabled: false, secretEnc: encrypt(secret) } }, { upsert: true });
  const uri = totpUri(user.email, secret);
  return { method: "totp", secret, otpauthUri: uri, qrDataUrl: await totpQrDataUrl(uri) };
});
