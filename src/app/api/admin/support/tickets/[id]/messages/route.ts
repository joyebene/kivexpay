import { Types } from "mongoose";
import { api, body } from "@/lib/utils/api";
import { messageSchema } from "@/lib/validation/schemas";
import { requireStaff } from "@/lib/auth/session";
import { SupportTicket } from "@/models/SupportTicket";
import { SupportMessage } from "@/models/SupportMessage";
import { User } from "@/models/User";
import { notify } from "@/lib/notifications/service";
import { notFound } from "@/lib/utils/errors";
import { audit } from "@/lib/security/audit";

export const POST = api(async (req, ctx) => {
  const { user: actor } = await requireStaff("support:manage");
  const { id } = await ctx.params;
  if (!Types.ObjectId.isValid(id)) throw notFound();
  const { body: text, internal } = await body(req, messageSchema);
  const t = await SupportTicket.findById(id);
  if (!t) throw notFound("Ticket not found");
  await SupportMessage.create({ ticket: t._id, author: actor._id, authorRole: "staff", body: text, internal: !!internal });
  if (!internal) {
    t.status = "waiting_for_customer"; t.lastMessageAt = new Date();
    if (!t.assignedTo) t.assignedTo = actor._id;
    await t.save();
    const customer = await User.findById(t.user).select("firstName");
    await notify({ userId: t.user, category: "support", title: `Reply on ${t.ticketNumber}`, message: "Our support team replied to your ticket.", link: "/dashboard/support", email: { template: "ticketReply", data: { name: customer?.firstName ?? "there", ticket: t.ticketNumber } } });
  }
  await audit(actor, internal ? "support.note" : "support.reply", { type: "ticket", id });
  return { ok: true };
});
