import { api, limit } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { issueVerificationEmail } from "@/services/auth-service";

export const POST = api(async (req) => {
  const { user } = await requireAuth();
  limit(req, "resend-verify", 3, 3600_000, String(user._id));
  await issueVerificationEmail(user._id);
  return { ok: true, message: "If your email is unverified, a new link has been sent." };
});
