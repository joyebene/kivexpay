import { cookies, headers } from "next/headers";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db/connect";
import { Session } from "@/models/Session";
import { User } from "@/models/User";
import { randomToken, sha256 } from "@/lib/security/crypto";
import { newDeviceId } from "@/lib/security/ids";
import { unauthorized, forbidden } from "@/lib/utils/errors";
import { can, isStaff, type Permission } from "./rbac";

export const SESSION_COOKIE = "kx_session";
export const DEVICE_COOKIE = "kx_device";
const SESSION_DAYS = 7;
const secure = () => process.env.NODE_ENV === "production";

export type Client = { ip: string; userAgent: string };
export async function clientInfo(): Promise<Client> {
  const h = await headers();
  return { ip: (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim(), userAgent: h.get("user-agent") ?? "unknown" };
}

export async function getDeviceId(): Promise<{ deviceId: string; isNewCookie: boolean }> {
  const jar = await cookies();
  const existing = jar.get(DEVICE_COOKIE)?.value;
  if (existing && /^[a-f0-9]{32}$/.test(existing)) return { deviceId: existing, isNewCookie: false };
  const deviceId = newDeviceId();
  jar.set(DEVICE_COOKIE, deviceId, { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return { deviceId, isNewCookie: true };
}

export async function createSession(userId: Types.ObjectId, opts: { verified: boolean; deviceId: string; client: Client }) {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await Session.create({ user: userId, tokenHash: sha256(token), deviceId: opts.deviceId, userAgent: opts.client.userAgent.slice(0, 300), ip: opts.client.ip, verified: opts.verified, expiresAt });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, { httpOnly: true, secure: secure(), sameSite: "strict", path: "/", expires: expiresAt });
  return token;
}

export async function destroyCurrentSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await Session.updateOne({ tokenHash: sha256(token) }, { $set: { revokedAt: new Date(), expiresAt: new Date() } });
  jar.delete(SESSION_COOKIE);
}

export async function revokeAllSessions(userId: Types.ObjectId, exceptSessionId?: Types.ObjectId) {
  const filter: Record<string, unknown> = { user: userId, revokedAt: { $exists: false } };
  if (exceptSessionId) filter._id = { $ne: exceptSessionId };
  await Session.updateMany(filter, { $set: { revokedAt: new Date(), expiresAt: new Date() } });
}

/** Returns the authenticated session+user, or null. `allowPending` lets 2FA challenge routes see unverified sessions. */
export async function getAuth(opts: { allowPending?: boolean } = {}) {
  await connectDB();
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await Session.findOne({ tokenHash: sha256(token), revokedAt: { $exists: false }, expiresAt: { $gt: new Date() } });
  if (!session) return null;
  if (!session.verified && !opts.allowPending) return null;
  const user = await User.findById(session.user);
  if (!user || user.status === "closed") return null;
  if (Date.now() - session.lastActiveAt.getTime() > 60_000) {
    await Session.updateOne({ _id: session._id }, { $set: { lastActiveAt: new Date() } });
  }
  return { session, user };
}

export async function requireAuth() {
  const a = await getAuth();
  if (!a) throw unauthorized();
  return a;
}

/** Restricted financial operations need a verified email and an active account. */
export async function requireFinancialAccess() {
  const a = await requireAuth();
  if (!a.user.emailVerified) throw forbidden("Please verify your email address first", "email_unverified");
  if (a.user.status === "suspended") throw forbidden("Your account is suspended. Contact support.", "account_suspended");
  return a;
}

export async function requireStaff(permission: Permission) {
  const a = await requireAuth();
  if (!isStaff(a.user.role) || !can(a.user.role, permission)) throw forbidden();
  // Staff must have 2FA enabled to use admin features.
  if (!a.user.twoFactorEnabled) throw forbidden("Two-factor authentication must be enabled for staff accounts", "staff_2fa_required");
  return a;
}
