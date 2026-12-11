import { describe, expect, it } from "vitest";
import { Wallet } from "@/models/Wallet";
import { LedgerEntry } from "@/models/LedgerEntry";
import { Payment } from "@/models/Payment";
import { Transaction } from "@/models/Transaction";
import { creditFunding, executeTransfer, postAdjustment, verifyWalletAgainstLedger } from "@/lib/ledger/ledger";
import { migrateMultiCurrency } from "@/lib/migrations/multi-currency";
import { newReference } from "@/lib/security/ids";
import { makeUser, wallet } from "./helpers";

/** Builds a pre-migration database: same ledger rows, but with the new classification metadata stripped. */
async function legacyify() {
  await Wallet.collection.updateMany({}, { $unset: { personalBalance: "", kivexPayBalance: "" } });
  await LedgerEntry.collection.updateMany({}, { $unset: { fundingSource: "", legacySplit: "", currency: "" } });
  await Transaction.collection.updateMany({}, { $unset: { fundingSource: "", withdrawalRestricted: "", allocation: "" } });
}
async function deposit(userId: import("mongoose").Types.ObjectId, cents: number, provider: string) {
  const w = (await Wallet.findOne({ user: userId, currency: "USD" }))!;
  const p = await Payment.create({ reference: newReference("PAY"), user: userId, wallet: w._id, provider, amount: cents, fee: 0, status: "pending" });
  await creditFunding(p._id);
}

describe("multi-currency migration", () => {
  it("classifies verified Stripe deposits as PERSONAL, replays transfers kivex-first, and is idempotent", async () => {
    const a = await makeUser(), b = await makeUser();
    await deposit(a._id, 100_000, "stripe");
    const wa = (await Wallet.findOne({ user: a._id, currency: "USD" }))!;
    await postAdjustment({ walletId: wa._id, direction: "credit", amountCents: 50_000, reason: "Legacy admin goodwill credit" });
    await executeTransfer({ senderUserId: a._id, recipientUserId: b._id, amountCents: 60_000, idempotencyKey: "legacy-xfer-1" });
    await legacyify();

    const dry = await migrateMultiCurrency({ dryRun: true });
    expect(dry.dryRun).toBe(true);
    expect((await Wallet.findOne({ user: a._id, currency: "USD" }).lean())!.personalBalance).toBeUndefined(); // dry run wrote nothing

    const r = await migrateMultiCurrency({ dryRun: false });
    expect(r.walletsMigrated).toBeGreaterThanOrEqual(2);
    expect(r.flagged.filter((f) => f.user === String(a._id) || f.user === String(b._id))).toEqual([]);
    // A: 100000 personal + 50000 kivex, minus 60000 taken kivex-first (50000) then personal (10000)
    expect(await wallet(a._id)).toMatchObject({ personalBalance: 90_000, kivexPayBalance: 0, availableBalance: 90_000 });
    expect(await wallet(b._id)).toMatchObject({ personalBalance: 0, kivexPayBalance: 60_000 });
    expect((await verifyWalletAgainstLedger((await wallet(a._id))._id)).ok).toBe(true);
    expect((await verifyWalletAgainstLedger((await wallet(b._id))._id)).ok).toBe(true);
    expect(await Transaction.countDocuments({ type: "transfer", fundingSource: "KIVEXPAY", withdrawalRestricted: true })).toBe(1);

    const again = await migrateMultiCurrency({ dryRun: false });
    expect(again.walletsMigrated).toBe(0);
    expect(again.entriesTagged).toBe(0);
    expect(await wallet(a._id)).toMatchObject({ personalBalance: 90_000, kivexPayBalance: 0 });
  });

  it("does NOT guess: funding that is not a verified Stripe payment becomes restricted and is reported", async () => {
    const u = await makeUser();
    await deposit(u._id, 25_000, "demo-seed");
    await legacyify();
    const r = await migrateMultiCurrency({ dryRun: false });
    expect(await wallet(u._id)).toMatchObject({ personalBalance: 0, kivexPayBalance: 25_000 });
    const flag = r.flagged.find((f) => f.user === String(u._id));
    expect(flag?.reasons).toContain("unverified_funding");
    expect(r.totals.USD.unclassifiedRestricted).toBeGreaterThanOrEqual(25_000);
  });

  it("falls back to fully restricted when the replay cannot reproduce the balance", async () => {
    const u = await makeUser();
    await deposit(u._id, 10_000, "stripe");
    await legacyify();
    await Wallet.collection.updateOne({ user: u._id, currency: "USD" }, { $set: { availableBalance: 12_345 } }); // corrupt/unknown history
    const r = await migrateMultiCurrency({ dryRun: false });
    expect(await wallet(u._id)).toMatchObject({ personalBalance: 0, kivexPayBalance: 12_345 });
    expect(r.flagged.find((f) => f.user === String(u._id))?.reasons).toContain("balance_mismatch");
  });

  it("creates the missing GBP and EUR wallets for pre-existing users without touching USD", async () => {
    const u = await makeUser();
    await deposit(u._id, 5_000, "stripe");
    await Wallet.deleteMany({ user: u._id, currency: { $in: ["GBP", "EUR"] } });
    await legacyify();
    const r = await migrateMultiCurrency({ dryRun: false });
    expect(r.walletsCreated).toBeGreaterThanOrEqual(2);
    expect(await Wallet.countDocuments({ user: u._id })).toBe(3);
    expect((await wallet(u._id, "GBP")).availableBalance).toBe(0);
  });
});
