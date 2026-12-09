import { api, limit } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { sendEmailOtp } from "@/lib/security/step-up";

/** Sends an emailed one-time code for users who have no authenticator app but need to confirm a sensitive action. */
export const POST = api(async (req) => {
  const { user } = await requireAuth();
  limit(req, "step-up", 5, 3600_000, String(user._id));
  await sendEmailOtp(user._id, "step_up", "confirm a sensitive action");
  return { ok: true };
});
