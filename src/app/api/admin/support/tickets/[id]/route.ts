import { Types } from "mongoose";
import { z } from "zod";
import { api, body } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { SupportTicket, TICKET_PRIORITIES, TICKET_STATUSES } from "@/models/SupportTicket";
import { SupportMessage } from "@/models/SupportMessage";
import { User } from "@/models/User";
import { audit } from "@/lib/security/audit";
import { notFound, badRequest } from "@/lib/utils/errors";

export const GET = api(async (_req, ctx) => {
  await requireStaff("support:read");
  const { id } = await ctx.params;
  if (!Types.ObjectId.isValid(id)) throw notFound();
  const t = await SupportTicket.findById(id).populate("user", "email firstName lastName accountId").lean();
  if (!t) throw notFound("Ticket not found");
  const msgs = await SupportMessage.find({ ticket: t._id }).sort({ createdAt: 1 }).lean();
  const u = t.user as unknown as { email: string; firstName: string; lastName: string; accountId: string };
  return { ticket: { id: t._id, ticketNumber: t.ticketNumber, subject: t.subject, category: t.category, status: t.status, priority: t.priority, assignedTo: t.assignedTo, customer: `${u.firstName} ${u.lastName}`, email: u.email, accountId: u.accountId }, messages: msgs.map((m) => ({ id: m._id, authorRole: m.authorRole, body: m.body, internal: m.internal, createdAt: m.createdAt })) };
});

const schema = z.object({ status: z.enum(TICKET_STATUSES).optional(), priority: z.enum(TICKET_PRIORITIES).optional(), assignToMe: z.boolean().optional(), assignedToEmail: z.string().email().optional() });

export const PATCH = api(async (req, ctx) => {
  const { user: actor } = await requireStaff("support:manage");
  const { id } = await ctx.params;
  if (!Types.ObjectId.isValid(id)) throw notFound();
  const d = await body(req, schema);
  const set: Record<string, unknown> = {};
  if (d.status) set.status = d.status;
  if (d.priority) set.priority = d.priority;
  if (d.assignToMe) set.assignedTo = actor._id;
  if (d.assignedToEmail) {
    const staff = await User.findOne({ email: d.assignedToEmail.toLowerCase(), role: { $ne: "customer" } });
    if (!staff) throw badRequest("No staff member with that email");
    set.assignedTo = staff._id;
  }
  const t = await SupportTicket.findByIdAndUpdate(id, { $set: set });
  if (!t) throw notFound("Ticket not found");
  await audit(actor, "support.ticket.update", { type: "ticket", id }, set);
  return { ok: true };
});
