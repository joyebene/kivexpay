import { api, body, limit } from "@/lib/utils/api";
import { registerSchema } from "@/lib/validation/schemas";
import { registerUser } from "@/services/auth-service";

export const POST = api(async (req) => {
  limit(req, "register", 10, 3600_000);
  const { confirmPassword: _c, acceptTerms: _a, ...data } = await body(req, registerSchema);
  void _c; void _a;
  const user = await registerUser(data);
  // Same response shape whether or not extra checks ran; user must verify email before restricted operations.
  return { ok: true, message: "Account created. Check your email to verify your address.", username: user.username };
});
