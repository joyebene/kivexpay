import { api, body, limit } from "@/lib/utils/api";
import { emailOnlySchema } from "@/lib/validation/schemas";
import { requestPasswordReset } from "@/services/auth-service";

export const POST = api(async (req) => {
  limit(req, "forgot", 5, 3600_000);
  const { email } = await body(req, emailOnlySchema);
  await requestPasswordReset(email);
  return { ok: true, message: "If an account exists for that email, a reset link has been sent." };
});
