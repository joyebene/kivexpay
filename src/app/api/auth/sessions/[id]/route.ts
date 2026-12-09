import { Types } from "mongoose";
import { api } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { Session } from "@/models/Session";
import { notFound } from "@/lib/utils/errors";

export const DELETE = api(async (_req, ctx) => {
  const { user } = await requireAuth();
  const { id } = await ctx.params;
  if (!Types.ObjectId.isValid(id)) throw notFound();
  const r = await Session.updateOne({ _id: id, user: user._id }, { $set: { revokedAt: new Date(), expiresAt: new Date() } });
  if (!r.matchedCount) throw notFound("Session not found");
  return { ok: true };
});
