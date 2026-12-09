import { Types } from "mongoose";
import { api } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { Notification } from "@/models/Notification";
import { notFound } from "@/lib/utils/errors";

export const DELETE = api(async (_req, ctx) => {
  const { user } = await requireAuth();
  const { id } = await ctx.params;
  if (!Types.ObjectId.isValid(id)) throw notFound();
  const r = await Notification.deleteOne({ _id: id, user: user._id });
  if (!r.deletedCount) throw notFound();
  return { ok: true };
});
