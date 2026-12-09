/**
 * DEMO DATA ONLY. Creates clearly labelled demo accounts (@demo.kivexpay.test) with funds posted through the
 * real ledger. Never run against a production database. Refuses when NODE_ENV=production unless ALLOW_SEED=1.
 *   npm run seed
 */
import { connect, disconnect } from "./_env";
import { User } from "@/models/User";
import { Wallet } from "@/models/Wallet";
import { Payment } from "@/models/Payment";
import { TransferLimit } from "@/models/TransferLimit";
import { FeeConfiguration } from "@/models/FeeConfiguration";
import { registerUser } from "@/services/auth-service";
import { creditFunding, executeTransfer } from "@/lib/ledger/ledger";
import { newReference } from "@/lib/security/ids";

const DEMO = [["Demo", "Alice"], ["Demo", "Bob"], ["Demo", "Carol"]] as const;
const PASSWORD = "DemoPassw0rd!";

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_SEED !== "1") throw new Error("Refusing to seed in production");
  await connect();
  // Default fee + limit configuration (safe to run in any environment)
  if (!(await FeeConfiguration.exists({ operation: "funding" }))) await FeeConfiguration.create({ operation: "funding", percentBps: 290, flatCents: 30 });
  if (!(await FeeConfiguration.exists({ operation: "transfer" }))) await FeeConfiguration.create({ operation: "transfer", percentBps: 0, flatCents: 0 });
  await TransferLimit.updateOne({ scope: "kyc_unverified" }, { $setOnInsert: { minPerTransferCents: 100, maxPerTransferCents: 50_000, dailyLimitCents: 100_000, monthlyLimitCents: 500_000, twoFactorThresholdCents: 20_000 } }, { upsert: true });
  await TransferLimit.updateOne({ scope: "kyc_verified" }, { $setOnInsert: { minPerTransferCents: 100, maxPerTransferCents: 1_000_000, dailyLimitCents: 2_500_000, monthlyLimitCents: 10_000_000, twoFactorThresholdCents: 50_000 } }, { upsert: true });

  const users = [];
  for (const [first, last] of DEMO) {
    const email = `${last.toLowerCase()}@demo.kivexpay.test`;
    let u = await User.findOne({ email });
    if (!u) {
      u = await registerUser({ firstName: first, lastName: last, email, phone: "+15550001111", country: "United States", address: "1 Demo Street, Demo City", dateOfBirth: "1990-01-01", password: PASSWORD });
      await User.updateOne({ _id: u._id }, { $set: { emailVerified: true } });
      const w = (await Wallet.findOne({ user: u._id }))!;
      const p = await Payment.create({ reference: newReference("PAY"), user: u._id, wallet: w._id, provider: "demo-seed", amount: 100_000, fee: 0, status: "pending" });
      await creditFunding(p._id);
    }
    users.push(u);
  }
  const [a, b, c] = users;
  await executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 12_500, description: "Demo: dinner split", idempotencyKey: "seed-1-alice-bob" });
  await executeTransfer({ senderUserId: b._id, recipientUserId: c._id, amountCents: 4_000, description: "Demo: books", idempotencyKey: "seed-2-bob-carol" });
  console.log(`Seeded demo customers (password: ${PASSWORD}):\n${DEMO.map(([, l]) => `  ${l.toLowerCase()}@demo.kivexpay.test`).join("\n")}\nThese are DEMO accounts with demo data only.`);
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(disconnect);
