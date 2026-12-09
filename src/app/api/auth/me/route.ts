import { api } from "@/lib/utils/api";
import { getAuth } from "@/lib/auth/session";
import { unauthorized } from "@/lib/utils/errors";
import { Notification } from "@/models/Notification";

export const GET = api(async () => {
  const a = await getAuth();
  if (!a) throw unauthorized();
  const u = a.user;
  const unread = await Notification.countDocuments({ user: u._id, read: false });
  return { user: { id: u._id, customerId: u.customerId, accountId: u.accountId, username: u.username, firstName: u.firstName, lastName: u.lastName, email: u.email, emailVerified: u.emailVerified, role: u.role, status: u.status, kycStatus: u.kycStatus, twoFactorEnabled: u.twoFactorEnabled, twoFactorMethod: u.twoFactorMethod, country: u.country, phone: u.phone, address: u.address, createdAt: u.createdAt }, unreadNotifications: unread };
});
