import { api, escapeRegex, pageParams } from "@/lib/utils/api";
import { requireStaff } from "@/lib/auth/session";
import { User, ROLES } from "@/models/User";

export const GET = api(async (req) => {
  await requireStaff("users:read");
  const { page, pageSize, skip, sp } = pageParams(req);
  const f: Record<string, unknown> = {};
  const q = sp.get("q")?.trim();
  if (q) { const re = new RegExp(escapeRegex(q), "i"); f.$or = [{ email: re }, { username: re }, { firstName: re }, { lastName: re }, { accountId: re }, { customerId: re }]; }
  const status = sp.get("status"); if (status && ["active", "restricted", "suspended", "closed"].includes(status)) f.status = status;
  const kyc = sp.get("kyc"); if (kyc && ["not_started", "pending", "under_review", "verified", "rejected", "requires_info"].includes(kyc)) f.kycStatus = kyc;
  const role = sp.get("role"); if (role && (ROLES as readonly string[]).includes(role)) f.role = role;
  const [users, total] = await Promise.all([User.find(f).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean(), User.countDocuments(f)]);
  return { users: users.map((u) => ({ id: u._id, customerId: u.customerId, accountId: u.accountId, username: u.username, name: `${u.firstName} ${u.lastName}`, email: u.email, role: u.role, status: u.status, kycStatus: u.kycStatus, emailVerified: u.emailVerified, twoFactorEnabled: u.twoFactorEnabled, country: u.country, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt })), total, page, pageSize };
});
