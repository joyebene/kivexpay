import { registerUser } from "@/services/auth-service";
import { Wallet } from "@/models/Wallet";
import { User } from "@/models/User";
import { Payment } from "@/models/Payment";
import { creditFunding, ensureWallet } from "@/lib/ledger/ledger";
import type { Currency } from "@/lib/utils/money";
import { newReference } from "@/lib/security/ids";

let n = 0;
export async function makeUser(over: Partial<{ email: string; verified: boolean }> = {}) {
  n++;
  const user = await registerUser({
    firstName: "Test", lastName: `User${n}`, email: over.email ?? `user${n}-${Date.now()}@example.com`, phone: "+15550000000",
    country: "United States", address: "1 Test Street, Testville", dateOfBirth: "1990-01-01", password: "StrongPass123",
  });
  if (over.verified !== false) await User.updateOne({ _id: user._id }, { $set: { emailVerified: true } });
  return (await User.findById(user._id))!;
}

/** Funds a wallet's PERSONAL bucket through the real ledger path (a verified payment) so books stay balanced. */
export async function fund(userId: import("mongoose").Types.ObjectId, cents: number, currency: Currency = "USD") {
  const wallet = await ensureWallet(userId, currency);
  const p = await Payment.create({ reference: newReference("PAY"), user: userId, wallet: wallet._id, provider: "stripe", currency, amount: cents, fee: 0, status: "pending" });
  await creditFunding(p._id);
  return (await Wallet.findOne({ user: userId, currency }))!;
}

/** Plain (lean) wallet snapshot, convenient for toMatchObject. */
export const wallet = async (userId: import("mongoose").Types.ObjectId, currency: Currency = "USD") => (await Wallet.findOne({ user: userId, currency }).lean())!;
export const plainTx = async (id: unknown) => (await (await import("@/models/Transaction")).Transaction.findById(id).lean())!;

/** A user with the given staff role and 2FA flag (route/permission tests). */
export async function makeStaff(role: "support" | "compliance" | "finance" | "admin" | "super_admin") {
  const u = await makeUser();
  await User.updateOne({ _id: u._id }, { $set: { role, twoFactorEnabled: true } });
  return (await User.findById(u._id))!;
}

export async function makeVerified() {
  const u = await makeUser();
  await User.updateOne({ _id: u._id }, { $set: { kycStatus: "verified" } });
  return (await User.findById(u._id))!;
}
