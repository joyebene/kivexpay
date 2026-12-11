import { Types } from "mongoose";
import { User } from "@/models/User";
import { ensureAllWallets } from "@/lib/ledger/ledger";
import { EmailVerificationToken } from "@/models/EmailVerificationToken";
import { PasswordResetToken } from "@/models/PasswordResetToken";
import { NotificationPreference } from "@/models/NotificationPreference";
import { hashPassword, verifyPassword } from "@/lib/security/password";
import { randomToken, sha256 } from "@/lib/security/crypto";
import { newAccountId, newCustomerId } from "@/lib/security/ids";
import { queueEmail } from "@/lib/email/send";
import { notify } from "@/lib/notifications/service";
import { AppError, conflict, forbidden, badRequest } from "@/lib/utils/errors";
import { revokeAllSessions, type Client } from "@/lib/auth/session";

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

async function uniqueUsername(first: string, last: string) {
  const base = `${first}${last}`.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20) || "user";
  for (let i = 0; i < 8; i++) {
    const candidate = i === 0 ? base : `${base}${Math.floor(1000 + Math.random() * 9000)}`;
    if (!(await User.exists({ username: candidate }))) return candidate;
  }
  return `${base}${Date.now().toString(36)}`;
}

export type RegisterInput = {
  firstName: string; lastName: string; email: string; phone: string; country: string; address: string; dateOfBirth: string; password: string;
};

export async function registerUser(input: RegisterInput) {
  if (await User.exists({ email: input.email })) throw conflict("An account with this email already exists", "email_taken");
  const passwordHash = await hashPassword(input.password);
  const user = await User.create({
    customerId: newCustomerId(), accountId: newAccountId(), username: await uniqueUsername(input.firstName, input.lastName),
    firstName: input.firstName, lastName: input.lastName, email: input.email, phone: input.phone, country: input.country,
    address: input.address, dateOfBirth: new Date(input.dateOfBirth), passwordHash, acceptedTermsAt: new Date(),
  });
  await ensureAllWallets(user._id); // independent USD, GBP and EUR wallets, each starting at zero
  await NotificationPreference.create({ user: user._id });
  await issueVerificationEmail(user._id);
  await queueEmail({ to: user.email, user: user._id, template: "welcome", data: { name: user.firstName } });
  await notify({ userId: user._id, category: "account", title: "Welcome to KivexPay", message: "Your USD, GBP and EUR wallets are ready. Verify your email and complete identity verification to get started.", link: "/dashboard" });
  return user;
}

export async function issueVerificationEmail(userId: Types.ObjectId) {
  const user = await User.findById(userId);
  if (!user || user.emailVerified) return;
  await EmailVerificationToken.deleteMany({ user: userId });
  const token = randomToken(32);
  await EmailVerificationToken.create({ user: userId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 24 * 3600_000) });
  await queueEmail({ to: user.email, user: user._id, template: "verifyEmail", data: { name: user.firstName, token } });
}

export async function verifyEmailToken(token: string) {
  const rec = await EmailVerificationToken.findOneAndUpdate(
    { tokenHash: sha256(token), usedAt: { $exists: false }, expiresAt: { $gt: new Date() } },
    { $set: { usedAt: new Date() } },
  );
  if (!rec) throw badRequest("This verification link is invalid or has expired", "invalid_token");
  await User.updateOne({ _id: rec.user }, { $set: { emailVerified: true } });
  await notify({ userId: rec.user, category: "account", title: "Email verified", message: "Your email address has been verified." });
}

export type LoginResult = { user: InstanceType<typeof User>; needsChallenge: boolean; reason?: "two_factor" | "new_device" };

/** Validates credentials with lockout + constant-ish timing. Does NOT create the session. */
export async function checkCredentials(email: string, password: string, client: Client): Promise<InstanceType<typeof User>> {
  const user = await User.findOne({ email }).select("+passwordHash +knownDevices");
  if (!user) {
    await verifyPassword("$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$Z7oQ0m9k2xJpV3yq0Q9F0m8tq3m9e8xk9mQ0b0h6pOA", password); // equalise timing
    throw new AppError(401, "Invalid email or password", "invalid_credentials");
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new AppError(423, "Too many failed attempts. Your account is temporarily locked — try again later.", "locked");
  }
  const ok = await verifyPassword(user.passwordHash, password);
  if (!ok) {
    const attempts = user.failedLoginAttempts + 1;
    const update: Record<string, unknown> = { failedLoginAttempts: attempts };
    if (attempts >= MAX_FAILED) {
      update.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60_000);
      update.failedLoginAttempts = 0;
      await queueEmail({ to: user.email, user: user._id, template: "suspiciousLogin", data: { name: user.firstName, ip: client.ip } });
      await notify({ userId: user._id, category: "security", title: "Account temporarily locked", message: "Repeated failed sign-in attempts locked your account for 15 minutes." });
    }
    await User.updateOne({ _id: user._id }, { $set: update });
    throw new AppError(401, "Invalid email or password", "invalid_credentials");
  }
  if (user.status === "closed") throw forbidden("This account has been closed", "account_closed");
  await User.updateOne({ _id: user._id }, { $set: { failedLoginAttempts: 0 }, $unset: { lockedUntil: "" } });
  return user;
}

export function needsChallenge(user: InstanceType<typeof User>, deviceId: string): LoginResult["reason"] | null {
  if (user.twoFactorEnabled) return "two_factor";
  const known = user.knownDevices ?? [];
  if (user.lastLoginAt && !known.includes(deviceId)) return "new_device";
  return null;
}

export async function completeLogin(user: InstanceType<typeof User>, deviceId: string, client: Client, opts: { newDeviceAlert: boolean }) {
  const isNew = !(user.knownDevices ?? []).includes(deviceId);
  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() }, $addToSet: { knownDevices: deviceId } });
  if (isNew && opts.newDeviceAlert && user.lastLoginAt) {
    await queueEmail({ to: user.email, user: user._id, template: "newDevice", data: { name: user.firstName, device: client.userAgent.slice(0, 80), ip: client.ip, time: new Date().toUTCString() } });
    await notify({ userId: user._id, category: "security", title: "New device sign-in", message: `Sign-in from a new device (${client.ip}).` });
  }
}

export async function requestPasswordReset(email: string) {
  const user = await User.findOne({ email });
  if (!user || user.status === "closed") return; // never reveal whether the email exists
  await PasswordResetToken.deleteMany({ user: user._id });
  const token = randomToken(32);
  await PasswordResetToken.create({ user: user._id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 3600_000) });
  await queueEmail({ to: user.email, user: user._id, template: "passwordReset", data: { name: user.firstName, token } });
}

export async function resetPassword(token: string, newPassword: string) {
  const rec = await PasswordResetToken.findOneAndUpdate(
    { tokenHash: sha256(token), usedAt: { $exists: false }, expiresAt: { $gt: new Date() } },
    { $set: { usedAt: new Date() } },
  );
  if (!rec) throw badRequest("This reset link is invalid or has expired", "invalid_token");
  const user = await User.findById(rec.user);
  if (!user) throw badRequest("This reset link is invalid or has expired", "invalid_token");
  await User.updateOne({ _id: user._id }, { $set: { passwordHash: await hashPassword(newPassword), failedLoginAttempts: 0 }, $unset: { lockedUntil: "" }, $inc: { tokenVersion: 1 } });
  await revokeAllSessions(user._id);
  await queueEmail({ to: user.email, user: user._id, template: "passwordChanged", data: { name: user.firstName } });
  await notify({ userId: user._id, category: "security", title: "Password reset", message: "Your password was reset and all devices were signed out." });
}

export async function changePassword(userId: Types.ObjectId, currentPassword: string, newPassword: string, keepSessionId?: Types.ObjectId) {
  const user = await User.findById(userId).select("+passwordHash");
  if (!user || !(await verifyPassword(user.passwordHash, currentPassword))) throw new AppError(401, "Current password is incorrect", "invalid_credentials");
  await User.updateOne({ _id: userId }, { $set: { passwordHash: await hashPassword(newPassword) }, $inc: { tokenVersion: 1 } });
  await revokeAllSessions(userId, keepSessionId);
  await queueEmail({ to: user.email, user: user._id, template: "passwordChanged", data: { name: user.firstName } });
  await notify({ userId, category: "security", title: "Password changed", message: "Your password was changed and other devices were signed out." });
}
