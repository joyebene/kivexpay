import { api, limit } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { searchUsers } from "@/services/admin-wallet-service";

export const GET = api(async (req) => {
  const { user: actor } = await requireStaff("wallets:read");
  limit(req, "admin-user-search", 120, 3600_000, String(actor._id));
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return { users: await searchUsers(q.slice(0, 100)) };
});
