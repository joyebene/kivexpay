import { authenticator } from "otplib";
import QRCode from "qrcode";
import { randomBytes } from "node:crypto";
import { sha256 } from "./crypto";

authenticator.options = { window: 1, step: 30, digits: 6 };

export const generateTotpSecret = () => authenticator.generateSecret();
export const totpUri = (email: string, secret: string) => authenticator.keyuri(email, "KivexPay", secret);
export const totpQrDataUrl = (uri: string) => QRCode.toDataURL(uri, { margin: 1, width: 220 });
export const currentStep = () => Math.floor(Date.now() / 1000 / 30);
export const verifyTotp = (token: string, secret: string) => /^\d{6}$/.test(token) && authenticator.check(token, secret);
export const generateTotp = (secret: string) => authenticator.generate(secret);

export function generateRecoveryCodes(count = 10) {
  const codes = Array.from({ length: count }, () => {
    const raw = randomBytes(5).toString("hex").toUpperCase();
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });
  return { codes, hashes: codes.map(hashRecoveryCode) };
}
export const hashRecoveryCode = (code: string) => sha256(code.trim().toUpperCase().replace(/\s/g, ""));
