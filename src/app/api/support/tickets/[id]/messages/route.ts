import { Types } from "mongoose";
import { api, body, limit } from "@/lib/utils/api";
import { messageSchema } from "@/lib/validation/schemas";
import { requireAuth } from "@/lib/auth/session";
import { SupportTicket } from "@/models/SupportTicket";
import { SupportMessage } from "@/models/SupportMessage";
import { conflict, notFound } from "@/lib/utils/errors";

export const POST = api(async (req, ctx) => {
  const { user } = await requireAuth();
  limit(req, "ticket-msg", 30, 3600_000, String(user._id));
  const { id } = await ctx.params;
  if (!Types.ObjectId.isValid(id)) throw notFound();
  const { body: text } = await body(req, messageSchema);
  const t = await SupportTicket.findOne({ _id: id, user: user._id });
  if (!t) throw notFound("Ticket not found");
  if (t.status === "closed") throw conflict("This ticket is closed. Please open a new one.", "ticket_closed");
  const m = await SupportMessage.create({ ticket: t._id, author: user._id, authorRole: "customer", body: text });
  t.status = "open"; t.lastMessageAt = new Date();
  await t.save();
  return { message: { id: m._id, body: m.body, createdAt: m.createdAt } };
});
