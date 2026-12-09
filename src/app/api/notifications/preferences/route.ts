import { api, body } from "@/lib/utils/api";
import { preferencesSchema } from "@/lib/validation/schemas";
import { requireAuth } from "@/lib/auth/session";
import { NotificationPreference } from "@/models/NotificationPreference";

export const GET = api(async () => {
  const { user } = await requireAuth();
  const p = await NotificationPreference.findOne({ user: user._id }).lean();
  const d = { email: true, inApp: true };
  return { preferences: { funding: p?.funding ?? d, transfers: p?.transfers ?? d, kyc: p?.kyc ?? d, system: p?.system ?? d, support: p?.support ?? d }, mandatory: ["security", "account"] };
});

export const PUT = api(async (req) => {
  const { user } = await requireAuth();
  const prefs = await body(req, preferencesSchema);
  await NotificationPreference.findOneAndUpdate({ user: user._id }, { $set: prefs }, { upsert: true });
  return { ok: true };
});
