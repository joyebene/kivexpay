import { describe, expect, it } from "vitest";
import { User } from "@/models/User";
import { Wallet } from "@/models/Wallet";
import { EmailVerificationToken } from "@/models/EmailVerificationToken";
import { PasswordResetToken } from "@/models/PasswordResetToken";
import { Session } from "@/models/Session";
import { EmailLog } from "@/models/EmailLog";
import { Notification } from "@/models/Notification";
import { checkCredentials, issueVerificationEmail, registerUser, requestPasswordReset, resetPassword, verifyEmailToken, changePassword } from "@/services/auth-service";
import { hashPassword, verifyPassword } from "@/lib/security/password";
import { registerSchema } from "@/lib/validation/schemas";
import { sha256 } from "@/lib/security/crypto";
import { makeUser } from "./helpers";
import { Types } from "mongoose";

const client = { ip: "1.2.3.4", userAgent: "vitest" };
const input = { firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", phone: "+15551234567", country: "United States", address: "10 Analytical St", dateOfBirth: "1990-01-01", password: "CorrectHorse9" };

describe("registration", () => {
  it("creates user, unique ids, USD wallet, welcome email and notification", async () => {
    const u = await registerUser(input);
    expect(u.customerId).toMatch(/^CUS-/);
    expect(u.accountId).toMatch(/^KVX\d{10}$/);
    expect(u.username).toBe("adalovelace");
    expect(u.emailVerified).toBe(false);
    const w = await Wallet.findOne({ user: u._id, currency: "USD" });
    expect(w?.currency).toBe("USD");
    const emails = await EmailLog.find({ to: input.email });
    expect(emails.map((e) => e.template).sort()).toEqual(["verifyEmail", "welcome"]);
    expect(await Notification.countDocuments({ user: u._id })).toBe(1);
  });
  it("rejects duplicate email and stores only an Argon2id hash", async () => {
    await registerUser(input);
    await expect(registerUser(input)).rejects.toMatchObject({ code: "email_taken" });
    const u = await User.findOne({ email: input.email }).select("+passwordHash");
    expect(u!.passwordHash.startsWith("$argon2id$")).toBe(true);
    expect(u!.passwordHash).not.toContain("CorrectHorse9");
  });
  it("generates unique usernames for colliding names", async () => {
    const a = await registerUser(input);
    const b = await registerUser({ ...input, email: "ada2@example.com" });
    expect(a.username).not.toBe(b.username);
  });
  it("validates input: weak password, mismatch, underage, terms", () => {
    const base = { ...input, confirmPassword: input.password, acceptTerms: true };
    expect(registerSchema.safeParse(base).success).toBe(true);
    expect(registerSchema.safeParse({ ...base, password: "short", confirmPassword: "short" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, confirmPassword: "different1A" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, dateOfBirth: "2015-01-01" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, acceptTerms: false }).success).toBe(false);
  });
});

describe("email verification", () => {
  it("verifies once with a valid token; token is stored hashed; expired/used tokens fail", async () => {
    const u = await registerUser(input);
    const rec = await EmailVerificationToken.findOne({ user: u._id });
    expect(rec!.tokenHash).toHaveLength(64);
    const mail = await EmailLog.findOne({ to: input.email, template: "verifyEmail" }).select("+text");
    const token = /token=([\w-]+)/.exec(mail!.text!)![1];
    expect(sha256(token)).toBe(rec!.tokenHash);
    await verifyEmailToken(token);
    expect((await User.findById(u._id))!.emailVerified).toBe(true);
    await expect(verifyEmailToken(token)).rejects.toMatchObject({ code: "invalid_token" });
    await expect(verifyEmailToken("x".repeat(40))).rejects.toThrow();
  });
  it("expired tokens are rejected and resend replaces the old token", async () => {
    const u = await registerUser(input);
    await EmailVerificationToken.updateMany({ user: u._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const mail = await EmailLog.findOne({ to: input.email, template: "verifyEmail" }).select("+text");
    await expect(verifyEmailToken(/token=([\w-]+)/.exec(mail!.text!)![1])).rejects.toMatchObject({ code: "invalid_token" });
    await issueVerificationEmail(u._id);
    expect(await EmailVerificationToken.countDocuments({ user: u._id })).toBe(1);
  });
});

describe("login", () => {
  it("accepts right password, rejects wrong, and locks after 5 failures", async () => {
    const u = await makeUser({ email: "login@example.com" });
    await expect(checkCredentials("login@example.com", "StrongPass123", client)).resolves.toBeTruthy();
    for (let i = 0; i < 5; i++) await expect(checkCredentials("login@example.com", "wrong-password", client)).rejects.toMatchObject({ code: "invalid_credentials" });
    await expect(checkCredentials("login@example.com", "StrongPass123", client)).rejects.toMatchObject({ code: "locked" });
    expect(await EmailLog.countDocuments({ to: "login@example.com", template: "suspiciousLogin" })).toBe(1);
    await User.updateOne({ _id: u._id }, { $unset: { lockedUntil: "" } });
    await expect(checkCredentials("login@example.com", "StrongPass123", client)).resolves.toBeTruthy();
  });
  it("gives the same error for unknown email (no enumeration)", async () => {
    await expect(checkCredentials("nobody@example.com", "whatever12A", client)).rejects.toMatchObject({ status: 401, code: "invalid_credentials" });
  });
});

describe("password recovery", () => {
  it("reset works once, revokes sessions, bumps tokenVersion and notifies", async () => {
    const u = await makeUser({ email: "reset@example.com" });
    await Session.create({ user: u._id, tokenHash: "h".repeat(64), deviceId: "d", expiresAt: new Date(Date.now() + 1e6) });
    await requestPasswordReset("reset@example.com");
    const mail = await EmailLog.findOne({ to: "reset@example.com", template: "passwordReset" }).select("+text");
    const token = /token=([\w-]+)/.exec(mail!.text!)![1];
    await resetPassword(token, "BrandNewPass1");
    await expect(resetPassword(token, "AnotherPass22")).rejects.toMatchObject({ code: "invalid_token" });
    expect(await Session.countDocuments({ user: u._id, revokedAt: { $exists: false } })).toBe(0);
    await expect(checkCredentials("reset@example.com", "BrandNewPass1", client)).resolves.toBeTruthy();
    expect(await EmailLog.countDocuments({ to: "reset@example.com", template: "passwordChanged" })).toBe(1);
  });
  it("silently ignores unknown emails; expired reset tokens fail", async () => {
    await requestPasswordReset("ghost@example.com");
    expect(await PasswordResetToken.countDocuments()).toBe(0);
    const u = await makeUser({ email: "exp@example.com" });
    await requestPasswordReset("exp@example.com");
    await PasswordResetToken.updateMany({ user: u._id }, { $set: { expiresAt: new Date(Date.now() - 1) } });
    const mail = await EmailLog.findOne({ to: "exp@example.com", template: "passwordReset" }).select("+text");
    await expect(resetPassword(/token=([\w-]+)/.exec(mail!.text!)![1], "BrandNewPass1")).rejects.toThrow();
  });
  it("change password requires the current one and signs out other sessions", async () => {
    const u = await makeUser({ email: "chg@example.com" });
    const keep = await Session.create({ user: u._id, tokenHash: "a".repeat(64), deviceId: "d1", expiresAt: new Date(Date.now() + 1e6) });
    await Session.create({ user: u._id, tokenHash: "b".repeat(64), deviceId: "d2", expiresAt: new Date(Date.now() + 1e6) });
    await expect(changePassword(u._id, "wrong", "NewPassword12", keep._id)).rejects.toMatchObject({ status: 401 });
    await changePassword(u._id, "StrongPass123", "NewPassword12", keep._id);
    expect(await Session.countDocuments({ user: u._id, revokedAt: { $exists: false } })).toBe(1);
  });
});

describe("password hashing", () => {
  it("verifies and rejects", async () => {
    const h = await hashPassword("x-Secret-1");
    expect(await verifyPassword(h, "x-Secret-1")).toBe(true);
    expect(await verifyPassword(h, "nope")).toBe(false);
    expect(await verifyPassword("garbage", "x")).toBe(false);
  });
  it("ObjectId sanity", () => expect(Types.ObjectId.isValid("abc")).toBe(false));
});
