import { api, body, limit } from "@/lib/utils/api";
import { codeSchema } from "@/lib/validation/schemas";
import { getAuth, getDeviceId, clientInfo } from "@/lib/auth/session";
import { verifySecondFactor } from "@/lib/security/step-up";
import { Session } from "@/models/Session";
import { completeLogin } from "@/services/auth-service";
import { AppError, unauthorized } from "@/lib/utils/errors";
import { User } from "@/models/User";

/** Completes a pending login (2FA or new-device challenge). */
export const POST = api(async (req) => {
  const a = await getAuth({ allowPending: true });
  if (!a) throw unauthorized();
  limit(req, "challenge", 10, 15 * 60_000, String(a.user._id));
  const { code } = await body(req, codeSchema);
  if (a.session.verified) return { ok: true };
  const ok = await verifySecondFactor(a.user._id, code, "login");
  if (!ok) throw new AppError(401, "Invalid or expired code", "invalid_code");
  await Session.updateOne({ _id: a.session._id }, { $set: { verified: true } });
  const { deviceId } = await getDeviceId();
  const user = await User.findById(a.user._id).select("+knownDevices");
  if (user) await completeLogin(user, deviceId, await clientInfo(), { newDeviceAlert: false });
  return { ok: true, role: a.user.role };
});
