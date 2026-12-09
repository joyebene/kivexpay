import { api, body, limit, pageParams } from "@/lib/utils/api";
import { ticketSchema } from "@/lib/validation/schemas";
import { requireAuth } from "@/lib/auth/session";
import { SupportTicket } from "@/models/SupportTicket";
import { SupportMessage } from "@/models/SupportMessage";
import { Transaction } from "@/models/Transaction";
import { newTicketNumber } from "@/lib/security/ids";
import { notify } from "@/lib/notifications/service";

const URGENT = ["unauthorized_transaction", "account_compromise", "fraud"];

export const POST = api(async (req) => {
  const { user } = await requireAuth();
  limit(req, "ticket", 10, 3600_000, String(user._id));
  const data = await body(req, ticketSchema);
  const related = data.relatedReference ? await Transaction.findOne({ reference: data.relatedReference, $or: [{ sender: user._id }, { recipient: user._id }] }).select("_id") : null;
  const ticket = await SupportTicket.create({ ticketNumber: newTicketNumber(), user: user._id, subject: data.subject, category: data.category, priority: URGENT.includes(data.category) ? "urgent" : "medium", relatedTransaction: related?._id });
  await SupportMessage.create({ ticket: ticket._id, author: user._id, authorRole: "customer", body: data.message });
  await notify({ userId: user._id, category: "support", title: `Ticket ${ticket.ticketNumber} created`, message: "Our team will respond as soon as possible.", link: "/dashboard/support" });
  return { ticket: { id: ticket._id, ticketNumber: ticket.ticketNumber, status: ticket.status } };
});

export const GET = api(async (req) => {
  const { user } = await requireAuth();
  const { page, pageSize, skip } = pageParams(req);
  const [items, total] = await Promise.all([SupportTicket.find({ user: user._id }).sort({ lastMessageAt: -1 }).skip(skip).limit(pageSize).lean(), SupportTicket.countDocuments({ user: user._id })]);
  return { tickets: items.map((t) => ({ id: t._id, ticketNumber: t.ticketNumber, subject: t.subject, category: t.category, status: t.status, priority: t.priority, lastMessageAt: t.lastMessageAt, createdAt: t.createdAt })), total, page, pageSize };
});
