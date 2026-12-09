import { api, body, limit } from "@/lib/utils/api";
import { tokenSchema } from "@/lib/validation/schemas";
import { verifyEmailToken } from "@/services/auth-service";

export const POST = api(async (req) => {
  limit(req, "verify-email", 20, 3600_000);
  const { token } = await body(req, tokenSchema);
  await verifyEmailToken(token);
  return { ok: true };
});
