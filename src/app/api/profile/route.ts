import { api, body } from "@/lib/utils/api";
import { profileSchema } from "@/lib/validation/schemas";
import { requireAuth } from "@/lib/auth/session";
import { User } from "@/models/User";
import { audit } from "@/lib/security/audit";

export const GET = api(async () => {
  const { user: u } = await requireAuth();
  return { profile: { firstName: u.firstName, lastName: u.lastName, email: u.email, phone: u.phone, country: u.country, address: u.address, username: u.username, accountId: u.accountId, customerId: u.customerId, kycStatus: u.kycStatus, createdAt: u.createdAt } };
});

/** Email and legal name changes are intentionally NOT allowed here (they require verified support/KYC flows). */
export const PATCH = api(async (req) => {
  const { user } = await requireAuth();
  const { phone, address, country } = await body(req, profileSchema);
  await User.updateOne({ _id: user._id }, { $set: { phone, address, country } });
  await audit({ _id: user._id, role: user.role }, "profile.update", { type: "user", id: String(user._id) });
  return { ok: true };
});
