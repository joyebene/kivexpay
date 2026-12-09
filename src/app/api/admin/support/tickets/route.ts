import { api, pageParams } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { SupportTicket, TICKET_STATUSES, TICKET_PRIORITIES } from "@/models/SupportTicket";

export const GET = api(async (req) => {
  await requireStaff("support:read");
  const { page, pageSize, skip, sp } = pageParams(req);
  const f: Record<string, unknown> = {};
  const s = sp.get("status"); if (s && (TICKET_STATUSES as readonly string[]).includes(s)) f.status = s;
  const p = sp.get("priority"); if (p && (TICKET_PRIORITIES as readonly string[]).includes(p)) f.priority = p;
  const [items, total] = await Promise.all([SupportTicket.find(f).sort({ lastMessageAt: -1 }).skip(skip).limit(pageSize).populate("user", "email firstName lastName").populate("assignedTo", "email").lean(), SupportTicket.countDocuments(f)]);
  return { tickets: items.map((t) => { const u = t.user as unknown as { email: string; firstName: string; lastName: string }; return { id: t._id, ticketNumber: t.ticketNumber, subject: t.subject, category: t.category, status: t.status, priority: t.priority, customer: u ? `${u.firstName} ${u.lastName}` : "-", email: u?.email, assignedTo: (t.assignedTo as unknown as { email: string } | null)?.email, lastMessageAt: t.lastMessageAt }; }), total, page, pageSize };
});
