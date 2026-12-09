import { api } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { Notification } from "@/models/Notification";

export const PATCH = api(async () => {
  const { user } = await requireAuth();
  const r = await Notification.updateMany({ user: user._id, read: false }, { $set: { read: true, readAt: new Date() } });
  return { ok: true, updated: r.modifiedCount };
});
