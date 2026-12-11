import { Types } from "mongoose";
import { api } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { walletsForUser } from "@/services/admin-wallet-service";
import { notFound } from "@/lib/utils/errors";

export const GET = api(async (_req, ctx) => {
  await requireStaff("wallets:read");
  const { id } = await ctx.params;
  if (!Types.ObjectId.isValid(id)) throw notFound();
  return await walletsForUser(id);
});
