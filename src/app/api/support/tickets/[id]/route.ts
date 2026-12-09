import { Types } from "mongoose";
import { api } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { SupportTicket } from "@/models/SupportTicket";
import { SupportMessage } from "@/models/SupportMessage";
import { notFound } from "@/lib/utils/errors";

export const GET = api(async (_req, ctx) => {
  const { user } = await requireAuth();
  const { id } = await ctx.params;
  if (!Types.ObjectId.isValid(id)) throw notFound();
  const t = await SupportTicket.findOne({ _id: id, user: user._id }).lean();
  if (!t) throw notFound("Ticket not found");
  const msgs = await SupportMessage.find({ ticket: t._id, internal: false }).sort({ createdAt: 1 }).lean();
  return { ticket: { id: t._id, ticketNumber: t.ticketNumber, subject: t.subject, category: t.category, status: t.status, priority: t.priority, createdAt: t.createdAt }, messages: msgs.map((m) => ({ id: m._id, authorRole: m.authorRole, body: m.body, createdAt: m.createdAt })) };
});
