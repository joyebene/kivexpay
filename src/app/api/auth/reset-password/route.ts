import { api, body, limit } from "@/lib/utils/api";
import { resetPasswordSchema } from "@/lib/validation/schemas";
import { resetPassword } from "@/services/auth-service";

export const POST = api(async (req) => {
  limit(req, "reset", 10, 3600_000);
  const { token, password } = await body(req, resetPasswordSchema);
  await resetPassword(token, password);
  return { ok: true };
});
