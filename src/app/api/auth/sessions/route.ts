import { api } from "@/lib/utils/api";
import { requireAuth } from "@/lib/auth/session";
import { Session } from "@/models/Session";

export const GET = api(async () => {
  const { user, session } = await requireAuth();
  const sessions = await Session.find({ user: user._id, revokedAt: { $exists: false }, expiresAt: { $gt: new Date() }, verified: true }).sort({ lastActiveAt: -1 }).lean();
  return { sessions: sessions.map((s) => ({ id: s._id, ip: s.ip, userAgent: s.userAgent, createdAt: s.createdAt, lastActiveAt: s.lastActiveAt, current: String(s._id) === String(session._id) })) };
});
