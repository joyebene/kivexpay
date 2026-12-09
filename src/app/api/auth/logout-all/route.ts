import { api } from "@/lib/utils/api";
import { destroyCurrentSession, requireAuth, revokeAllSessions } from "@/lib/auth/session";

export const POST = api(async () => {
  const { user } = await requireAuth();
  await revokeAllSessions(user._id);
  await destroyCurrentSession();
  return { ok: true };
});
