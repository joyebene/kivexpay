import { api } from "@/lib/utils/api";
import { destroyCurrentSession } from "@/lib/auth/session";

export const POST = api(async () => {
  await destroyCurrentSession();
  return { ok: true };
});
