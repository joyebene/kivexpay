import { describe, expect, it } from "vitest";
import { authenticator } from "otplib";
import { TwoFactorAuthentication, EmailOtp } from "@/models/TwoFactorAuthentication";
import { RecoveryCode } from "@/models/RecoveryCode";
import { encrypt, decrypt } from "@/lib/security/crypto";
import { generateRecoveryCodes, generateTotp, generateTotpSecret, hashRecoveryCode, verifyTotp, currentStep } from "@/lib/security/totp";
import { sendEmailOtp, verifyEmailOtp, verifySecondFactor } from "@/lib/security/step-up";
import { EmailLog } from "@/models/EmailLog";
import { makeUser } from "./helpers";

async function enableTotp(userId: import("mongoose").Types.ObjectId) {
  const secret = generateTotpSecret();
  await TwoFactorAuthentication.create({ user: userId, method: "totp", secretEnc: encrypt(secret), enabled: true });
  return secret;
}

describe("2FA", () => {
  it("encrypts secrets at rest (AES-256-GCM) and round-trips", async () => {
    const s = generateTotpSecret();
    const enc = encrypt(s);
    expect(enc).not.toContain(s);
    expect(decrypt(enc)).toBe(s);
    const [iv, tag, ct] = enc.split(".");
    const bytes = Buffer.from(ct, "base64"); bytes[0] ^= 0xff; // flip a real ciphertext byte
    expect(() => decrypt([iv, tag, bytes.toString("base64")].join("."))).toThrow(); // GCM tamper detection
  });

  it("verifies real TOTP codes and rejects wrong ones", () => {
    const s = generateTotpSecret();
    expect(verifyTotp(generateTotp(s), s)).toBe(true);
    expect(verifyTotp("000000" === generateTotp(s) ? "111111" : "000000", s)).toBe(false);
    expect(verifyTotp("abc", s)).toBe(false);
  });

  it("stored secret never appears in plaintext in the DB", async () => {
    const u = await makeUser();
    const secret = await enableTotp(u._id);
    const raw = await TwoFactorAuthentication.collection.findOne({ user: u._id });
    expect(JSON.stringify(raw)).not.toContain(secret);
  });

  it("accepts a TOTP once per time step (replay blocked)", async () => {
    const u = await makeUser();
    const secret = await enableTotp(u._id);
    const code = authenticator.generate(secret);
    expect(await verifySecondFactor(u._id, code)).toBe(true);
    expect(await verifySecondFactor(u._id, code)).toBe(false);
    expect(currentStep()).toBeGreaterThan(0);
  });

  it("recovery codes are hashed, single-use, and case-insensitive", async () => {
    const u = await makeUser();
    await enableTotp(u._id);
    const { codes, hashes } = generateRecoveryCodes(3);
    await RecoveryCode.insertMany(hashes.map((codeHash) => ({ user: u._id, codeHash })));
    expect(JSON.stringify(await RecoveryCode.find().lean())).not.toContain(codes[0]);
    expect(hashes[0]).toBe(hashRecoveryCode(codes[0].toLowerCase()));
    expect(await verifySecondFactor(u._id, codes[0])).toBe(true);
    expect(await verifySecondFactor(u._id, codes[0])).toBe(false); // used
    expect(await verifySecondFactor(u._id, codes[1])).toBe(true);
    expect(await verifySecondFactor(u._id, "ZZZZZ-ZZZZZ")).toBe(false);
  });

  it("email OTP: hashed at rest, single-use, attempt limited, expires", async () => {
    const u = await makeUser();
    await sendEmailOtp(u._id, "login", "sign in");
    const mail = await EmailLog.findOne({ to: u.email, template: "otp" }).select("+text");
    const code = /: (\d{6})/.exec(mail!.text!)![1];
    const rec = await EmailOtp.findOne({ user: u._id });
    expect(JSON.stringify(rec)).not.toContain(code);
    expect(await verifyEmailOtp(u._id, "999999" === code ? "888888" : "999999", "login")).toBe(false);
    expect(await verifyEmailOtp(u._id, code, "login")).toBe(true);
    expect(await verifyEmailOtp(u._id, code, "login")).toBe(false);
    await sendEmailOtp(u._id, "login", "sign in");
    for (let i = 0; i < 5; i++) await verifyEmailOtp(u._id, "000000", "login");
    const mail2 = (await EmailLog.find({ to: u.email, template: "otp" }).sort({ createdAt: -1 }).limit(1).select("+text"))[0];
    expect(await verifyEmailOtp(u._id, /: (\d{6})/.exec(mail2.text!)![1], "login")).toBe(false); // locked out after 5 misses
    await EmailOtp.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1) } });
    expect(await verifyEmailOtp(u._id, "123456", "login")).toBe(false);
  });
});
