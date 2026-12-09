import { api, body, limit } from "@/lib/utils/api";
import { loginSchema } from "@/lib/validation/schemas";
import { checkCredentials, completeLogin, needsChallenge } from "@/services/auth-service";
import { clientInfo, createSession, getDeviceId } from "@/lib/auth/session";
import { sendEmailOtp } from "@/lib/security/step-up";

export const POST = api(async (req) => {
  const { email, password } = await body(req, loginSchema);
  limit(req, "login-ip", 20, 15 * 60_000);
  limit(req, "login-email", 8, 15 * 60_000, email);
  const client = await clientInfo();
  const { deviceId } = await getDeviceId();
  const user = await checkCredentials(email, password, client);
  const reason = needsChallenge(user, deviceId);
  if (!reason) {
    await createSession(user._id, { verified: true, deviceId, client });
    await completeLogin(user, deviceId, client, { newDeviceAlert: true });
    return { ok: true, challenge: false, role: user.role };
  }
  await createSession(user._id, { verified: false, deviceId, client });
  const method = user.twoFactorEnabled && user.twoFactorMethod === "totp" ? "totp" : "email";
  if (method === "email") await sendEmailOtp(user._id, "login", "finish signing in to KivexPay");
  return { ok: true, challenge: true, reason, method, recoveryAllowed: user.twoFactorEnabled && method === "totp" };
});
