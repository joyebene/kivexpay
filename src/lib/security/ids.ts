import { randomBytes, randomInt } from "node:crypto";

const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const code = (n: number) => Array.from({ length: n }, () => A[randomInt(A.length)]).join("");

export const newCustomerId = () => `CUS-${code(10)}`;
export const newAccountId = () => `KVX${String(randomInt(0, 1e10)).padStart(10, "0")}`;
export const newWalletId = () => `WAL-${code(10)}`;
export const newReference = (prefix: string) => `${prefix}-${Date.now().toString(36).toUpperCase()}${code(6)}`;
export const newTicketNumber = () => `TKT-${code(8)}`;
export const newDeviceId = () => randomBytes(16).toString("hex");
