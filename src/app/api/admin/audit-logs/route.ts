import { api, escapeRegex, pageParams } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { AdminAuditLog } from "@/models/AdminAuditLog";

export const GET = api(async (req) => {
  await requireStaff("audit:read");
  const { page, pageSize, skip, sp } = pageParams(req);
  const f: Record<string, unknown> = {};
  const q = sp.get("action")?.trim(); if (q) f.action = new RegExp(escapeRegex(q), "i");
  const [logs, total] = await Promise.all([AdminAuditLog.find(f).sort({ createdAt: -1 }).skip(skip).limit(pageSize).populate("actor", "email").lean(), AdminAuditLog.countDocuments(f)]);
  return { logs: logs.map((l) => ({ id: l._id, actor: (l.actor as unknown as { email: string })?.email ?? "system", actorRole: l.actorRole, action: l.action, targetType: l.targetType, targetId: l.targetId, details: l.details, ip: l.ip, createdAt: l.createdAt })), total, page, pageSize };
});
