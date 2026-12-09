import { Types } from "mongoose";
import { api } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { Transaction } from "@/models/Transaction";
import { serializeTransactions } from "@/services/queries";
import { notFound } from "@/lib/utils/errors";

export const GET = api(async (_req, ctx) => {
  const { user } = await requireAuth();
  const { id } = await ctx.params;
  const q = Types.ObjectId.isValid(id) ? { $or: [{ _id: id }, { reference: id }] } : { reference: id };
  const tx = await Transaction.findOne({ $and: [q, { type: "transfer", $or: [{ sender: user._id }, { recipient: user._id }] }] }).lean();
  if (!tx) throw notFound("Transfer not found");
  const [t] = await serializeTransactions([tx as never], user._id);
  return { transfer: t };
});
