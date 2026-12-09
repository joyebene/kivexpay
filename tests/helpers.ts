import { registerUser } from "@/services/auth-service";
import { Wallet } from "@/models/Wallet";
import { User } from "@/models/User";
import { Payment } from "@/models/Payment";
import { creditFunding } from "@/lib/ledger/ledger";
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

/** Funds a wallet through the real ledger path (a verified payment) so books stay balanced. */
export async function fund(userId: import("mongoose").Types.ObjectId, cents: number) {
  const wallet = (await Wallet.findOne({ user: userId }))!;
  const p = await Payment.create({ reference: newReference("PAY"), user: userId, wallet: wallet._id, provider: "test", amount: cents, fee: 0, status: "pending" });
  await creditFunding(p._id);
  return (await Wallet.findOne({ user: userId }))!;
}
