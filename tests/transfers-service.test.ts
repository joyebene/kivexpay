import { describe, expect, it } from "vitest";
import { Wallet } from "@/models/Wallet";
import { User } from "@/models/User";
import { Notification } from "@/models/Notification";
import { EmailLog } from "@/models/EmailLog";
import { NotificationPreference } from "@/models/NotificationPreference";
import { TwoFactorAuthentication } from "@/models/TwoFactorAuthentication";
import { sendMoney, previewTransfer, findRecipient } from "@/services/transfer-service";
import { notify } from "@/lib/notifications/service";
import { encrypt } from "@/lib/security/crypto";
import { generateTotp, generateTotpSecret } from "@/lib/security/totp";
import { makeUser, fund } from "./helpers";
import { formatUSD, dollarsToCents, percentFee } from "@/lib/utils/money";

describe("money helpers", () => {
  it("uses integer cents and never floats", () => {
    expect(dollarsToCents("0.10")).toBe(10);
    expect(dollarsToCents("19.99")).toBe(1999);
    expect(dollarsToCents("5")).toBe(500);
    expect(() => dollarsToCents("1.999")).toThrow();
    expect(() => dollarsToCents("-1")).toThrow();
    expect(() => dollarsToCents("abc")).toThrow();
    expect(formatUSD(123456)).toBe("$1,234.56");
    expect(percentFee(10000, 290)).toBe(290);
  });
});

describe("internal transfers", () => {
  it("finds recipients by username, email and account id; shows a privacy-safe verified name", async () => {
    const a = await makeUser(), b = await makeUser();
    for (const id of [b.username, b.email, b.accountId, `@${b.username}`]) expect(String((await findRecipient(id))?._id)).toBe(String(b._id));
    const p = await previewTransfer(a._id, b.email, "25.00");
    expect(p).toMatchObject({ amountCents: 2500, feeCents: 0, totalCents: 2500 });
    expect((p.recipient as { displayName: string }).displayName).toBe(`${b.firstName} ${b.lastName.charAt(0)}.`);
    await expect(previewTransfer(a._id, "nobody@nowhere.test")).rejects.toThrow();
    await expect(previewTransfer(a._id, a.username)).rejects.toThrow(); // cannot target self
  });

  it("sends money, updates both wallets, notifies both parties by in-app and email", async () => {
    const a = await makeUser(), b = await makeUser();
    await fund(a._id, 20000);
    const r = await sendMoney(a, { recipient: b.username, amount: "50.00", description: "lunch", idempotencyKey: "xfer-key-001" });
    expect(r.transaction.status).toBe("successful");
    expect((await Wallet.findOne({ user: a._id, currency: "USD" }))!.availableBalance).toBe(15000);
    expect((await Wallet.findOne({ user: b._id, currency: "USD" }))!.availableBalance).toBe(5000);
    expect(await Notification.countDocuments({ user: a._id, title: "Money sent" })).toBe(1);
    expect(await Notification.countDocuments({ user: b._id, title: "Money received" })).toBe(1);
    expect(await EmailLog.countDocuments({ to: a.email, template: "moneySent" })).toBe(1);
    expect(await EmailLog.countDocuments({ to: b.email, template: "moneyReceived" })).toBe(1);
  });

  it("duplicate submissions with one idempotency key send once and do not re-notify", async () => {
    const a = await makeUser(), b = await makeUser();
    await fund(a._id, 20000);
    const arg = { recipient: b.username, amount: "10", idempotencyKey: "xfer-key-002" };
    await Promise.allSettled([sendMoney(a, arg), sendMoney(a, arg), sendMoney(a, arg)]);
    expect((await Wallet.findOne({ user: a._id, currency: "USD" }))!.availableBalance).toBe(19000);
    expect(await Notification.countDocuments({ user: b._id, title: "Money received" })).toBe(1);
  });

  it("enforces account restrictions, email verification and balance", async () => {
    const a = await makeUser(), b = await makeUser();
    await fund(a._id, 5000);
    await expect(sendMoney(a, { recipient: b.username, amount: "100", idempotencyKey: "xfer-key-003" })).rejects.toMatchObject({ code: "insufficient_funds" });
    const unverified = await makeUser({ verified: false });
    await expect(sendMoney(unverified, { recipient: b.username, amount: "1", idempotencyKey: "xfer-key-004" })).rejects.toMatchObject({ code: "email_unverified" });
    await User.updateOne({ _id: a._id }, { $set: { status: "restricted" } });
    await expect(sendMoney((await User.findById(a._id))!, { recipient: b.username, amount: "1", idempotencyKey: "xfer-key-005" })).rejects.toMatchObject({ code: "account_restricted" });
    await User.updateOne({ _id: a._id }, { $set: { status: "suspended" } });
    await expect(sendMoney((await User.findById(a._id))!, { recipient: b.username, amount: "1", idempotencyKey: "xfer-key-006" })).rejects.toThrow();
    await User.updateOne({ _id: a._id }, { $set: { status: "active" } });
    await Wallet.updateOne({ user: a._id, currency: "USD" }, { $set: { status: "restricted" } });
    await expect(sendMoney((await User.findById(a._id))!, { recipient: b.username, amount: "1", idempotencyKey: "xfer-key-007" })).rejects.toMatchObject({ code: "wallet_restricted" });
    expect((await Wallet.findOne({ user: a._id, currency: "USD" }))!.availableBalance).toBe(5000);
  });

  it("applies per-transfer limits and requires step-up 2FA for large transfers", async () => {
    const a = await makeUser(), b = await makeUser();
    await fund(a._id, 100_000);
    await expect(sendMoney(a, { recipient: b.username, amount: "600", idempotencyKey: "xfer-key-008" })).rejects.toMatchObject({ code: "above_max" }); // unverified max $500
    await expect(sendMoney(a, { recipient: b.username, amount: "0.50", idempotencyKey: "xfer-key-009" })).rejects.toMatchObject({ code: "below_min" });
    await expect(sendMoney(a, { recipient: b.username, amount: "250", idempotencyKey: "xfer-key-010" })).rejects.toMatchObject({ code: "step_up_required" });
    await expect(sendMoney(a, { recipient: b.username, amount: "250", idempotencyKey: "xfer-key-010", verificationCode: "123456" })).rejects.toMatchObject({ code: "step_up_invalid" });
    const secret = generateTotpSecret();
    await TwoFactorAuthentication.create({ user: a._id, method: "totp", secretEnc: encrypt(secret), enabled: true });
    const ok = await sendMoney(a, { recipient: b.username, amount: "250", idempotencyKey: "xfer-key-010", verificationCode: generateTotp(secret) });
    expect(ok.transaction.status).toBe("successful");
    expect((await Wallet.findOne({ user: a._id, currency: "USD" }))!.availableBalance).toBe(75_000);
  });

  it("enforces the daily limit", async () => {
    const a = await makeUser(), b = await makeUser();
    await fund(a._id, 500_000);
    // unverified: $1,000/day, $500 max per transfer, 2FA from $200. Use $199 transfers to avoid step-up.
    for (let i = 0; i < 5; i++) await sendMoney(a, { recipient: b.username, amount: "199", idempotencyKey: `daily-key-${i}-aaa` });
    await expect(sendMoney(a, { recipient: b.username, amount: "10", idempotencyKey: "daily-key-over-a" })).rejects.toMatchObject({ code: "daily_limit" });
  });
});

describe("in-app notifications and preferences", () => {
  it("honours opt-out for optional categories but never for security", async () => {
    const u = await makeUser();
    await NotificationPreference.updateOne({ user: u._id }, { $set: { "transfers.inApp": false, "transfers.email": false } });
    await notify({ userId: u._id, category: "transfers", title: "optional", message: "m", email: { template: "securityAlert", data: { name: "x", message: "y" } } });
    expect(await Notification.countDocuments({ user: u._id, title: "optional" })).toBe(0);
    const before = await EmailLog.countDocuments({ to: u.email, template: "securityAlert" });
    expect(before).toBe(0);
    await notify({ userId: u._id, category: "security", title: "must", message: "m", email: { template: "securityAlert", data: { name: "x", message: "y" } } });
    expect(await Notification.countDocuments({ user: u._id, title: "must" })).toBe(1);
    expect(await EmailLog.countDocuments({ to: u.email, template: "securityAlert" })).toBe(1);
  });
});
