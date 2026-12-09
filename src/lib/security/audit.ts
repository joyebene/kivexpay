import type { Types } from "mongoose";
import { AdminAuditLog } from "@/models/AdminAuditLog";
import { clientInfo } from "@/lib/auth/session";
import type { Role } from "@/models/User";

export async function audit(actor: { _id: Types.ObjectId; role: Role } | null, action: string, target?: { type: string; id: string }, details?: Record<string, unknown>) {
  let client = { ip: "system", userAgent: "system" };
  try { client = await clientInfo(); } catch { /* outside request context (scripts/tests) */ }
  await AdminAuditLog.create({ actor: actor?._id, actorRole: actor?.role, action, targetType: target?.type, targetId: target?.id, details, ip: client.ip, userAgent: client.userAgent });
}
